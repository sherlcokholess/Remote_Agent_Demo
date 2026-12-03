const TOKEN_KEY = 'oc_token';

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}
export function setToken(t: string) {
  localStorage.setItem(TOKEN_KEY, t);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseError(res: Response): Promise<never> {
  let detail = res.statusText;
  try {
    const data = await res.json();
    detail = data.detail || JSON.stringify(data);
  } catch {
    /* ignore */
  }
  throw new ApiError(res.status, detail);
}

export async function api<T = unknown>(
  path: string,
  opts: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(path.startsWith('/api') ? path : `/api${path}`, {
    method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
  if (!res.ok) await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export async function pair(pin: string): Promise<string> {
  const res = await fetch('/api/auth/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (!res.ok) await parseError(res);
  const data = await res.json();
  setToken(data.token);
  return data.token;
}

export function wsUrl(path: string): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = getToken();
  const sep = path.includes('?') ? '&' : '?';
  return `${proto}//${location.host}${path}${sep}token=${encodeURIComponent(token)}`;
}

// ---- opencode types (subset) ----

export interface Session {
  id: string;
  title?: string;
  directory?: string;
  slug?: string;
  time?: { created: number; updated: number };
  summary?: { additions: number; deletions: number; files: number };
  agent?: string;
  model?: { id?: string; providerID?: string };
}

export interface Part {
  id?: string;
  type: string;
  text?: string;
  name?: string;
  status?: string;
  title?: string;
  path?: string;
  tool?: string;
  state?: { title?: string; status?: string; input?: unknown; output?: string };
  time?: { start?: number; end?: number };
  sessionID?: string;
  messageID?: string;
}

export interface Message {
  info: {
    id: string;
    sessionID: string;
    role: 'user' | 'assistant' | 'system';
    time: { created: number; completed?: number };
    modelID?: string;
    providerID?: string;
    finish?: string;
    tokens?: { total?: number; input?: number; output?: number };
  };
  parts: Part[];
}

export interface Permission {
  id: string;
  type: string;
  pattern?: string | string[];
  sessionID: string;
  messageID?: string;
  title: string;
  metadata?: Record<string, unknown>;
  time?: { created: number };
}

export interface Todo {
  content: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority?: string;
  id?: string;
}

export interface PtySession {
  id: string;
  title?: string;
  status?: string;
  cwd?: string;
  pid?: number;
}

export interface FileEntry {
  name?: string;
  path?: string;
  absolute?: string;
  type?: string;
  ignored?: boolean;
}

export interface EventMsg {
  type: string;
  properties?: Record<string, unknown>;
  directory?: string;
}
