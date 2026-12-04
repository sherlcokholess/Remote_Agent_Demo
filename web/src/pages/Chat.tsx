import { useEffect, useRef, useState } from 'react';
import { Part } from '../api';
import { useStore } from '../store';
import Markdown from '../components/Markdown';

function ToolPart({ part, k }: { part: Part; k: number }) {
  const [open, setOpen] = useState(false);
  const name = part.name || part.tool || 'tool';
  const title = part.state?.title || part.title || '';
  const status = part.state?.status || part.status || '';
  const raw = part.state?.output;
  const out = raw == null || raw === '' ? '' : String(raw);
  const statusIcon =
    status === 'completed' ? '✓' : status === 'running' || status === 'pending' ? '⋯' : status ? status : '';
  return (
    <div key={k} className={`part tool${open ? ' open' : ''}`}>
      <button type="button" className="tool-head" onClick={() => setOpen((v) => !v)}>
        <span className="tool-line">
          🔧 {name}
          {title ? ` · ${title}` : ''}
          {statusIcon ? ` ${statusIcon}` : ''}
          {out ? <span className="tool-hint">{open ? '▾ 收起' : `▸ 输出 ${out.length} 字`}</span> : ''}
        </span>
      </button>
      {open && out ? <div className="tool-out">{out.slice(0, 4000)}</div> : null}
    </div>
  );
}

function renderPart(part: Part, key: number) {
  switch (part.type) {
    case 'text':
      return (
        <div key={key} className="part text">
          <Markdown text={part.text || ''} />
        </div>
      );
    case 'reasoning':
      return null;
    case 'tool':
    case 'tool_use':
      return <ToolPart part={part} k={key} />;
    case 'file':
      return (
        <div key={key} className="part file-part">
          📄 {part.path || part.title || 'file'}
        </div>
      );
    case 'step-start':
    case 'step-finish':
      return <hr key={key} className="step" />;
    case 'snapshot':
    case 'patch':
    case 'agent':
    case 'retry':
    case 'compaction':
      return null;
    default:
      if (part.text) {
        return (
          <div key={key} className="part" style={{ whiteSpace: 'pre-wrap' }}>
            {part.text}
          </div>
        );
      }
      return null;
  }
}

export default function Chat() {
  const {
    sessions,
    activeId,
    messages,
    busy,
    selectSession,
    createSession,
    sendText,
    abort,
    loadSessions,
    toastMsg,
  } = useStore();
  const [text, setText] = useState('');
  const [showSessions, setShowSessions] = useState(false);
  const [q, setQ] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const busyNow = !!busy[activeId];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busyNow]);

  useEffect(() => {
    if (showSessions) void loadSessions();
  }, [showSessions, loadSessions]);

  const send = async () => {
    const t = text;
    if (!t.trim() || busyNow) return;
    setText('');
    try {
      if (!activeId) {
        const s = await createSession();
        if (s) await sendText(t);
      } else {
        await sendText(t);
      }
    } catch (e) {
      toastMsg(e instanceof Error ? e.message : '发送失败');
      setText(t);
    }
  };

  const filtered = sessions.filter(
    (s) =>
      !q ||
      (s.title || '').toLowerCase().includes(q.toLowerCase()) ||
      (s.slug || '').toLowerCase().includes(q.toLowerCase()),
  );

  const activeSession = sessions.find((s) => s.id === activeId);

  return (
    <div className="chat">
      <div className="session-bar">
        <button className="chip new" onClick={() => setShowSessions(true)}>
          ☰ 会话
        </button>
        {activeSession && (
          <span className="chip active">{activeSession.title || activeSession.slug}</span>
        )}
        <button
          className="chip"
          onClick={async () => {
            await createSession();
            setShowSessions(false);
          }}
        >
          ＋ 新建
        </button>
      </div>

      <div className="messages">
        {!activeId && (
          <div className="empty">
            选择或新建一个会话
            <br />
            开始指挥 agent 写代码
          </div>
        )}
        {messages.map((m) => (
          <div key={m.info.id} className={`msg ${m.info.role === 'user' ? 'user' : 'assistant'}`}>
            {m.parts.map((p, i) => renderPart(p, i))}
            {m.info.role === 'user' && m.parts.length === 0 && '…'}
          </div>
        ))}
        {busyNow && (
          <div className="msg assistant">
            <div className="typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="composer">
        <textarea
          rows={1}
          placeholder={activeId ? '输入指令…' : '先新建会话或直接输入…'}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        {busyNow ? (
          <button className="send-btn stop" onClick={() => void abort()} title="中断">
            ■
          </button>
        ) : (
          <button className="send-btn" disabled={!text.trim()} onClick={() => void send()}>
            ↑
          </button>
        )}
      </div>

      {showSessions && (
        <div className="overlay" onClick={() => setShowSessions(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h3>选择会话</h3>
              <button className="icon-btn" onClick={() => setShowSessions(false)}>
                ✕
              </button>
            </div>
            <input
              className="search"
              placeholder="搜索会话…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="sheet-body">
              {filtered.map((s) => (
                <button
                  key={s.id}
                  className="file-item"
                  style={{ width: '100%', textAlign: 'left' }}
                  onClick={async () => {
                    await selectSession(s.id);
                    setShowSessions(false);
                  }}
                >
                  <span className="fname">
                    {s.id === activeId ? '● ' : ''}
                    {s.title || s.slug}
                  </span>
                  <span className="fmeta">
                    {s.directory ? s.directory.split('/').pop() : ''}
                  </span>
                </button>
              ))}
              {filtered.length === 0 && <div className="empty">无匹配会话</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
