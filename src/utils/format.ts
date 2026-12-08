/**
 * Format NMB timestamp e.g. "2023-11-16(四)23:33:20" -> "2023-11-16 23:33"
 */
export function formatPostTime(raw?: string): string {
  if (!raw) return '';
  const m = raw.match(/(\d{4}-\d{2}-\d{2})(?:\([^)]*\)|\s+)?(\d{2}:\d{2})/);
  if (m) {
    return `${m[1]} ${m[2]}`;
  }
  return raw;
}

export function formatTimestampShort(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Unified cookie display name rule (#4):
 * - If user set a custom special name => display "special name" directly (NO 🍪 emoji)
 * - Otherwise => display "🍪" + 7-char short cookieName (fallback to "🍪" + label if not yet synced)
 */
export function formatCookieDisplay(cookie: {
  customLabel?: string;
  cookieName?: string;
  label?: string;
}): string {
  const custom = (cookie.customLabel || '').trim();
  if (custom) return custom;
  const shortName = (cookie.cookieName || '').trim();
  if (shortName) return `🍪${shortName}`;
  return `🍪${(cookie.label || '未命名').trim()}`;
}

/**
 * Calibrated soft warning threshold for Xdao title length (#6):
 * Live test confirmed: 14 chars (40 UTF-8 bytes) succeeded, 16 chars (46 UTF-8 bytes) rejected as "标题太长".
 * Soft warning only (never hard-truncates).
 */
export const TITLE_SOFT_MAX_CHARS = 15;
export const TITLE_SOFT_MAX_BYTES = 45;

export function getTitleLengthInfo(title: string): { chars: number; utf8Bytes: number; warn: boolean } {
  const chars = Array.from(title).length;
  const utf8Bytes = new TextEncoder().encode(title).length;
  return {
    chars,
    utf8Bytes,
    warn: chars > TITLE_SOFT_MAX_CHARS || utf8Bytes > TITLE_SOFT_MAX_BYTES,
  };
}

export function isTipsPost(id: number, userHash?: string): boolean {
  return id === 9999999 || (userHash === 'Tips' && id === 9999999);
}

export function stripHtmlToText(html?: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html');
  return (doc.body.textContent || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function stripTagsInline(html?: string): string {
  if (!html) return '';
  return stripHtmlToText(html).replace(/\s+/g, ' ').trim();
}

export function hasCustomTitle(title?: string): boolean {
  if (!title) return false;
  const t = title.trim();
  return t.length > 0 && t !== '无标题';
}

export function hasCustomName(name?: string): boolean {
  if (!name) return false;
  const n = name.trim();
  return n.length > 0 && n !== '无名氏';
}

export function getImageUrls(cdnBase: string, img?: string, ext?: string): { thumb: string; full: string } | null {
  if (!img || !ext) return null;
  const base = cdnBase.endsWith('/') ? cdnBase : `${cdnBase}/`;
  const cleanImg = img.replace(/^\/+/, '');
  return {
    thumb: `${base}thumb/${cleanImg}${ext}`,
    full: `${base}image/${cleanImg}${ext}`,
  };
}

export function parseDirectThreadId(input: string): number | null {
  const s = input.trim();
  if (!s) return null;
  const direct = s.match(/^(?:>>)?(?:No\.?)?(\d{4,12})$/i);
  if (direct) return Number(direct[1]);
  const urlMatch = s.match(/nmb(?:xd1?|xd)?\.(?:com|best)\/t\/(\d{4,12})/i);
  if (urlMatch) return Number(urlMatch[1]);
  return null;
}

export function extractInternalThreadId(href: string): number | null {
  const m = href.match(/^(?:https?:\/\/(?:www\.)?nmb(?:xd1?|xd)?\.(?:com|best))?\/t\/(\d{4,12})/i);
  return m ? Number(m[1]) : null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileToImageDraft(
  file: File,
): Promise<{ name: string; mimeType: string; base64: string; previewUrl: string; size: number }> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('仅支持上传图片文件'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('图片不能超过 10 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve({
        name: file.name || `paste-${Date.now()}.${file.type.split('/')[1] || 'png'}`,
        mimeType: file.type,
        base64,
        previewUrl: dataUrl,
        size: file.size,
      });
    };
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

export function getForumDisplayName(name: string, showName?: string): string {
  const raw = showName?.trim() || name;
  return stripTagsInline(raw) || name;
}
