import { useCallback, useEffect, useState } from 'react';
import { api, FileEntry } from '../api';
import { useStore } from '../store';

interface VcsInfo {
  branch?: string | null;
  default_branch?: string | null;
  dirty?: number;
}

interface VcsFile {
  path?: string;
  file?: string;
  status?: string;
  index?: string;
  working?: string;
}

const PROJECT_DIR = '/home/gao/remote_agent_demo/Remote_Agent_Demo';

export default function Status() {
  const { activeId, sessions, busy, todos, loadSessions, toastMsg } = useStore();
  const [vcs, setVcs] = useState<VcsInfo | null>(null);
  const [files, setFiles] = useState<VcsFile[]>([]);
  const [tree, setTree] = useState<FileEntry[]>([]);
  const [cwd, setCwd] = useState('');
  const [loading, setLoading] = useState(false);
  const [findQ, setFindQ] = useState('');
  const [findRes, setFindRes] = useState<{ path?: string }[]>([]);
  const active = sessions.find((s) => s.id === activeId);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const pathInfo = await api<{ directory?: string }>('/oc/path').catch(
        () => ({}) as { directory?: string },
      );
      const pathDir = pathInfo?.directory || '';
      const dir = active?.directory || pathDir || PROJECT_DIR;
      const qs = `?directory=${encodeURIComponent(dir)}`;
      let v = await api<VcsInfo>(`/oc/vcs${qs}`).catch(() => null);
      let fs = await api<VcsFile[]>(`/oc/vcs/status${qs}`).catch(() => []);
      if (!v?.branch && dir !== PROJECT_DIR) {
        const pqs = `?directory=${encodeURIComponent(PROJECT_DIR)}`;
        v = await api<VcsInfo>(`/oc/vcs${pqs}`).catch(() => v);
        fs = await api<VcsFile[]>(`/oc/vcs/status${pqs}`).catch(() => fs);
      }
      setVcs(v);
      setFiles(Array.isArray(fs) ? fs : []);
      setCwd(dir);
      const treeDir = dir || PROJECT_DIR;
      const listing = await api<FileEntry[]>(
        `/oc/file?path=&directory=${encodeURIComponent(treeDir)}`,
      ).catch(() => []);
      setTree(Array.isArray(listing) ? listing : []);
      await loadSessions();
    } finally {
      setLoading(false);
    }
  }, [active?.directory, loadSessions]);

  useEffect(() => {
    void load();
  }, [load]);

  const doFind = async () => {
    if (!findQ.trim()) return;
    try {
      const qs = new URLSearchParams({ query: findQ });
      if (cwd) qs.set('directory', cwd);
      const res = await api<string[]>(`/oc/find/file?${qs.toString()}`);
      setFindRes((Array.isArray(res) ? res : []).map((p) => ({ path: p })));
      if (!res?.length) toastMsg('未找到');
    } catch (e) {
      toastMsg(e instanceof Error ? e.message : '搜索失败');
    }
  };

  const busyNow = activeId ? !!busy[activeId] : false;
  const statusLabel = busyNow ? '运行中' : '空闲';

  return (
    <div className="scroll">
      <div className="section">
        <h2>Agent 状态</h2>
        <div className="card">
          <div className="kv">
            <span className="k">状态</span>
            <span className="v" style={{ color: busyNow ? 'var(--amber)' : 'var(--green)' }}>
              {statusLabel}
            </span>
          </div>
          <div className="kv">
            <span className="k">当前会话</span>
            <span className="v">{active?.title || active?.slug || '—'}</span>
          </div>
          <div className="kv">
            <span className="k">工作目录</span>
            <span className="v">{cwd || '—'}</span>
          </div>
          <div className="kv">
            <span className="k">模型</span>
            <span className="v">
              {active?.model?.providerID ? `${active.model.providerID}/${active.model.id}` : '—'}
            </span>
          </div>
          <div className="actions">
            <button className="btn sm ghost" onClick={() => void load()}>
              ⟳ 刷新
            </button>
          </div>
        </div>
      </div>

      <div className="section">
        <h2>待办 ({todos.length})</h2>
        {todos.length === 0 ? (
          <div className="card meta">暂无 todos</div>
        ) : (
          <div className="card">
            {todos.map((t, i) => (
              <div key={i} className="kv">
                <span className="k" style={{ color: 'var(--text)' }}>
                  {t.status === 'completed' ? '✅' : t.status === 'in_progress' ? '🔨' : '⬜'}{' '}
                  {t.content}
                </span>
                <span className="v">{t.priority || ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section">
        <h2>Git</h2>
        <div className="card">
          <div className="kv">
            <span className="k">分支</span>
            <span className="v">{vcs?.branch || '（非 git 仓库或无分支）'}</span>
          </div>
          <div className="kv">
            <span className="k">改动文件</span>
            <span className="v">{files.length}</span>
          </div>
          {files.slice(0, 30).map((f, i) => {
            const p = f.path || f.file || '';
            const st = f.status || f.working || f.index || '?';
            return (
              <div key={i} className="vcs-file">
                <span className={`st ${st[0]}`}>{st[0]}</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{p}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="section">
        <h2>文件树</h2>
        <div className="card" style={{ padding: 0 }}>
          {tree.length === 0 && <div className="empty">空目录或无权限</div>}
          {tree.map((f, i) => {
            const name = f.name || f.path || '';
            const isDir = f.type === 'directory' || f.type === 'dir' || (f.path || '').endsWith('/');
            return (
              <div key={i} className="file-item">
                <span>{isDir ? '📁' : '📄'}</span>
                <span className="fname">{f.path || name}</span>
                <span className="fmeta">{f.ignored ? 'ignored' : f.type || ''}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="section">
        <h2>搜索文件</h2>
        <input
          className="search"
          style={{ margin: 0, width: '100%' }}
          placeholder="文件名 pattern…"
          value={findQ}
          onChange={(e) => setFindQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void doFind()}
        />
        <div className="actions" style={{ marginTop: 8 }}>
          <button className="btn sm" onClick={() => void doFind()}>
            搜索
          </button>
        </div>
        {findRes.length > 0 && (
          <div className="card" style={{ marginTop: 8, padding: 0 }}>
            {findRes.slice(0, 50).map((r, i) => (
              <div key={i} className="file-item">
                <span className="fname">{r.path}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {loading && <div className="empty">加载中…</div>}
    </div>
  );
}
