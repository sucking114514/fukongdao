import React, { useState } from 'react';
import { ChevronRight, Dices, EyeOff, MessageSquareQuote } from 'lucide-react';

interface SyntaxMenuProps {
  onInsertGreenText: () => void;
  onInsertSpoiler: () => void;
  onInsertRoll: (min: number, max: number) => void;
  onInsertSingleRoll?: (n: number) => void;
}

const ROLL_PRESETS: { label: string; min: number; max: number }[] = [
  { label: '[0,1]', min: 0, max: 1 },
  { label: '[0,9]', min: 0, max: 9 },
  { label: '[1,6]', min: 1, max: 6 },
  { label: '[1,10]', min: 1, max: 10 },
  { label: '[1,20]', min: 1, max: 20 },
  { label: '[1,100]', min: 1, max: 100 },
];

const SINGLE_ROLL_PRESETS: number[] = [2, 6, 10, 20, 100, 1000];

/**
 * Quick syntax popover opened from the "+" button (#13):
 * - Green text (leading ">")
 * - Spoiler black bar ([h]...[/h])
 * - Official Xdao roll syntax (verified live: half-width comma [min,max])
 */
export const SyntaxMenu: React.FC<SyntaxMenuProps> = ({
  onInsertGreenText,
  onInsertSpoiler,
  onInsertRoll,
  onInsertSingleRoll,
}) => {
  const [rollExpanded, setRollExpanded] = useState(false);
  const [rollMode, setRollMode] = useState<'range' | 'single'>('range');
  const [minVal, setMinVal] = useState('1');
  const [maxVal, setMaxVal] = useState('100');
  const [singleVal, setSingleVal] = useState('100');

  const handleCustomRoll = (e: React.FormEvent) => {
    e.preventDefault();
    const a = Number.parseInt(minVal, 10);
    const b = Number.parseInt(maxVal, 10);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    onInsertRoll(lo, hi);
  };

  const handleCustomSingleRoll = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number.parseInt(singleVal, 10);
    if (!Number.isFinite(n) || n < 1) return;
    if (onInsertSingleRoll) {
      onInsertSingleRoll(n);
    } else {
      onInsertRoll(0, n);
    }
  };

  return (
    <div
      className="animate-pop-in w-[264px] rounded-xl border p-1.5 space-y-0.5"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-lg)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-2 py-1 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
        快捷插入语法
      </div>

      {/* Green text */}
      <button
        type="button"
        onClick={onInsertGreenText}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
        style={{ color: 'var(--text-primary)' }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <span className="flex items-center gap-2 min-w-0">
          <MessageSquareQuote className="w-4 h-4 shrink-0" style={{ color: 'var(--quote)' }} />
          <span>
            <span className="block text-[12.5px] font-medium">绿色字</span>
            <span className="block text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              行首加 &gt;（支持选中多行）
            </span>
          </span>
        </span>
        <span
          className="font-mono-num text-[11px] px-1.5 py-0.5 rounded shrink-0"
          style={{ backgroundColor: 'var(--quote-bg)', color: 'var(--quote)' }}
        >
          &gt;引用
        </span>
      </button>

      {/* Spoiler [h]...[/h] */}
      <button
        type="button"
        onClick={onInsertSpoiler}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
        style={{ color: 'var(--text-primary)' }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <span className="flex items-center gap-2 min-w-0">
          <EyeOff className="w-4 h-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
          <span>
            <span className="block text-[12.5px] font-medium">黑幕（剧透遮挡）</span>
            <span className="block text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              悬停或点击后显字
            </span>
          </span>
        </span>
        <span
          className="font-mono-num text-[10.5px] px-1.5 py-0.5 rounded shrink-0"
          style={{ backgroundColor: 'var(--spoiler-bg)', color: 'var(--spoiler-text)' }}
        >
          [h]
        </span>
      </button>

      {/* Roll point [min,max] */}
      <div className="pt-0.5">
        <button
          type="button"
          onClick={() => setRollExpanded((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
          style={{
            backgroundColor: rollExpanded ? 'var(--bg-subtle)' : 'transparent',
            color: 'var(--text-primary)',
          }}
          onMouseEnter={(e) => {
            if (!rollExpanded) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
          }}
          onMouseLeave={(e) => {
            if (!rollExpanded) e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Dices className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>
              <span className="block text-[12.5px] font-medium">Roll 点（骰子）</span>
              <span className="block text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                官方语法 [n] / [min,max]
              </span>
            </span>
          </span>
          <ChevronRight
            className={`w-3.5 h-3.5 shrink-0 transition-transform ${rollExpanded ? 'rotate-90' : ''}`}
            style={{ color: 'var(--text-muted)' }}
          />
        </button>

        {rollExpanded && (
          <div className="px-2 pt-2 pb-1 space-y-2">
            {/* Mode switch: [min,max] vs [n] (#23) */}
            <div
              className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setRollMode('range')}
                className="h-6 rounded-md text-[11px] font-medium font-mono-num transition-colors cursor-pointer"
                style={{
                  backgroundColor: rollMode === 'range' ? 'var(--bg-surface)' : 'transparent',
                  color: rollMode === 'range' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: rollMode === 'range' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                区间 [min,max]
              </button>
              <button
                type="button"
                data-testid="roll-mode-single"
                onClick={() => setRollMode('single')}
                className="h-6 rounded-md text-[11px] font-medium font-mono-num transition-colors cursor-pointer"
                style={{
                  backgroundColor: rollMode === 'single' ? 'var(--bg-surface)' : 'transparent',
                  color: rollMode === 'single' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: rollMode === 'single' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                单数 [n]
              </button>
            </div>

            {rollMode === 'range' ? (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {ROLL_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onInsertRoll(p.min, p.max)}
                      className="py-1 px-1.5 rounded-md font-mono-num text-[11.5px] transition-colors cursor-pointer border"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-primary)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent)';
                        e.currentTarget.style.color = 'var(--accent-text)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'var(--border)';
                        e.currentTarget.style.color = 'var(--text-primary)';
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCustomRoll} className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={minVal}
                    onChange={(e) => setMinVal(e.target.value)}
                    aria-label="最小值"
                    className="w-0 flex-1 h-7 px-2 rounded-md border font-mono-num text-[11.5px] outline-none text-center"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    ,
                  </span>
                  <input
                    type="number"
                    value={maxVal}
                    onChange={(e) => setMaxVal(e.target.value)}
                    aria-label="最大值"
                    className="w-0 flex-1 h-7 px-2 rounded-md border font-mono-num text-[11.5px] outline-none text-center"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    className="h-7 px-2.5 rounded-md text-[11.5px] font-medium shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    插入
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {SINGLE_ROLL_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => (onInsertSingleRoll ? onInsertSingleRoll(n) : onInsertRoll(0, n))}
                      className="py-1 px-1.5 rounded-md font-mono-num text-[11.5px] transition-colors cursor-pointer border"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-primary)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent)';
                        e.currentTarget.style.color = 'var(--accent-text)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'var(--border)';
                        e.currentTarget.style.color = 'var(--text-primary)';
                      }}
                    >
                      [{n}]
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCustomSingleRoll} className="flex items-center gap-1.5">
                  <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    [
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={singleVal}
                    onChange={(e) => setSingleVal(e.target.value)}
                    aria-label="骰子上限 n"
                    className="w-0 flex-1 h-7 px-2 rounded-md border font-mono-num text-[11.5px] outline-none text-center"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    ]
                  </span>
                  <button
                    type="submit"
                    className="h-7 px-2.5 rounded-md text-[11.5px] font-medium shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    插入
                  </button>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
