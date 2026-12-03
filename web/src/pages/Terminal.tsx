import { useCallback, useEffect, useRef, useState } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { wsUrl } from '../api';
import { useStore } from '../store';

export default function Terminal() {
  const { ptyList, loadPtys, createPty, removePty, toastMsg } = useStore();
  const [activePty, setActivePty] = useState('');
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const resizeCleanupRef = useRef<(() => void) | null>(null);

  const teardown = useCallback(() => {
    try {
      wsRef.current?.close();
    } catch {
      /* ignore */
    }
    wsRef.current = null;
    try {
      resizeCleanupRef.current?.();
    } catch {
      /* ignore */
    }
    resizeCleanupRef.current = null;
    try {
      termRef.current?.dispose();
    } catch {
      /* ignore */
    }
    termRef.current = null;
    fitRef.current = null;
    if (hostRef.current) hostRef.current.innerHTML = '';
  }, []);

  const attach = useCallback(
    (ptyId: string) => {
      teardown();
      if (!ptyId || !hostRef.current) return;

      const term = new XTerm({
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 13,
        theme: {
          background: '#000000',
          foreground: '#e6edf7',
          cursor: '#3b82f6',
          selectionBackground: 'rgba(59,130,246,0.35)',
        },
        convertEol: false,
        scrollback: 5000,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);
      try {
        fit.fit();
      } catch {
        /* layout may not be ready */
      }
      termRef.current = term;
      fitRef.current = fit;

      const ws = new WebSocket(wsUrl(`/api/pty/${ptyId}`));
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        const dims = { cols: term.cols, rows: term.rows };
        ws.send(JSON.stringify({ type: 'resize', ...dims }));
      };
      ws.onmessage = (e) => {
        if (typeof e.data === 'string') term.write(e.data);
        else term.write(new Uint8Array(e.data));
      };
      ws.onclose = () => {
        term.write('\r\n\x1b[90m[连接断开]\x1b[0m\r\n');
      };
      ws.onerror = () => {
        toastMsg('终端连接失败');
      };
      wsRef.current = ws;

      term.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(data);
      });

      const onResize = () => {
        try {
          fit.fit();
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
          }
        } catch {
          /* ignore */
        }
      };
      window.addEventListener('resize', onResize);
      const ro = new ResizeObserver(onResize);
      ro.observe(hostRef.current);
      resizeCleanupRef.current = () => {
        window.removeEventListener('resize', onResize);
        ro.disconnect();
      };
    },
    [teardown, toastMsg],
  );

  useEffect(() => {
    void loadPtys();
  }, [loadPtys]);

  useEffect(() => {
    if (!activePty && ptyList.length) {
      setActivePty(ptyList[0].id);
    }
    if (activePty && !ptyList.some((p) => p.id === activePty)) {
      setActivePty(ptyList[0]?.id || '');
    }
  }, [ptyList, activePty]);

  useEffect(() => {
    attach(activePty);
    return () => teardown();
  }, [activePty, attach, teardown]);

  return (
    <div className="term-wrap">
      <div className="term-toolbar">
        {ptyList.map((p) => (
          <button
            key={p.id}
            className={`chip ${p.id === activePty ? 'active' : ''}`}
            onClick={() => setActivePty(p.id)}
          >
            {p.title || p.id.slice(-6)} {p.status === 'exited' ? '✕' : ''}
          </button>
        ))}
        <button
          className="chip new"
          onClick={async () => {
            try {
              await createPty();
              toastMsg('已创建终端');
            } catch (e) {
              toastMsg(e instanceof Error ? e.message : '创建失败');
            }
          }}
        >
          ＋ 终端
        </button>
        {activePty && (
          <button
            className="chip"
            onClick={async () => {
              await removePty(activePty);
              toastMsg('已关闭');
            }}
          >
            关闭
          </button>
        )}
        <button className="chip" onClick={() => attach(activePty)}>
          ⟳
        </button>
      </div>

      {ptyList.length === 0 ? (
        <div className="empty" style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
          <div>
            还没有终端
            <br />
            <button className="btn sm" style={{ marginTop: 12 }} onClick={() => void createPty()}>
              创建终端
            </button>
          </div>
        </div>
      ) : (
        <div className="term-host" ref={hostRef} />
      )}
    </div>
  );
}
