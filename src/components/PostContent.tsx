import React, { useMemo, useState } from 'react';
import { extractInternalThreadId } from '../utils/format';

interface PostContentProps {
  html: string;
  className?: string;
  compact?: boolean;
  onRefClick?: (refId: number) => void;
  onRefEnter?: (refId: number, rect: DOMRect) => void;
  onRefLeave?: () => void;
  onOpenThread?: (threadId: number) => void;
}

const SpoilerSpan: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      className={`fkd-spoiler ${revealed ? 'revealed' : ''}`}
      title={revealed ? '点击隐藏黑幕' : '悬停或点击显示黑幕'}
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((v) => !v);
      }}
    >
      {children}
    </span>
  );
};

interface TextSegmentCallbacks {
  onRefClick?: (refId: number) => void;
  onRefEnter?: (refId: number, rect: DOMRect) => void;
  onRefLeave?: () => void;
  onOpenThread?: (threadId: number) => void;
}

function renderInlineText(
  text: string,
  keyPrefix: string,
  cb: TextSegmentCallbacks,
): React.ReactNode[] {
  // Handle [h]...[/h], >>No.123456, >>123456, and bare http(s) URLs
  const tokenRe = /(\[h\][\s\S]*?\[\/h\]|>>No\.\d+|>>\d{5,12}|https?:\/\/[^\s<>"'）)]+)/gi;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (/^\[h\]/i.test(token)) {
      const inner = token.slice(3, -4);
      parts.push(
        <SpoilerSpan key={key}>
          {renderInlineText(inner, `${key}-sp`, cb)}
        </SpoilerSpan>,
      );
    } else if (/^>>/.test(token)) {
      const numMatch = token.match(/\d+/);
      const refId = numMatch ? Number(numMatch[0]) : 0;
      if (refId > 0) {
        parts.push(
          <button
            key={key}
            type="button"
            className="inline-flex items-center px-1.5 py-0.2 my-0.5 rounded-md font-mono-num text-[0.88em] font-medium transition-colors cursor-pointer align-baseline"
            style={{
              color: 'var(--quote)',
              backgroundColor: 'var(--quote-bg)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--quote-hover)';
              cb.onRefEnter?.(refId, e.currentTarget.getBoundingClientRect());
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--quote-bg)';
              cb.onRefLeave?.();
            }}
            onClick={(e) => {
              e.stopPropagation();
              cb.onRefClick?.(refId);
            }}
          >
            {token}
          </button>,
        );
      } else {
        parts.push(token);
      }
    } else if (/^https?:\/\//i.test(token)) {
      const internalTid = extractInternalThreadId(token);
      parts.push(
        <a
          key={key}
          href={token}
          className="underline decoration-1 underline-offset-2 break-all hover:opacity-80"
          style={{ color: 'var(--accent-text)' }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (internalTid && cb.onOpenThread) {
              cb.onOpenThread(internalTid);
            } else {
              window.fukongdao?.app.openExternal(token);
            }
          }}
        >
          {token}
        </a>,
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function normalizeColor(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const c = raw.trim().toLowerCase();
  if (c === '#789922' || c === 'green' || c === '#008000') {
    return 'var(--quote)';
  }
  if (c === 'red' || c === '#ff0000' || c === '#cc0000') {
    return 'var(--admin)';
  }
  if (/^#[0-9a-f]{3,6}$/i.test(c) || /^[a-z]+$/i.test(c)) {
    return c;
  }
  return undefined;
}

function domNodeToReact(
  node: ChildNode,
  key: string,
  cb: TextSegmentCallbacks,
): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    const val = (node.textContent || '').replace(/\r\n/g, '\n');
    if (!val) return null;
    // Strip pure formatting newlines directly adjacent to <br>
    return renderInlineText(val, key, cb);
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // Strictly drop unsafe tags
  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
    return null;
  }

  if (tag === 'br') {
    return <br key={key} />;
  }

  const children = Array.from(el.childNodes).map((child, i) =>
    domNodeToReact(child, `${key}-${i}`, cb),
  );

  if (tag === 'b' || tag === 'strong') {
    return (
      <strong key={key} className="font-semibold">
        {children}
      </strong>
    );
  }

  if (tag === 'i' || tag === 'em') {
    return (
      <em key={key} className="italic">
        {children}
      </em>
    );
  }

  if (tag === 'del' || tag === 's') {
    return (
      <del key={key} className="opacity-70">
        {children}
      </del>
    );
  }

  if (tag === 'u') {
    return (
      <span key={key} className="underline underline-offset-2">
        {children}
      </span>
    );
  }

  if (tag === 'small') {
    return (
      <small key={key} className="text-[0.88em] opacity-80">
        {children}
      </small>
    );
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    const safeHref = /^https?:\/\//i.test(href)
      ? href
      : href.startsWith('/')
        ? `https://www.nmbxd1.com${href}`
        : '';
    if (!safeHref) return <span key={key}>{children}</span>;
    const internalTid = extractInternalThreadId(safeHref);
    return (
      <a
        key={key}
        href={safeHref}
        className="underline decoration-1 underline-offset-2 break-all hover:opacity-80"
        style={{ color: 'var(--accent-text)' }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (internalTid && cb.onOpenThread) {
            cb.onOpenThread(internalTid);
          } else {
            window.fukongdao?.app.openExternal(safeHref);
          }
        }}
      >
        {children}
      </a>
    );
  }

  if (tag === 'font') {
    const color = normalizeColor(el.getAttribute('color'));
    const textOnly = (el.textContent || '').trim();
    // Classic quote chip inside <font color="#789922">>>No.123456</font>
    if (/^>>No\.\d+$/i.test(textOnly) || /^>>\d{5,12}$/.test(textOnly)) {
      return <React.Fragment key={key}>{renderInlineText(textOnly, key, cb)}</React.Fragment>;
    }
    return (
      <span key={key} style={color ? { color } : undefined}>
        {children}
      </span>
    );
  }

  if (tag === 'span') {
    const cls = el.getAttribute('class') || '';
    if (cls.includes('h-spoiler') || el.style.backgroundColor === 'black') {
      return <SpoilerSpan key={key}>{children}</SpoilerSpan>;
    }
    const styleColor = normalizeColor(el.style.color);
    const isBold = el.style.fontWeight === 'bold' || Number(el.style.fontWeight) >= 600;
    return (
      <span
        key={key}
        style={{
          ...(styleColor ? { color: styleColor } : {}),
          ...(isBold ? { fontWeight: 600 } : {}),
        }}
      >
        {children}
      </span>
    );
  }

  if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
    return (
      <div
        key={key}
        className={tag === 'blockquote' ? 'pl-3 border-l-2 my-1 opacity-90' : ''}
        style={tag === 'blockquote' ? { borderColor: 'var(--border-strong)' } : undefined}
      >
        {children}
      </div>
    );
  }

  return <React.Fragment key={key}>{children}</React.Fragment>;
}

export const PostContent: React.FC<PostContentProps> = ({
  html,
  className = '',
  compact = false,
  onRefClick,
  onRefEnter,
  onRefLeave,
  onOpenThread,
}) => {
  const rendered = useMemo(() => {
    // Normalize formatting newlines adjacent to tags & <br> so whitespace-pre-wrap never produces double gaps
    const normalized = (html || '')
      .replace(/\r\n/g, '\n')
      .replace(/<br\s*\/?>\s*\n+/gi, '<br>')
      .replace(/\n+\s*<br\s*\/?>/gi, '<br>')
      .replace(/(<(?:span|font|div|p|blockquote|a|b|strong)[^>]*>)\n+/gi, '$1')
      .replace(/\n+(<\/(?:span|font|div|p|blockquote|a|b|strong)>)/gi, '$1')
      .replace(/(?:<br\s*\/?>){3,}/gi, '<br><br>')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const doc = new DOMParser().parseFromString(normalized, 'text/html');
    const cb: TextSegmentCallbacks = { onRefClick, onRefEnter, onRefLeave, onOpenThread };
    return Array.from(doc.body.childNodes).map((n, i) => domNodeToReact(n, `n-${i}`, cb));
  }, [html, onRefClick, onRefEnter, onRefLeave, onOpenThread]);

  return (
    <div
      className={`break-words whitespace-pre-wrap select-text ${compact ? 'line-clamp-8' : ''} ${className}`}
      style={{ color: 'var(--text-primary)' }}
    >
      {rendered}
    </div>
  );
};
