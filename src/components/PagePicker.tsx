import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface PagePickerProps {
  page: number;
  totalPages: number;
  loading: boolean;
  onJumpPage: (page: number) => void;
}

export const PagePicker: React.FC<PagePickerProps> = ({
  page,
  totalPages,
  loading,
  onJumpPage,
}) => {
  const [open, setOpen] = useState(false);
  const [inputVal, setInputVal] = useState(String(page));
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const activeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const grid = gridRef.current;
    const active = activeBtnRef.current;
    if (open && grid && active) {
      grid.scrollTop = active.offsetTop - (grid.clientHeight - active.offsetHeight) / 2;
    }
  }, [open, page]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const firstGridPage = Math.min(
    Math.floor((page - 1) / 500) * 500 + 1,
    Math.max(1, totalPages - 499),
  );
  const pageNumbers = useMemo(() => {
    const count = Math.min(totalPages, 500);
    return Array.from({ length: count }, (_, idx) => firstGridPage + idx);
  }, [firstGridPage, totalPages]);

  const jumpTo = (target: number) => {
    if (loading) return;
    setOpen(false);
    onJumpPage(target);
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
        ref={triggerRef}
        type="button"
        data-testid="page-picker-trigger"
        aria-expanded={open}
        disabled={loading}
        onClick={() => {
          if (!open) setInputVal(String(page));
          setOpen(!open);
        }}
        title="点击选择页码直接跳转"
        className="h-7 px-2 rounded-lg border font-mono-num text-[11.5px] flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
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

      {open && (
        <div
          data-testid="page-picker-popover"
          className="animate-pop-in absolute left-0 top-full mt-1.5 z-40 w-[236px] rounded-xl border p-2.5 shadow-lg"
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
              data-testid="page-picker-input"
              aria-label="页码"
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
              data-testid="page-picker-go"
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              跳转
            </button>
          </form>

          <div className="mb-2 grid grid-cols-2 gap-1.5">
            {([{ label: '首页', target: 1 }, { label: '末页', target: totalPages }]).map(({ label, target }) => (
              <button
                key={label}
                type="button"
                onClick={() => jumpTo(target)}
                className="h-7 rounded-lg border text-[11.5px] cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              >
                {label}（第 {target} 页）
              </button>
            ))}
          </div>

          <div ref={gridRef} className="relative max-h-[188px] overflow-y-auto grid grid-cols-5 gap-1 pr-0.5">
            {pageNumbers.map((num) => {
              const isCurrent = num === page;
              return (
                <button
                  key={num}
                  ref={isCurrent ? activeBtnRef : undefined}
                  type="button"
                  data-testid={`page-picker-item-${num}`}
                  aria-current={isCurrent ? 'page' : undefined}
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
              共 {totalPages} 页，可直接输入任意页码跳转
            </div>
          )}
        </div>
      )}
    </div>
  );
};
