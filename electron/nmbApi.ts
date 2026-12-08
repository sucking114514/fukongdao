const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 FuKongDao/0.2';

export class HttpStatusError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'HttpStatusError';
    this.statusCode = statusCode;
  }
}

export interface CdnEntry {
  url: string;
  rate: number;
}

export interface RawPost {
  id: number;
  fid?: number;
  ReplyCount?: number;
  img?: string;
  ext?: string;
  now: string;
  user_hash: string;
  name?: string;
  title?: string;
  content: string;
  sage?: number;
  admin?: number;
  Hide?: number;
  status?: string;
  Replies?: RawPost[];
  RemainReplies?: number;
}

export interface ImageUploadPayload {
  name: string;
  mimeType: string;
  base64: string;
}

export interface PostThreadParams {
  apiBase: string;
  webBase: string;
  fid: number;
  title?: string;
  content: string;
  name?: string;
  email?: string;
  water: boolean;
  image?: ImageUploadPayload | null;
  userhash: string;
}

export interface ReplyThreadParams {
  apiBase: string;
  webBase: string;
  resto: number;
  title?: string;
  content: string;
  name?: string;
  email?: string;
  water: boolean;
  image?: ImageUploadPayload | null;
  userhash: string;
}

const refCache = new Map<number, { data: RawPost; expiresAt: number }>();
const REF_TTL_MS = 5 * 60 * 1000;

export function formatCookieValue(rawHash: string): string {
  const clean = rawHash.trim().replace(/^userhash=/i, '');
  if (/%[0-9A-Fa-f]{2}/.test(clean)) {
    return clean;
  }
  return encodeURIComponent(clean);
}

function buildHeaders(userhash?: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': DEFAULT_UA,
    Accept: 'application/json, text/plain, */*',
    ...extra,
  };
  if (userhash) {
    headers.Cookie = `userhash=${formatCookieValue(userhash)}`;
  }
  return headers;
}

function normalizePost(raw: Record<string, unknown>): RawPost {
  const id = Number(raw.id);
  const fid = raw.fid !== undefined && raw.fid !== '' ? Number(raw.fid) : undefined;
  const rcRaw = raw.ReplyCount ?? raw.reply_count ?? raw.replyCount;
  const replyCount =
    rcRaw !== undefined && rcRaw !== null && rcRaw !== '' && Number.isFinite(Number(rcRaw))
      ? Number(rcRaw)
      : undefined;
  const replies = Array.isArray(raw.Replies)
    ? raw.Replies.map((r) => normalizePost(r as Record<string, unknown>))
    : undefined;

  return {
    ...(raw as unknown as RawPost),
    id: Number.isFinite(id) ? id : 0,
    fid: fid !== undefined && Number.isFinite(fid) ? fid : undefined,
    ReplyCount: replyCount,
    admin: Number(raw.admin || 0),
    sage: Number(raw.sage || 0),
    Hide: raw.Hide !== undefined ? Number(raw.Hide) : undefined,
    img: typeof raw.img === 'string' ? raw.img : '',
    ext: typeof raw.ext === 'string' ? raw.ext : '',
    now: typeof raw.now === 'string' ? raw.now : '',
    user_hash: typeof raw.user_hash === 'string' ? raw.user_hash : '',
    name: typeof raw.name === 'string' ? raw.name : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    Replies: replies,
  };
}

export function stripHtmlPlain(html?: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&gt;/gi, '>')
    .replace(/&lt;/gi, '<')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchApiJson<T>(url: string, userhash?: string): Promise<T> {
  const res = await fetch(url, {
    headers: buildHeaders(userhash),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();

  if (!res.ok) {
    throw new HttpStatusError(`接口请求失败 (HTTP ${res.status}): ${extractBriefError(text)}`, res.status);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`接口返回了非 JSON 数据: ${extractBriefError(text)}`);
  }

  if (typeof parsed === 'string') {
    throw new Error(parsed);
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    if (rec.success === false) {
      const msg =
        typeof rec.error === 'string'
          ? rec.error
          : typeof rec.info === 'string'
            ? rec.info
            : '请求被服务器拒绝';
      throw new Error(msg);
    }
  }
  return parsed as T;
}

function extractBriefError(raw: string): string {
  const cleaned = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 140) || '未知错误';
}

export async function getCDNPath(apiBase: string): Promise<string> {
  try {
    const list = await fetchApiJson<CdnEntry[]>(`${apiBase}/Api/getCDNPath`);
    if (Array.isArray(list) && list.length > 0) {
      const sorted = [...list].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
      const url = sorted[0]?.url;
      if (typeof url === 'string' && url.startsWith('http')) {
        return url.endsWith('/') ? url : `${url}/`;
      }
    }
  } catch {
    // fallback to primary CDN
  }
  return 'https://image.nmb.best/';
}

export async function getForumList(apiBase: string): Promise<unknown[]> {
  return fetchApiJson<unknown[]>(`${apiBase}/Api/getForumList`);
}

export async function getTimelineList(apiBase: string): Promise<unknown[]> {
  return fetchApiJson<unknown[]>(`${apiBase}/Api/getTimelineList`);
}

export async function getTimeline(apiBase: string, id: number, page: number, userhash?: string): Promise<RawPost[]> {
  const data = await fetchApiJson<Record<string, unknown>[]>(
    `${apiBase}/Api/timeline?id=${encodeURIComponent(id)}&page=${encodeURIComponent(page)}`,
    userhash,
  );
  return Array.isArray(data) ? data.map(normalizePost) : [];
}

export async function getForumThreads(apiBase: string, fid: number, page: number, userhash?: string): Promise<RawPost[]> {
  const data = await fetchApiJson<Record<string, unknown>[]>(
    `${apiBase}/Api/showf?id=${encodeURIComponent(fid)}&page=${encodeURIComponent(page)}`,
    userhash,
  );
  return Array.isArray(data) ? data.map(normalizePost) : [];
}

export async function getThread(apiBase: string, id: number, page: number, userhash?: string): Promise<RawPost> {
  const data = await fetchApiJson<Record<string, unknown>>(
    `${apiBase}/Api/thread?id=${encodeURIComponent(id)}&page=${encodeURIComponent(page)}`,
    userhash,
  );
  return normalizePost(data);
}

export async function getThreadPo(apiBase: string, id: number, page: number, userhash?: string): Promise<RawPost> {
  const data = await fetchApiJson<Record<string, unknown>>(
    `${apiBase}/Api/po?id=${encodeURIComponent(id)}&page=${encodeURIComponent(page)}`,
    userhash,
  );
  return normalizePost(data);
}

export async function getRef(apiBase: string, id: number, userhash?: string): Promise<RawPost> {
  const cached = refCache.get(id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const raw = await fetchApiJson<Record<string, unknown>>(
    `${apiBase}/Api/ref?id=${encodeURIComponent(id)}`,
    userhash,
  );
  const data = normalizePost(raw);
  if (refCache.size > 300) {
    const oldest = refCache.keys().next().value;
    if (oldest !== undefined) refCache.delete(oldest);
  }
  refCache.set(id, { data, expiresAt: Date.now() + REF_TTL_MS });
  return data;
}

export async function getFeed(apiBase: string, uuid: string, page: number): Promise<RawPost[]> {
  const data = await fetchApiJson<Record<string, unknown>[]>(
    `${apiBase}/Api/feed?uuid=${encodeURIComponent(uuid)}&page=${encodeURIComponent(page)}`,
  );
  return Array.isArray(data) ? data.map(normalizePost) : [];
}

export async function addFeed(apiBase: string, uuid: string, tid: number): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`${apiBase}/Api/addFeed?uuid=${encodeURIComponent(uuid)}&tid=${encodeURIComponent(tid)}`, {
    headers: buildHeaders(),
    signal: AbortSignal.timeout(12000),
  });
  const text = await res.text();
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed === 'string') {
      const ok = /成功/.test(parsed) || res.ok;
      return { ok, message: parsed };
    }
    if (parsed && typeof parsed === 'object') {
      const rec = parsed as Record<string, unknown>;
      return {
        ok: rec.success !== false && res.ok,
        message: String(rec.info || rec.error || '订阅成功'),
      };
    }
  } catch {
    // non-json response
  }
  return { ok: res.ok, message: extractBriefError(text) || '订阅操作完成' };
}

export async function delFeed(apiBase: string, uuid: string, tid: number): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`${apiBase}/Api/delFeed?uuid=${encodeURIComponent(uuid)}&tid=${encodeURIComponent(tid)}`, {
    headers: buildHeaders(),
    signal: AbortSignal.timeout(12000),
  });
  const text = await res.text();
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed === 'string') {
      const ok = /成功|取消/.test(parsed) || res.ok;
      return { ok, message: parsed };
    }
    if (parsed && typeof parsed === 'object') {
      const rec = parsed as Record<string, unknown>;
      return {
        ok: rec.success !== false && res.ok,
        message: String(rec.info || rec.error || '已取消订阅'),
      };
    }
  } catch {
    // non-json response
  }
  return { ok: res.ok, message: extractBriefError(text) || '已取消订阅' };
}

function collectSessionCookies(res: Response, baseCookie: string): string {
  const parts = new Map<string, string>();
  for (const segment of baseCookie.split(';')) {
    const idx = segment.indexOf('=');
    if (idx > 0) {
      parts.set(segment.slice(0, idx).trim(), segment.slice(idx + 1).trim());
    }
  }
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const sc of setCookies) {
    const first = sc.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) {
      parts.set(first.slice(0, idx).trim(), first.slice(idx + 1).trim());
    }
  }
  return Array.from(parts.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function fetchFormToken(pageUrl: string, userhash: string): Promise<{ hash?: string; cookieHeader: string }> {
  const initialCookie = `userhash=${formatCookieValue(userhash)}`;
  try {
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Cookie: initialCookie,
      },
      signal: AbortSignal.timeout(12000),
    });
    const html = await res.text();
    const match =
      html.match(/name=["']__hash__["'][^>]*value=["']([^"']+)["']/i) ||
      html.match(/value=["']([^"']+)["'][^>]*name=["']__hash__["']/i);
    return {
      hash: match?.[1],
      cookieHeader: collectSessionCookies(res, initialCookie),
    };
  } catch {
    return { cookieHeader: initialCookie };
  }
}

function cleanThinkPhpMessage(raw: string): string {
  return raw
    .replace(/跳转提示/g, '')
    .replace(/:\(|:\)/g, '')
    .replace(/页面自动\s*跳转\s*等待时间[：:]\s*\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSubmitResponse(
  status: number,
  location: string | null,
  body: string,
): { ok: boolean; message: string; threadId?: number } {
  const trimmed = body.trim();

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const ok = obj.success === true || obj.status === 1;
      const msg = String(obj.info || obj.error || obj.message || (ok ? '发送成功' : '发送失败'));
      return { ok, message: msg };
    } catch {
      // fall through
    }
  }

  const successMatch = body.match(/<p[^>]*class=["'][^"']*success[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const errorMatch = body.match(/<p[^>]*class=["'][^"']*error[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const jumpUrlMatch =
    body.match(/id=["']href["'][^>]*href=["']([^"']+)["']/i) ||
    body.match(/href=["']([^"']+)["'][^>]*id=["']href["']/i);
  const tidSource = location || jumpUrlMatch?.[1] || '';
  const tidMatch = tidSource.match(/\/t\/(\d+)/i);
  const threadId = tidMatch ? Number(tidMatch[1]) : undefined;

  if (successMatch) {
    const msg = cleanThinkPhpMessage(successMatch[1].replace(/<[^>]+>/g, '')) || '发送成功';
    return { ok: true, message: msg, threadId };
  }
  if (errorMatch) {
    const msg = cleanThinkPhpMessage(errorMatch[1].replace(/<[^>]+>/g, '')) || '发送失败';
    return { ok: false, message: msg };
  }

  const plainText = cleanThinkPhpMessage(
    body
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  );

  if (status >= 300 && status < 400 && location) {
    return { ok: true, message: '发送成功', threadId };
  }
  if (
    /回复成功|发帖成功|发串成功|提交成功|成功/.test(plainText) &&
    !/失败|错误|禁止|没有|请先|必须|太长|太短/.test(plainText)
  ) {
    return { ok: true, message: plainText.slice(0, 120), threadId };
  }
  if (/饼干|登录|令牌|验证|频率|冷却|太快|太长|太短|字数|禁言|碎|封禁|不能为空|错误|失败|sage/i.test(plainText)) {
    return { ok: false, message: plainText.slice(0, 180) };
  }

  return {
    ok: status >= 200 && status < 300,
    message: plainText.slice(0, 160) || `HTTP ${status}`,
    threadId,
  };
}

function appendImageToForm(form: FormData, image?: ImageUploadPayload | null): void {
  if (!image || !image.base64) return;
  const cleanBase64 = image.base64.includes(',') ? image.base64.split(',')[1] : image.base64;
  const buf = Buffer.from(cleanBase64, 'base64');
  const blob = new Blob([buf], { type: image.mimeType || 'image/png' });
  form.append('image', blob, image.name || 'image.png');
}

export async function postThread(
  params: PostThreadParams,
): Promise<{ ok: boolean; message: string; threadId?: number }> {
  const referer = `${params.webBase}/Forum/showf/id/${params.fid}.html`;
  const token = await fetchFormToken(referer, params.userhash);

  const form = new FormData();
  form.append('fid', String(params.fid));
  form.append('name', params.name ?? '');
  form.append('email', params.email ?? '');
  form.append('title', params.title ?? '');
  form.append('content', params.content);
  if (params.water) {
    form.append('water', 'true');
  }
  if (token.hash) {
    form.append('__hash__', token.hash);
  }
  appendImageToForm(form, params.image);

  const res = await fetch(`${params.webBase}/Home/Forum/doPostThread.html`, {
    method: 'POST',
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: token.cookieHeader,
      Referer: referer,
      Origin: params.webBase,
    },
    body: form,
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });

  const body = await res.text();
  return parseSubmitResponse(res.status, res.headers.get('location'), body);
}

export async function replyThread(params: ReplyThreadParams): Promise<{ ok: boolean; message: string }> {
  const referer = `${params.webBase}/t/${params.resto}`;
  const token = await fetchFormToken(referer, params.userhash);

  const form = new FormData();
  form.append('resto', String(params.resto));
  form.append('name', params.name ?? '');
  form.append('email', params.email ?? '');
  form.append('title', params.title ?? '');
  form.append('content', params.content);
  if (params.water) {
    form.append('water', 'true');
  }
  if (token.hash) {
    form.append('__hash__', token.hash);
  }
  appendImageToForm(form, params.image);

  const res = await fetch(`${params.webBase}/Home/Forum/doReplyThread.html`, {
    method: 'POST',
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: token.cookieHeader,
      Referer: referer,
      Origin: params.webBase,
    },
    body: form,
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });

  const body = await res.text();
  const parsed = parseSubmitResponse(res.status, res.headers.get('location'), body);
  return { ok: parsed.ok, message: parsed.message };
}

export async function fetchLiveKaomoji(webBase: string): Promise<string[]> {
  const res = await fetch(`${webBase}/Public/Js/h.desktop.js`, {
    headers: { 'User-Agent': DEFAULT_UA },
    signal: AbortSignal.timeout(10000),
  });
  const js = await res.text();
  const match = js.match(/var\s+emotList\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) {
    throw new Error('未能从网页脚本解析颜文字列表');
  }
  const arr = JSON.parse(match[1]);
  if (!Array.isArray(arr)) {
    throw new Error('颜文字数据格式异常');
  }
  return arr.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export const DEFAULT_REPORT_REASONS: readonly string[] = [
  '黄赌毒',
  '政治敏感',
  '谣言欺诈',
  '广告q群',
  '引战辱骂',
  '串版',
  '错字自删',
  '错饼自删',
];

let reportReasonsCache: { reasons: string[]; fetchedAt: number } | null = null;
const REPORT_REASONS_TTL_MS = 60 * 60 * 1000;

export async function fetchReportReasons(
  webBase: string,
): Promise<{ reasons: string[]; source: 'live' | 'cache' | 'fallback' }> {
  const now = Date.now();
  if (reportReasonsCache && now - reportReasonsCache.fetchedAt < REPORT_REASONS_TTL_MS) {
    return { reasons: [...reportReasonsCache.reasons], source: 'cache' };
  }
  try {
    const res = await fetch(`${webBase}/t/52752005`, {
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: `${webBase}/`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/var\s+reportReason\s*=\s*(\[[\s\S]*?\]);/);
      if (match?.[1]) {
        // Strip trailing commas before closing bracket (present in official inline JS)
        const normalized = match[1].replace(/,\s*\]/g, ']').replace(/'/g, '"');
        const parsed = JSON.parse(normalized);
        if (Array.isArray(parsed)) {
          const list = parsed
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim());
          if (list.length > 0) {
            reportReasonsCache = { reasons: list, fetchedAt: now };
            return { reasons: [...list], source: 'live' };
          }
        }
      }
    }
  } catch {
    // fallback to built-in official reasons
  }
  return { reasons: [...DEFAULT_REPORT_REASONS], source: 'fallback' };
}

function guessImageMime(url: string, headerType?: string | null): string {
  const ct = (headerType || '').split(';')[0].trim().toLowerCase();
  if (ct.startsWith('image/')) return ct;
  const lower = url.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/jpeg';
}

export async function downloadImageWithMime(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: 'https://www.nmbxd1.com/',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    throw new Error(`下载图片失败 (HTTP ${res.status})`);
  }
  const ab = await res.arrayBuffer();
  return {
    buffer: Buffer.from(ab),
    mimeType: guessImageMime(url, res.headers.get('content-type')),
  };
}

export async function downloadImageBuffer(url: string): Promise<Buffer> {
  const { buffer } = await downloadImageWithMime(url);
  return buffer;
}
