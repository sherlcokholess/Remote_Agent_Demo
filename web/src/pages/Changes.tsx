import { useEffect, useState } from 'react';
import { api, Message, Permission } from '../api';
import { useStore } from '../store';

function DiffBlock({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="diff">
      {lines.map((l, i) => {
        let cls = '';
        if (l.startsWith('+') && !l.startsWith('+++')) cls = 'add';
        else if (l.startsWith('-') && !l.startsWith('---')) cls = 'del';
        else if (l.startsWith('@@')) cls = 'hunk';
        return (
          <div key={i} className={`diff-line ${cls}`}>
            {l || ' '}
          </div>
        );
      })}
    </div>
  );
}

function PermissionCard({ perm }: { perm: Permission }) {
  const reply = useStore((s) => s.replyPermission);
  const [busy, setBusy] = useState(false);
  const meta = perm.metadata || {};
  const metaStr = Object.entries(meta)
    .filter(([, v]) => v !== undefined && v !== null && typeof v !== 'object')
    .map(([k, v]) => `${k}: ${v}`)
    .join('  ');

  const act = async (response: 'once' | 'always' | 'reject') => {
    setBusy(true);
    try {
      await reply(perm.sessionID, perm.id, response);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <span className="perm-type">{perm.type}</span>
      <h3>{perm.title}</h3>
      {perm.pattern && (
        <div className="meta">
          {Array.isArray(perm.pattern) ? perm.pattern.join(', ') : perm.pattern}
        </div>
      )}
      {metaStr && <div className="meta">{metaStr}</div>}
      <div className="actions">
        <button className="btn sm" disabled={busy} onClick={() => act('once')}>
          批准一次
        </button>
        <button className="btn sm ghost" disabled={busy} onClick={() => act('always')}>
          总是允许
        </button>
        <button className="btn sm danger" disabled={busy} onClick={() => act('reject')}>
          拒绝
        </button>
      </div>
    </div>
  );
}

export default function Changes() {
  const { permissions, activeId, loadPermissions, toastMsg } = useStore();
  const [diff, setDiff] = useState<string>('');
  const [msgDiff, setMsgDiff] = useState<{ id: string; text: string }[]>([]);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [tab, setTab] = useState<'perm' | 'diff'>('perm');

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const loadSessionDiff = async () => {
    if (!activeId) return;
    setLoadingDiff(true);
    setTab('diff');
    try {
      const d = await api<unknown>(`/oc/session/${activeId}/diff`);
      if (typeof d === 'string') setDiff(d);
      else if (d && typeof d === 'object') {
        // try to find patch text
        const obj = d as Record<string, unknown>;
        if (typeof obj.diff === 'string') setDiff(obj.diff);
        else setDiff(JSON.stringify(d, null, 2));
      } else setDiff(String(d ?? ''));
    } catch (e) {
      setDiff(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoadingDiff(false);
    }
  };

  const loadMessageDiffs = async () => {
    if (!activeId) return;
    setLoadingDiff(true);
    setTab('diff');
    try {
      const messages = await api<Message[]>(`/oc/session/${activeId}/message`);
      const result: { id: string; text: string }[] = [];
      for (const m of messages) {
        if (m.info.role !== 'user') continue;
        try {
          const d = await api<unknown>(
            `/oc/session/${activeId}/message/${m.info.id}/diff`,
          );
          const text =
            typeof d === 'string'
              ? d
              : d && typeof d === 'object'
                ? JSON.stringify(d, null, 2)
                : '';
          if (text && text !== '[]' && text !== '{}') {
            const label =
              m.parts.find((p) => p.type === 'text')?.text?.slice(0, 40) || m.info.id;
            result.push({ id: label, text });
          }
        } catch {
          /* message may have no diff */
        }
      }
      setMsgDiff(result);
      if (!result.length) setDiff('该会话暂无文件改动');
      else setDiff('');
    } catch (e) {
      setDiff(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoadingDiff(false);
    }
  };

  const reloadAll = async () => {
    await loadPermissions();
    toastMsg('已刷新');
  };

  return (
    <div className="scroll">
      <div className="session-bar" style={{ position: 'sticky', top: 0, zIndex: 5 }}>
        <button className={`chip ${tab === 'perm' ? 'active' : ''}`} onClick={() => setTab('perm')}>
          待审批 {permissions.length ? `(${permissions.length})` : ''}
        </button>
        <button className={`chip ${tab === 'diff' ? 'active' : ''}`} onClick={() => void loadSessionDiff()}>
          会话改动
        </button>
        <button className="chip" onClick={() => void loadMessageDiffs()}>
          按消息 diff
        </button>
        <button className="chip" onClick={() => void reloadAll()}>
          ⟳
        </button>
      </div>

      {tab === 'perm' ? (
        <div className="section">
          {permissions.length === 0 ? (
            <div className="empty">
              没有待审批的请求
              <br />
              当前权限配置为全自动时这里通常为空
            </div>
          ) : (
            permissions.map((p) => <PermissionCard key={p.id} perm={p} />)
          )}
        </div>
      ) : (
        <div className="section">
          {loadingDiff && <div className="empty">加载中…</div>}
          {!loadingDiff && diff && <DiffBlock text={diff} />}
          {msgDiff.map((d, i) => (
            <div key={i} className="card">
              <h3>{d.id}</h3>
              <DiffBlock text={d.text} />
            </div>
          ))}
          {!loadingDiff && !diff && msgDiff.length === 0 && (
            <div className="empty">无改动</div>
          )}
        </div>
      )}
    </div>
  );
}
