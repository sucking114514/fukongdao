import React, { useMemo, useState } from 'react';
import { RefreshCw, Search, Smile } from 'lucide-react';

interface KaomojiPickerProps {
  list: string[];
  recent: string[];
  onPick: (emot: string) => void;
  onSyncLive?: () => Promise<void>;
  widthClass?: string;
}

/**
 * Simple monochrome mechanical watch dial icon for "最近使用" (#5).
 */
const DialClockIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="8" cy="8" r="6.2" />
    {/* Minimal 12 / 3 / 6 / 9 dial ticks */}
    <path d="M8 2.9V3.6M13.1 8H12.4M8 13.1V12.4M2.9 8H3.6" strokeWidth="1.15" />
    {/* Mechanical hands */}
    <path d="M8 8V4.9" />
    <path d="M8 8L10.4 9.5" />
    <circle cx="8" cy="8" r="0.7" fill="currentColor" stroke="none" />
  </svg>
);

export const KaomojiPicker: React.FC<KaomojiPickerProps> = ({
  list,
  recent,
  onPick,
  onSyncLive,
  widthClass = 'w-[376px] max-w-[calc(100vw-48px)]',
}) => {
  const [tab, setTab] = useState<'all' | 'recent'>('all');
  const [query, setQuery] = useState('');
  const [syncing, setSyncing] = useState(false);

  const trimmedQuery = query.trim().toLowerCase();
  const recentTop20 = useMemo(() => recent.slice(0, 20), [recent]);

  const itemsToRender = useMemo(() => {
    if (trimmedQuery) {
      return list.filter((item) => item.toLowerCase().includes(trimmedQuery));
    }
    return tab === 'recent' ? recentTop20 : list;
  }, [list, recentTop20, tab, trimmedQuery]);

  const handleSync = async () => {
    if (!onSyncLive || syncing) return;
    setSyncing(true);
    try {
      await onSyncLive();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      className={`animate-pop-in ${widthClass} rounded-xl border p-2.5 flex flex-col gap-2`}
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-lg)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top tab bar: Recent (monochrome mechanical watch dial) vs All */}
      <div className="flex items-center justify-between gap-2">
        <div
          className="inline-flex items-center p-0.5 rounded-lg border"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setTab('recent');
            }}
            title="最近使用（最多保留 20 个）"
            className="h-6 px-2.5 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor: tab === 'recent' && !trimmedQuery ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'recent' && !trimmedQuery ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: tab === 'recent' && !trimmedQuery ? 'var(--shadow-sm)' : 'none',
            }}
          >
            <DialClockIcon className="w-3.5 h-3.5 shrink-0" />
            <span>最近</span>
            {recentTop20.length > 0 && (
              <span className="font-mono-num text-[10.5px] opacity-70">{recentTop20.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setQuery('');
              setTab('all');
            }}
            className="h-6 px-2.5 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor: tab === 'all' || trimmedQuery ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'all' || trimmedQuery ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: tab === 'all' || trimmedQuery ? 'var(--shadow-sm)' : 'none',
            }}
          >
            <Smile className="w-3.5 h-3.5 shrink-0" />
            <span>全部</span>
            <span className="font-mono-num text-[10.5px] opacity-70">{list.length}</span>
          </button>
        </div>

        {onSyncLive && (
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            title="从 nmbxd1.com 在线同步颜文字"
            className="w-7 h-7 rounded-lg flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--text-secondary)',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Filter bar */}
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px]"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border)',
        }}
      >
        <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索颜文字…"
          className="w-full bg-transparent outline-none text-[12px]"
          style={{ color: 'var(--text-primary)' }}
        />
      </div>

      {/* Grid body */}
      <div className="max-h-[244px] min-h-[120px] overflow-y-auto pr-0.5">
        {itemsToRender.length === 0 ? (
          <div
            className="h-[132px] flex flex-col items-center justify-center gap-1.5 text-center px-4"
            style={{ color: 'var(--text-muted)' }}
          >
            {trimmedQuery ? (
              <span className="text-[12px]">没有匹配的颜文字</span>
            ) : (
              <>
                <DialClockIcon className="w-5 h-5 opacity-55" />
                <span className="text-[12.5px]">还没有最近使用的颜文字</span>
                <span className="text-[11px] opacity-80">使用后会自动按时间收纳最近 20 个</span>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {itemsToRender.map((em, idx) => (
              <button
                key={`${tab}-${em}-${idx}`}
                type="button"
                onClick={() => onPick(em)}
                className="px-2 py-1.5 rounded-lg text-[12px] whitespace-nowrap overflow-hidden text-ellipsis text-center transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-primary)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-active)';
                  e.currentTarget.style.color = 'var(--accent-text)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-subtle)';
                  e.currentTarget.style.color = 'var(--text-primary)';
                }}
                title={em}
              >
                {em}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
