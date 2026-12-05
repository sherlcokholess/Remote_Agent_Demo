import { create } from 'zustand';
import {
  api,
  clearToken,
  getToken,
  Message,
  Permission,
  PtySession,
  Session,
  Todo,
  EventMsg,
} from './api';

export type Tab = 'chat' | 'changes' | 'status' | 'terminal';

interface State {
  paired: boolean;
  tab: Tab;
  sessions: Session[];
  activeId: string;
  messages: Message[];
  todos: Todo[];
  permissions: Permission[];
  busy: Record<string, boolean>;
  ptyList: PtySession[];
  sseConnected: boolean;
  error: string;
  toast: string;

  setTab: (t: Tab) => void;
  setError: (e: string) => void;
  toastMsg: (m: string) => void;
  logout: () => void;
  bootstrap: () => Promise<void>;
  loadSessions: () => Promise<void>;
  createSession: (directory?: string) => Promise<Session | null>;
  selectSession: (id: string) => Promise<void>;
  loadMessages: (id?: string) => Promise<void>;
  sendText: (text: string) => Promise<void>;
  abort: () => Promise<void>;
  loadPermissions: () => Promise<void>;
  replyPermission: (sessionID: string, permissionID: string, response: 'once' | 'always' | 'reject') => Promise<void>;
  loadTodos: (id?: string) => Promise<void>;
  loadPtys: () => Promise<void>;
  createPty: () => Promise<void>;
  removePty: (id: string) => Promise<void>;
  setSse: (v: boolean) => void;
  handleEvent: (ev: EventMsg) => void;
}

export const useStore = create<State>((set, get) => ({
  paired: !!getToken(),
  tab: 'chat',
  sessions: [],
  activeId: '',
  messages: [],
  todos: [],
  permissions: [],
  busy: {},
  ptyList: [],
  sseConnected: false,
  error: '',
  toast: '',

  setTab: (tab) => set({ tab }),
  setError: (error) => set({ error }),
  toastMsg: (toast) => {
    set({ toast });
    setTimeout(() => {
      if (get().toast === toast) set({ toast: '' });
    }, 2500);
  },
  logout: () => {
    clearToken();
    set({ paired: false, sessions: [], activeId: '', messages: [], todos: [], permissions: [] });
  },

  bootstrap: async () => {
    try {
      await get().loadSessions();
      await get().loadPermissions();
      const { sessions, activeId } = get();
      if (!activeId && sessions.length) {
        await get().selectSession(sessions[0].id);
      } else if (activeId) {
        await get().loadMessages();
        await get().loadTodos();
      }
      await get().loadPtys();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },

  loadSessions: async () => {
    const sessions = await api<Session[]>('/oc/session');
    sessions.sort((a, b) => (b.time?.updated || 0) - (a.time?.updated || 0));
    set({ sessions });
  },

  createSession: async (directory) => {
    const dir = directory || '/home/gao/remote_agent_demo/Remote_Agent_Demo';
    const s = await api<Session>(`/oc/session?directory=${encodeURIComponent(dir)}`, {
      method: 'POST',
      body: {},
    });
    set((st) => ({ sessions: [s, ...st.sessions], activeId: s.id, messages: [], todos: [] }));
    return s;
  },

  selectSession: async (id) => {
    set({ activeId: id, messages: [], todos: [] });
    await Promise.all([get().loadMessages(id), get().loadTodos(id)]);
  },

  loadMessages: async (id) => {
    const sid = id || get().activeId;
    if (!sid) return;
    const messages = await api<Message[]>(`/oc/session/${sid}/message`);
    set({ messages });
  },

  sendText: async (text) => {
    const sid = get().activeId;
    if (!sid || !text.trim()) return;
    const trimmed = text.trim();
    const optimistic: Message = {
      info: {
        id: `local_${Date.now()}`,
        sessionID: sid,
        role: 'user',
        time: { created: Date.now() },
      },
      parts: [{ type: 'text', text: trimmed }],
    };
    set((st) => ({
      messages: [...st.messages, optimistic],
      busy: { ...st.busy, [sid]: true },
    }));
    try {
      await api(`/oc/session/${sid}/prompt_async`, {
        method: 'POST',
        body: { parts: [{ type: 'text', text: trimmed }] },
      });
      // replace optimistic message with server truth
      await get().loadMessages(sid);
      void get().loadSessions();
    } catch (e) {
      set((st) => ({
        busy: { ...st.busy, [sid]: false },
        messages: st.messages.filter((m) => m.info.id !== optimistic.info.id),
      }));
      get().toastMsg(e instanceof Error ? e.message : '发送失败');
      throw e;
    }
  },

  abort: async () => {
    const sid = get().activeId;
    if (!sid) return;
    await api(`/oc/session/${sid}/abort`, { method: 'POST', body: {} });
    set((st) => ({ busy: { ...st.busy, [sid]: false } }));
    get().toastMsg('已中断');
  },

  loadPermissions: async () => {
    const permissions = await api<Permission[]>('/oc/permission');
    set({ permissions });
  },

  replyPermission: async (sessionID, permissionID, response) => {
    await api(`/oc/session/${sessionID}/permissions/${permissionID}`, {
      method: 'POST',
      body: { response },
    });
    set((st) => ({ permissions: st.permissions.filter((p) => p.id !== permissionID) }));
    get().toastMsg(response === 'reject' ? '已拒绝' : '已批准');
  },

  loadTodos: async (id) => {
    const sid = id || get().activeId;
    if (!sid) return;
    try {
      const todos = await api<Todo[]>(`/oc/session/${sid}/todo`);
      set({ todos });
    } catch {
      set({ todos: [] });
    }
  },

  loadPtys: async () => {
    try {
      const ptyList = await api<PtySession[]>('/oc/pty');
      set({ ptyList });
    } catch {
      set({ ptyList: [] });
    }
  },

  createPty: async () => {
    await api('/oc/pty', { method: 'POST', body: {} });
    await get().loadPtys();
  },

  removePty: async (id) => {
    await api(`/oc/pty/${id}`, { method: 'DELETE' });
    await get().loadPtys();
  },

  setSse: (sseConnected) => set({ sseConnected }),

  handleEvent: (ev) => {
    const st = get();
    const props = (ev.properties || {}) as Record<string, unknown>;

    switch (ev.type) {
      case 'message.updated': {
        const info = props.info as Message['info'] | undefined;
        if (!info) break;
        const idx = st.messages.findIndex((m) => m.info.id === info.id);
        if (idx >= 0) {
          const messages = [...st.messages];
          messages[idx] = { ...messages[idx], info: { ...messages[idx].info, ...info } };
          set({ messages });
        } else if (info.role === 'user' || info.role === 'assistant') {
          // new assistant message (from prompt_async)
          if (!st.messages.some((m) => m.info.id === info.id)) {
            set({
              messages: [
                ...st.messages,
                { info, parts: [] },
              ],
            });
          }
        }
        break;
      }
      case 'message.part.updated': {
        const part = props.part as Message['parts'][number] | undefined;
        if (!part || !part.messageID) break;
        const messages = [...st.messages];
        let idx = messages.findIndex((m) => m.info.id === part.messageID);
        if (idx < 0) {
          // create placeholder assistant message if missing
          messages.push({
            info: {
              id: part.messageID,
              sessionID: (part.sessionID as string) || st.activeId,
              role: 'assistant',
              time: { created: Date.now() },
            },
            parts: [],
          });
          idx = messages.length - 1;
        }
        const msg = { ...messages[idx] };
        const parts = [...msg.parts];
        const pidx = parts.findIndex((p) => p.id === part.id);
        if (pidx >= 0) {
          const existing = parts[pidx];
          if (
            (props.delta as string | undefined) &&
            existing.type === 'text' &&
            typeof existing.text === 'string'
          ) {
            parts[pidx] = { ...existing, text: existing.text + (props.delta as string) };
          } else {
            parts[pidx] = { ...existing, ...part };
          }
        } else {
          parts.push(part);
        }
        msg.parts = parts;
        messages[idx] = msg;
        set({ messages });
        break;
      }
      case 'permission.updated': {
        const perm = props as unknown as Permission;
        if (!perm?.id) break;
        if (!st.permissions.some((p) => p.id === perm.id)) {
          set({ permissions: [...st.permissions, perm] });
        }
        break;
      }
      case 'permission.replied': {
        const pid = props.permissionID as string;
        set({ permissions: st.permissions.filter((p) => p.id !== pid) });
        break;
      }
      case 'todo.updated': {
        if ((props.sessionID as string) === st.activeId || !st.activeId) {
          set({ todos: (props.todos as Todo[]) || [] });
        }
        break;
      }
      case 'session.status': {
        const sid = props.sessionID as string;
        const status = props.status as { type?: string } | undefined;
        const busy = status?.type === 'busy';
        set({ busy: { ...get().busy, [sid]: busy } });
        if (sid === get().activeId && !busy) {
          void get().loadMessages();
          void get().loadTodos();
          void get().loadSessions();
          void get().loadPermissions();
        }
        break;
      }
      case 'session.idle': {
        const sid = props.sessionID as string;
        set({ busy: { ...get().busy, [sid]: false } });
        if (sid === get().activeId) {
          void get().loadMessages();
          void get().loadTodos();
          void get().loadSessions();
          void get().loadPermissions();
        }
        break;
      }
      case 'session.created':
      case 'session.updated':
      case 'session.deleted':
        void get().loadSessions();
        break;
      case 'pty.created':
      case 'pty.updated':
      case 'pty.exited':
      case 'pty.deleted':
        void get().loadPtys();
        break;
      case 'gateway.sse_reconnect':
        set({ sseConnected: false });
        break;
      case 'server.connected':
        set({ sseConnected: true });
        break;
      default:
        break;
    }
  },
}));
