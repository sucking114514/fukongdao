import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface PagePickerProps {
  page: number;
  totalPages: number;
  loading: boolean;
  placement?: 'down' | 'up';
  testIdPrefix?: string;
  onJumpPage: (page: number) => void;
}

export const PagePicker: React.FC<PagePickerProps> = ({
  page,
  totalPages,
  loading,
  placement = 'down',
  testIdPrefix = 'page-picker',
  onJumpPage,
}) => {
  const [open, setOpen] = useState(false);
  const [inputVal, setInputVal] = useState(String(page));
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setInputVal(String(page));
  }, [page]);

  useEffect(() => {
    if (!open) return;
    setInputVal(String(page));
    const timer = window.setTimeout(() => {
      activeBtnRef.current?.scrollIntoView({ block: 'nearest' });
    }, 20);
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, page]);

  const pageNumbers = useMemo(() => {
    const count = Math.min(totalPages, 500);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [totalPages]);

  const jumpTo = (target: number) => {
    const clamped = Math.max(1, Math.min(totalPages, Math.floor(target)));
    setOpen(false);
    if (clamped !== page) {
      onJumpPage(clamped);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(inputVal);
    if (Number.isInteger(num) && num >= 1 && num <= totalPages) {
      jumpTo(num);
    } else {
      setInputVal(String(page));
      inputRef.current?.focus();
    }
  };

  return (
    <div ref={rootRef} className="relative flex items-center gap-1">
      <button
        type="button"
        disabled={page <= 1 || loading}
        onClick={() => jumpTo(page - 1)}
        title="上一页"
        className="w-6 h-6 rounded-md border flex items-center justify-center disabled:opacity-35 cursor-pointer transition-colors"
        style={{
          borderColor: 'var(--border)',
          color: 'var(--text-secondary)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        data-testid={`${testIdPrefix}-trigger`}
        disabled={loading}
        onClick={() => setOpen((v) => !v)}
        title="点击选择页码直接跳转"
        className="h-6 px-2 rounded-md border font-mono-num text-[11.5px] flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
        style={{
          borderColor: open ? 'var(--accent)' : 'var(--border)',
          backgroundColor: open ? 'var(--accent-soft)' : 'var(--bg-surface)',
          color: open ? 'var(--accent-text)' : 'var(--text-primary)',
        }}
      >
        <span>
          {page} / {totalPages}
        </span>
        <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      <button
        type="button"
        disabled={page >= totalPages || loading}
        onClick={() => jumpTo(page + 1)}
        title="下一页"
        className="w-6 h-6 rounded-md border flex items-center justify-center disabled:opacity-35 cursor-pointer transition-colors"
        style={{
          borderColor: 'var(--border)',
          color: 'var(--text-secondary)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {page < totalPages && (
        <button
          type="button"
          disabled={loading}
          onClick={() => jumpTo(totalPages)}
          className="h-6 px-1.5 rounded-md border text-[11px] cursor-pointer ml-0.5 transition-colors disabled:opacity-50"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-secondary)',
          }}
        >
          末页
        </button>
      )}

      {open && (
        <div
          data-testid={`${testIdPrefix}-popover`}
          className={`animate-pop-in absolute right-0 z-40 w-[236px] rounded-xl border p-2.5 shadow-lg ${
            placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Direct input + submit */}
          <form onSubmit={handleSubmit} className="flex items-center gap-1.5 mb-2">
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              data-testid={`${testIdPrefix}-input`}
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value.replace(/\D/g, ''))}
              placeholder={`1-${totalPages}`}
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border font-mono-num text-[12px] outline-none"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              data-testid={`${testIdPrefix}-go`}
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              跳转
            </button>
          </form>

          {/* Clickable page grid */}
          <div className="max-h-[188px] overflow-y-auto grid grid-cols-5 gap-1 pr-0.5">
            {pageNumbers.map((num) => {
              const isCurrent = num === page;
              return (
                <button
                  key={num}
                  ref={isCurrent ? activeBtnRef : undefined}
                  type="button"
                  data-testid={`${testIdPrefix}-item-${num}`}
                  onClick={() => jumpTo(num)}
                  className="h-7 rounded-md font-mono-num text-[11.5px] font-medium flex items-center justify-center transition-colors cursor-pointer border"
                  style={{
                    backgroundColor: isCurrent ? 'var(--accent)' : 'var(--bg-canvas)',
                    borderColor: isCurrent ? 'var(--accent)' : 'transparent',
                    color: isCurrent ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                  onMouseEnter={(e) => {
                    if (!isCurrent) {
                      e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                      e.currentTarget.style.color = 'var(--text-primary)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isCurrent) {
                      e.currentTarget.style.backgroundColor = 'var(--bg-canvas)';
                      e.currentTarget.style.color = 'var(--text-secondary)';
                    }
                  }}
                >
                  {num}
                </button>
              );
            })}
          </div>

          {totalPages > 500 && (
            <div className="mt-1.5 text-[10.5px] text-center" style={{ color: 'var(--text-muted)' }}>
              共 {totalPages} 页，超过 500 页请直接输入页码跳转
            </div>
          )}
        </div>
      )}
    </div>
  );
};
