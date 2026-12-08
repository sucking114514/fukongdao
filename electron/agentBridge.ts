import { BrowserWindow, ipcMain } from 'electron';
import crypto from 'node:crypto';
import http, { IncomingMessage, ServerResponse } from 'node:http';
import * as nmbApi from './nmbApi';
import { getStore } from './store';

export interface AgentBridgeStatus {
  enabled: boolean;
  running: boolean;
  host: string;
  port: number;
  allowScreenshot: boolean;
  error: string | null;
}

type PendingRendererRpc = {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
};

const MAX_BODY_BYTES = 128 * 1024;
const RPC_TIMEOUT_MS = 8000;

function safeTokenEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || b.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          resolve(parsed as Record<string, unknown>);
        } else {
          reject(new Error('JSON body must be an object'));
        }
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function enrichPost(post: nmbApi.RawPost) {
  return {
    id: post.id,
    fid: post.fid,
    replyCount: post.ReplyCount,
    user_hash: post.user_hash,
    now: post.now,
    title: post.title && post.title !== '无标题' ? post.title : '',
    name: post.name && post.name !== '无名氏' ? post.name : '',
    plainText: nmbApi.stripHtmlPlain(post.content),
    img: post.img || '',
    ext: post.ext || '',
    sage: post.sage === 1,
    admin: post.admin === 1,
  };
}

/**
 * Local-only (127.0.0.1) HTTP+JSON bridge for debugging & companion agents.
 * - Disabled by default; enabled explicitly in Settings -> Advanced.
 * - Bearer token authenticated (never exposes userhash cookie values).
 * - Strictly read-only + UI navigation + draft prefill (never auto-submits posts/replies).
 */
export class AgentBridgeServer {
  private server: http.Server | null = null;
  private running = false;
  private activePort = 17865;
  private lastError: string | null = null;
  private getMainWindow: () => BrowserWindow | null;
  private onStatusChange: (status: AgentBridgeStatus) => void;
  private pending = new Map<string, PendingRendererRpc>();
  private rpcSeq = 0;

  constructor(
    getMainWindow: () => BrowserWindow | null,
    onStatusChange: (status: AgentBridgeStatus) => void,
  ) {
    this.getMainWindow = getMainWindow;
    this.onStatusChange = onStatusChange;

    ipcMain.on(
      'agent:rpc-reply',
      (_event, msg: { reqId: string; ok: boolean; data?: unknown; error?: string }) => {
        const entry = this.pending.get(msg.reqId);
        if (!entry) return;
        this.pending.delete(msg.reqId);
        clearTimeout(entry.timer);
        if (msg.ok) entry.resolve(msg.data);
        else entry.reject(new Error(msg.error || 'Renderer command failed'));
      },
    );
  }

  getStatus(): AgentBridgeStatus {
    const s = getStore().getSettings();
    return {
      enabled: Boolean(s.agentBridgeEnabled),
      running: this.running,
      host: '127.0.0.1',
      port: this.running ? this.activePort : s.agentBridgePort || 17865,
      allowScreenshot: Boolean(s.agentBridgeAllowScreenshot),
      error: this.lastError,
    };
  }

  async syncWithSettings(): Promise<AgentBridgeStatus> {
    const s = getStore().getSettings();
    const wantEnabled = Boolean(s.agentBridgeEnabled);
    const wantPort = s.agentBridgePort || 17865;

    if (!wantEnabled) {
      await this.stop();
      this.lastError = null;
      const st = this.getStatus();
      this.onStatusChange(st);
      return st;
    }

    if (this.running && this.activePort === wantPort) {
      const st = this.getStatus();
      this.onStatusChange(st);
      return st;
    }

    await this.stop();
    await this.start(wantPort);
    const st = this.getStatus();
    this.onStatusChange(st);
    return st;
  }

  private start(port: number): Promise<void> {
    return new Promise((resolve) => {
      this.lastError = null;
      const srv = http.createServer((req, res) => {
        void this.handleRequest(req, res);
      });
      srv.once('error', (err: NodeJS.ErrnoException) => {
        this.running = false;
        this.server = null;
        this.lastError =
          err.code === 'EADDRINUSE'
            ? `端口 ${port} 已被占用，请更换端口`
            : `启动失败：${err.message}`;
        resolve();
      });
      srv.listen(port, '127.0.0.1', () => {
        this.server = srv;
        this.running = true;
        this.activePort = port;
        this.lastError = null;
        resolve();
      });
    });
  }

  stop(): Promise<void> {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Agent bridge stopped'));
      this.pending.delete(id);
    }
    return new Promise((resolve) => {
      if (!this.server) {
        this.running = false;
        resolve();
        return;
      }
      const srv = this.server;
      this.server = null;
      this.running = false;
      srv.close(() => resolve());
    });
  }

  private callRenderer(action: string, payload?: unknown): Promise<unknown> {
    const win = this.getMainWindow();
    if (!win || win.isDestroyed()) {
      return Promise.reject(new Error('主窗口未就绪'));
    }
    const reqId = `rpc-${++this.rpcSeq}-${Date.now()}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        reject(new Error(`渲染进程响应超时 (${action})`));
      }, RPC_TIMEOUT_MS);
      this.pending.set(reqId, { resolve, reject, timer });
      win.webContents.send('agent:rpc-request', { reqId, action, payload });
    });
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = (req.method || 'GET').toUpperCase();
    const url = new URL(req.url || '/', `http://127.0.0.1:${this.activePort}`);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (method === 'GET' && pathname === '/v1/health') {
      sendJson(res, 200, {
        ok: true,
        app: 'fukongdao',
        version: '0.2.0',
        authRequired: true,
        capabilities: ['read', 'ui-navigate', 'draft-only'],
      });
      return;
    }

    const store = getStore();
    const settings = store.getSettings();
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!safeTokenEqual(bearer, settings.agentBridgeToken)) {
      sendJson(res, 401, { ok: false, error: 'Unauthorized: missing or invalid Bearer token' });
      return;
    }

    try {
      // Read sanitized state
      if (method === 'GET' && pathname === '/v1/state') {
        const uiState = (await this.callRenderer('get-state')) as Record<string, unknown>;
        const pubCookies = store.getPublicCookies();
        const active = pubCookies.cookies.find((c) => c.id === pubCookies.activeCookieId) ?? null;
        const watchMap = store.getFeedWatchMap();
        const unreadFeeds = Object.entries(watchMap)
          .filter(([, e]) => e.hasUnread)
          .map(([id, e]) => ({ id: Number(id), mode: e.mode, reason: e.unreadReason, delta: e.unreadDelta }));
        sendJson(res, 200, {
          ok: true,
          ...uiState,
          activeCookie: active
            ? { id: active.id, cookieName: active.cookieName, customLabel: active.customLabel }
            : null,
          cookieCount: pubCookies.cookies.length,
          unreadFeeds,
        });
        return;
      }

      if (method === 'GET' && pathname === '/v1/view/threads') {
        const data = await this.callRenderer('get-view-threads');
        sendJson(res, 200, { ok: true, threads: data });
        return;
      }

      if (method === 'GET' && pathname === '/v1/view/detail') {
        const data = await this.callRenderer('get-view-detail');
        sendJson(res, 200, { ok: true, detail: data });
        return;
      }

      if (method === 'GET' && pathname === '/v1/api/forums') {
        const [timelines, forumGroups] = await Promise.all([
          nmbApi.getTimelineList(settings.apiBase),
          nmbApi.getForumList(settings.apiBase),
        ]);
        sendJson(res, 200, { ok: true, timelines, forumGroups });
        return;
      }

      if (method === 'GET' && pathname === '/v1/api/timeline') {
        const id = Number(url.searchParams.get('id') || '1');
        const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
        const items = await nmbApi.getTimeline(settings.apiBase, id, page, store.getCookiePlain());
        sendJson(res, 200, { ok: true, id, page, items: items.map(enrichPost) });
        return;
      }

      if (method === 'GET' && pathname === '/v1/api/forum') {
        const fid = Number(url.searchParams.get('id') || url.searchParams.get('fid') || '4');
        const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
        const items = await nmbApi.getForumThreads(settings.apiBase, fid, page, store.getCookiePlain());
        sendJson(res, 200, { ok: true, fid, page, items: items.map(enrichPost) });
        return;
      }

      if (method === 'GET' && pathname === '/v1/api/thread') {
        const id = Number(url.searchParams.get('id'));
        const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
        const onlyPo = url.searchParams.get('po') === '1' || url.searchParams.get('po') === 'true';
        if (!Number.isInteger(id) || id <= 0) {
          sendJson(res, 400, { ok: false, error: 'Invalid thread id' });
          return;
        }
        const raw = onlyPo
          ? await nmbApi.getThreadPo(settings.apiBase, id, page, store.getCookiePlain())
          : await nmbApi.getThread(settings.apiBase, id, page, store.getCookiePlain());
        const replies = (raw.Replies || [])
          .filter((r) => !(settings.hideTips && r.id === 9999999))
          .map(enrichPost);
        sendJson(res, 200, { ok: true, page, onlyPo, thread: enrichPost(raw), replies });
        return;
      }

      if (method === 'GET' && pathname === '/v1/ui/screenshot') {
        if (!settings.agentBridgeAllowScreenshot) {
          sendJson(res, 403, {
            ok: false,
            error: 'Screenshot disabled. Enable it in Settings -> Advanced -> Agent Bridge.',
          });
          return;
        }
        const win = this.getMainWindow();
        if (!win || win.isDestroyed()) {
          sendJson(res, 503, { ok: false, error: 'Window unavailable' });
          return;
        }
        const img = await win.webContents.capturePage();
        const png = img.toPNG();
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': png.length,
          'Cache-Control': 'no-store',
        });
        res.end(png);
        return;
      }

      // UI control endpoints (POST)
      if (method === 'POST' && pathname === '/v1/ui/navigate') {
        const body = await readJsonBody(req);
        const result = await this.callRenderer('navigate', body);
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (method === 'POST' && pathname === '/v1/ui/open-thread') {
        const body = await readJsonBody(req);
        const id = Number(body.id);
        if (!Number.isInteger(id) || id <= 0) {
          sendJson(res, 400, { ok: false, error: 'Missing or invalid numeric field: id' });
          return;
        }
        const page = body.page ? Math.max(1, Number(body.page)) : 1;
        const highlightId = body.highlightId ? Number(body.highlightId) : undefined;
        const result = await this.callRenderer('open-thread', { id, page, highlightId });
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (method === 'POST' && pathname === '/v1/ui/close-thread') {
        const result = await this.callRenderer('close-thread');
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (method === 'POST' && pathname === '/v1/ui/jump-page') {
        const body = await readJsonBody(req);
        const page = Math.max(1, Number(body.page || 1));
        const result = await this.callRenderer('jump-page', { page });
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (method === 'POST' && pathname === '/v1/ui/only-po') {
        const body = await readJsonBody(req);
        const result = await this.callRenderer('set-only-po', { onlyPo: Boolean(body.onlyPo) });
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (method === 'POST' && pathname === '/v1/ui/theme') {
        const body = await readJsonBody(req);
        const theme = String(body.theme || '');
        if (!['light', 'dark', 'system', 'green', 'sepia'].includes(theme)) {
          sendJson(res, 400, { ok: false, error: 'Invalid theme. Use light|dark|system|green|sepia' });
          return;
        }
        const result = await this.callRenderer('set-theme', { theme });
        sendJson(res, 200, { ok: true, result });
        return;
      }

      // Draft-only endpoints — NEVER auto-submit posts or replies
      if (method === 'POST' && pathname === '/v1/ui/draft-reply') {
        const body = await readJsonBody(req);
        const content = typeof body.content === 'string' ? body.content : '';
        const title = typeof body.title === 'string' ? body.title : undefined;
        const append = Boolean(body.append);
        const threadId = body.threadId ? Number(body.threadId) : undefined;
        const result = await this.callRenderer('draft-reply', { content, title, append, threadId });
        sendJson(res, 200, { ok: true, draftOnly: true, result });
        return;
      }

      if (method === 'POST' && pathname === '/v1/ui/draft-thread') {
        const body = await readJsonBody(req);
        const fid = body.fid ? Number(body.fid) : undefined;
        const title = typeof body.title === 'string' ? body.title : '';
        const content = typeof body.content === 'string' ? body.content : '';
        const result = await this.callRenderer('draft-thread', { fid, title, content });
        sendJson(res, 200, { ok: true, draftOnly: true, result });
        return;
      }

      sendJson(res, 404, { ok: false, error: `Unknown route: ${method} ${pathname}` });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
}
