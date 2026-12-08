import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Cookie, Settings2 } from 'lucide-react';
import type { PublicCookie } from '../types/nmb';
import { formatCookieDisplay } from '../utils/format';

interface CookiePickerProps {
  cookies: PublicCookie[];
  activeCookieId: string | null;
  onSelect: (id: string) => void;
  onOpenManage: () => void;
  size?: 'sm' | 'md';
  emptyLabel?: string;
}

/**
 * Shared custom themed capsule cookie selector (#4).
 * Display rule:
 * - No custom special name => "🍪" + 7-char short cookie name (no redundant SVG icon)
 * - Has custom special name => pure special name (NO 🍪 emoji)
 */
export const CookiePicker: React.FC<CookiePickerProps> = ({
  cookies,
  activeCookieId,
  onSelect,
  onOpenManage,
  size = 'sm',
  emptyLabel = '选择饼干',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const activeCookie = cookies.find((c) => c.id === activeCookieId) ?? null;
  const heightClass = size === 'md' ? 'h-8 px-3' : 'h-7 px-2.5';

  const radiusClass = size === 'md' ? 'rounded-lg' : 'rounded-full';

  if (cookies.length === 0) {
    return (
      <button
        type="button"
        onClick={onOpenManage}
        className={`${heightClass} ${radiusClass} border flex items-center gap-1.5 text-[12px] font-medium cursor-pointer transition-opacity hover:opacity-90`}
        style={{
          borderColor: 'var(--danger)',
          backgroundColor: 'var(--danger-bg)',
          color: 'var(--danger)',
        }}
        title="点击导入或同步饼干"
      >
        <Cookie className="w-3.5 h-3.5 shrink-0" />
        <span>{emptyLabel}</span>
      </button>
    );
  }

  const displayText = activeCookie ? formatCookieDisplay(activeCookie) : emptyLabel;
  const isMonoShort = Boolean(activeCookie && !activeCookie.customLabel && activeCookie.cookieName);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${heightClass} ${radiusClass} border flex items-center gap-1.5 text-[12px] font-medium transition-colors cursor-pointer max-w-[180px]`}
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: open ? 'var(--accent)' : 'var(--border)',
          color: 'var(--text-primary)',
        }}
        title={
          activeCookie
            ? activeCookie.customLabel && activeCookie.cookieName
              ? `${activeCookie.customLabel}（${activeCookie.cookieName}）`
              : displayText
            : '点击选择发言饼干'
        }
      >
        <span className={`truncate ${isMonoShort ? 'font-mono-num' : ''}`}>{displayText}</span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
      </button>

      {open && (
        <div
          className="animate-pop-in absolute left-0 bottom-full mb-2 w-56 rounded-xl border p-1.5 z-50"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div className="px-2 py-1 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            切换发言饼干
          </div>
          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {cookies.map((c) => {
              const active = c.id === activeCookieId;
              const label = formatCookieDisplay(c);
              const showShortSub = Boolean(c.customLabel && c.cookieName);
              const needsSyncSub = !c.cookieName;
              const mono = !c.customLabel && Boolean(c.cookieName);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelect(c.id);
                    setOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                  }}
                  onMouseEnter={(e) => {
                    if (!active) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!active) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <div className="min-w-0">
                    <div className={`text-[12.5px] font-medium truncate ${mono ? 'font-mono-num' : ''}`}>
                      {label}
                    </div>
                    {showShortSub && (
                      <div className="text-[10.5px] font-mono-num opacity-70 truncate">
                        {c.cookieName}
                      </div>
                    )}
                    {needsSyncSub && (
                      <div className="text-[10px] opacity-60 truncate">未同步短名</div>
                    )}
                  </div>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenManage();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer"
            style={{ color: 'var(--accent-text)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>饼干管理 / 同步短名…</span>
          </button>
        </div>
      )}
    </div>
  );
};
