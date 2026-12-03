import { useEffect, useRef } from 'react';
import { getToken, wsUrl, EventMsg } from './api';
import { useStore, Tab } from './store';
import Pair from './pages/Pair';
import Chat from './pages/Chat';
import Changes from './pages/Changes';
import Status from './pages/Status';
import Terminal from './pages/Terminal';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'chat', label: '对话', icon: '💬' },
  { id: 'changes', label: '审批', icon: '✅' },
  { id: 'status', label: '状态', icon: '📁' },
  { id: 'terminal', label: '终端', icon: '⌨️' },
];

function useEventSocket() {
  const handleEvent = useStore((s) => s.handleEvent);
  const setSse = useStore((s) => s.setSse);
  const paired = useStore((s) => s.paired);

  useEffect(() => {
    if (!paired || !getToken()) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 1000;
    let firstOpen = true;

    const resync = () => {
      const st = useStore.getState();
      void st.loadSessions();
      if (st.activeId) {
        void st.loadMessages();
        void st.loadTodos();
      }
    };

    const connect = () => {
      if (closed) return;
      ws = new WebSocket(wsUrl('/api/events'));
      ws.onopen = () => {
        retry = 1000;
        setSse(true);
        if (!firstOpen) resync();
        firstOpen = false;
      };
      ws.onmessage = (e) => {
        try {
          const ev = JSON.parse(e.data) as EventMsg;
          handleEvent(ev);
        } catch {
          /* ignore */
        }
      };
      ws.onclose = () => {
        setSse(false);
        if (!closed) {
          setTimeout(connect, retry);
          retry = Math.min(retry * 1.5, 8000);
        }
      };
      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          /* ignore */
        }
      };
    };
    connect();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !closed) resync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', onVisible);
      try {
        ws?.close();
      } catch {
        /* ignore */
      }
    };
  }, [paired, handleEvent, setSse]);
}

export default function App() {
  const paired = useStore((s) => s.paired);
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const toast = useStore((s) => s.toast);
  const error = useStore((s) => s.error);
  const setError = useStore((s) => s.setError);
  const sseConnected = useStore((s) => s.sseConnected);
  const permissions = useStore((s) => s.permissions);
  const sessions = useStore((s) => s.sessions);
  const activeId = useStore((s) => s.activeId);
  const bootstrap = useStore((s) => s.bootstrap);
  const logout = useStore((s) => s.logout);
  const bootRef = useRef(false);

  useEventSocket();

  useEffect(() => {
    if (paired && !bootRef.current) {
      bootRef.current = true;
      void bootstrap();
    }
  }, [paired, bootstrap]);

  if (!paired) {
    return <Pair />;
  }

  const active = sessions.find((s) => s.id === activeId);
  const title = active?.title || active?.slug || 'OpenCode';

  return (
    <div className="app">
      <header className="header">
        <span className={`dot ${sseConnected ? 'on' : ''}`} />
        <h1>{title}</h1>
        <button className="icon-btn" title="断开" onClick={logout}>
          ⎋
        </button>
      </header>

      {error && (
        <div className="error-bar">
          <span>{error}</span>
          <button className="btn sm ghost" onClick={() => setError('')}>
            关闭
          </button>
        </div>
      )}

      <main className="main">
        {tab === 'chat' && <Chat />}
        {tab === 'changes' && <Changes />}
        {tab === 'status' && <Status />}
        {tab === 'terminal' && <Terminal />}
      </main>

      <nav className="tabbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            <span className="tab-icon">{t.icon}</span>
            {t.label}
            {t.id === 'changes' && permissions.length > 0 && (
              <span className="badge">{permissions.length}</span>
            )}
          </button>
        ))}
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
