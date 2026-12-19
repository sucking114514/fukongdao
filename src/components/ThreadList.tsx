import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BellRing,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Info,
  Loader2,
  MessageSquare,
  PenSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FeedWatchEntry,
  FeedWatcherStatus,
  FeedWatchMode,
  FontSizeMode,
  HistoryItem,
  MyReplyRecord,
  MyThreadRecord,
  NavTarget,
  PostItem,
  PublicCookie,
} from '../types/nmb';
import {
  formatCookieDisplay,
  formatPostTime,
  formatTimestampShort,
  getImageUrls,
  hasCustomTitle,
  parseDirectThreadId,
  stripTagsInline,
} from '../utils/format';
import { PostCard } from './PostCard';
import { PostContent } from './PostContent';

interface ThreadListProps {
  activeNav: NavTarget;
  myPostsTab: 'threads' | 'replies';
  onChangeMyPostsTab: (tab: 'threads' | 'replies') => void;
  threads: PostItem[];
  myThreads: MyThreadRecord[];
  myReplies: MyReplyRecord[];
  history: HistoryItem[];
  cookies: PublicCookie[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  loadMoreError?: string | null;
  page: number;
  hasMore: boolean;
  selectedThreadId: number | null;
  subscribedSet: Set<number>;
  feedWatchMap: Record<string, FeedWatchEntry>;
  feedWatcherStatus: FeedWatcherStatus | null;
  unreadFeedCount: number;
  forumNameMap: Map<number, string>;
  cdnBase: string;
  fontSize: FontSizeMode;
  feedUuid: string;
  blockedCookies: string[];
  blockedKeywords: string[];
  blockedForums: number[];
  onRefresh: () => void;
  onLoadMore: () => void;
  onCheckFeedUpdates: () => void;
  onMarkAllFeedsRead: () => void;
  onChangeFeedWatchMode: (tid: number, mode: FeedWatchMode) => void;
  onSelectThread: (threadId: number, preview?: PostItem, opts?: { page?: number; highlightId?: number }) => void;
  onOpenNewThread: () => void;
  onImportMyThread: (tid: number) => Promise<boolean>;
  onRemoveMyThread: (tid: number) => void;
  onRemoveMyReply: (recordId: string) => void;
  onOpenImage: (fullUrl: string, thumbUrl: string, name?: string) => void;
  onRefClick: (refId: number) => void;
  onRefEnter: (refId: number, rect: DOMRect) => void;
  onRefLeave: () => void;
  onClearHistory: () => void;
  onOpenSettings: () => void;
}

export const ThreadList: React.FC<ThreadListProps> = ({
  activeNav,
  myPostsTab,
  onChangeMyPostsTab,
  threads,
  myThreads,
  myReplies,
  history,
  cookies,
  loading,
  loadingMore,
  error,
  loadMoreError = null,
  page,
  hasMore,
  selectedThreadId,
  subscribedSet,
  feedWatchMap,
  feedWatcherStatus,
  unreadFeedCount,
  forumNameMap,
  cdnBase,
  fontSize,
  feedUuid,
  blockedCookies,
  blockedKeywords,
  blockedForums,
  onRefresh,
  onLoadMore,
  onCheckFeedUpdates,
  onMarkAllFeedsRead,
  onChangeFeedWatchMode,
  onSelectThread,
  onOpenNewThread,
  onImportMyThread,
  onRemoveMyThread,
  onRemoveMyReply,
  onOpenImage,
  onRefClick,
  onRefEnter,
  onRefLeave,
  onClearHistory,
  onOpenSettings,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [showNotice, setShowNotice] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [cookieFilter, setCookieFilter] = useState<string>('__all__');
  const [importOpen, setImportOpen] = useState(false);
  const [importTidInput, setImportTidInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [autoLoadPaused, setAutoLoadPaused] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const emptyAutoStreakRef = useRef(0);
  const prevPageSnapshotRef = useRef<{ navKey: string; page: number; visibleCount: number }>({
    navKey: '',
    page: 1,
    visibleCount: 0,
  });

  const directId = useMemo(() => parseDirectThreadId(searchInput), [searchInput]);

  const cookieById = useMemo(() => {
    const map = new Map<string, PublicCookie>();
    for (const c of cookies) map.set(c.id, c);
    return map;
  }, [cookies]);

  const resolveRecordCookieDisplay = (cookieId: string, cookieName: string, cookieLabel: string) => {
    const live = cookieById.get(cookieId);
    if (live) return formatCookieDisplay(live);
    if (cookieLabel && cookieLabel !== cookieName && !/^饼干\s*\d+$/.test(cookieLabel)) {
      return cookieLabel;
    }
    return cookieName ? `🍪${cookieName}` : `🍪${cookieLabel || '饼干'}`;
  };

  const myPostCookieOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of myThreads) {
      const key = t.cookieName || t.cookieId || t.cookieLabel;
      if (key && !map.has(key)) {
        map.set(key, resolveRecordCookieDisplay(t.cookieId, t.cookieName, t.cookieLabel));
      }
    }
    for (const r of myReplies) {
      const key = r.cookieName || r.cookieId || r.cookieLabel;
      if (key && !map.has(key)) {
        map.set(key, resolveRecordCookieDisplay(r.cookieId, r.cookieName, r.cookieLabel));
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [myThreads, myReplies, cookieById]);

  const noticeHtml =
    activeNav.kind === 'forum'
      ? activeNav.msg
      : activeNav.kind === 'timeline'
        ? activeNav.notice
        : undefined;

  const filteredThreads = useMemo(() => {
    const blockedCookieSet = new Set(blockedCookies.map((c) => c.trim().toLowerCase()).filter(Boolean));
    const blockedForumSet = new Set(blockedForums.map((n) => Number(n)));
    const keywords = blockedKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
    const q = searchInput.trim().toLowerCase();

    const base = threads.filter((t) => {
      if (
        activeNav.kind === 'timeline' &&
        blockedForumSet.size > 0 &&
        blockedForumSet.has(Number(t.fid))
      ) {
        return false;
      }
      if (t.user_hash && blockedCookieSet.has(t.user_hash.toLowerCase())) return false;
      const plain = `${t.title || ''} ${stripTagsInline(t.content)}`.toLowerCase();
      if (keywords.some((kw) => plain.includes(kw))) return false;
      if (!q) return true;
      if (String(t.id).includes(q)) return true;
      if ((t.user_hash || '').toLowerCase().includes(q)) return true;
      return plain.includes(q);
    });

    // In "我的订阅", bubble threads with unread updates to the top (#10)
    if (activeNav.kind === 'feed') {
      return [...base].sort((a, b) => {
        const ua = feedWatchMap[String(a.id)]?.hasUnread ? 1 : 0;
        const ub = feedWatchMap[String(b.id)]?.hasUnread ? 1 : 0;
        return ub - ua;
      });
    }
    return base;
  }, [threads, blockedCookies, blockedForums, blockedKeywords, searchInput, activeNav.kind, feedWatchMap]);

  const filteredMyThreads = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return myThreads.filter((t) => {
      const key = t.cookieName || t.cookieId || t.cookieLabel;
      if (cookieFilter !== '__all__' && key !== cookieFilter) return false;
      if (!q) return true;
      return (
        String(t.id).includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.snippet.toLowerCase().includes(q) ||
        t.forumName.toLowerCase().includes(q) ||
        t.cookieName.toLowerCase().includes(q)
      );
    });
  }, [myThreads, cookieFilter, searchInput]);

  const filteredMyReplies = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return myReplies.filter((r) => {
      const key = r.cookieName || r.cookieId || r.cookieLabel;
      if (cookieFilter !== '__all__' && key !== cookieFilter) return false;
      if (!q) return true;
      return (
        String(r.threadId).includes(q) ||
        (r.replyId && String(r.replyId).includes(q)) ||
        r.content.toLowerCase().includes(q) ||
        r.threadTitle.toLowerCase().includes(q) ||
        r.threadSnippet.toLowerCase().includes(q) ||
        r.cookieName.toLowerCase().includes(q)
      );
    });
  }, [myReplies, cookieFilter, searchInput]);

  const filteredHistory = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        String(h.id).includes(q) ||
        h.user_hash.toLowerCase().includes(q) ||
        h.snippet.toLowerCase().includes(q) ||
        h.title.toLowerCase().includes(q),
    );
  }, [history, searchInput]);

  const navKey =
    activeNav.kind === 'forum' || activeNav.kind === 'timeline'
      ? `${activeNav.kind}:${activeNav.id}`
      : activeNav.kind;

  // Guard against infinite auto-fetch loops if heavy block filters hide entire pages (#32)
  useEffect(() => {
    const prev = prevPageSnapshotRef.current;
    if (prev.navKey !== navKey || page <= 1) {
      emptyAutoStreakRef.current = 0;
      setAutoLoadPaused(false);
    } else if (page > prev.page) {
      if (filteredThreads.length > prev.visibleCount) {
        emptyAutoStreakRef.current = 0;
        setAutoLoadPaused(false);
      } else {
        emptyAutoStreakRef.current += 1;
        if (emptyAutoStreakRef.current >= 3) {
          setAutoLoadPaused(true);
        }
      }
    }
    prevPageSnapshotRef.current = { navKey, page, visibleCount: filteredThreads.length };
  }, [navKey, page, filteredThreads.length]);

  // Auto-load next page when scrolling near bottom of forum / timeline / feed (#32)
  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = bottomSentinelRef.current;
    const isRemoteList = activeNav.kind === 'timeline' || activeNav.kind === 'forum' || activeNav.kind === 'feed';
    if (
      !root ||
      !sentinel ||
      !isRemoteList ||
      threads.length === 0 ||
      !hasMore ||
      loading ||
      loadingMore ||
      Boolean(error) ||
      Boolean(loadMoreError) ||
      autoLoadPaused ||
      searchInput.trim().length > 0
    ) {
      return;
    }

    let active = true;
    let requested = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!active || requested) return;
        if (entries.some((entry) => entry.isIntersecting)) {
          requested = true;
          onLoadMore();
        }
      },
      { root, rootMargin: '260px 0px' },
    );

    const timer = window.setTimeout(() => {
      if (active) observer.observe(sentinel);
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [
    activeNav.kind,
    navKey,
    threads.length,
    page,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    autoLoadPaused,
    searchInput,
    onLoadMore,
  ]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && directId) {
      onSelectThread(directId);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tid = parseDirectThreadId(importTidInput);
    if (!tid || importing) return;
    setImporting(true);
    try {
      const ok = await onImportMyThread(tid);
      if (ok) {
        setImportTidInput('');
        setImportOpen(false);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <section
      className="flex-1 min-w-[340px] h-full flex flex-col relative rounded-t-xl border-t border-l border-r overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top sticky header */}
      <div
        className="shrink-0 px-4 py-2.5 border-b flex items-center justify-between gap-2.5"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <h1
            className="text-[15px] font-semibold tracking-tight whitespace-nowrap max-w-[150px] sm:max-w-[200px] truncate"
            style={{ color: 'var(--text-primary)' }}
            title={activeNav.name}
          >
            {activeNav.name}
          </h1>
          {activeNav.kind === 'timeline' && selectedThreadId === null && (
            <span
              className="text-[11px] px-2 py-0.5 rounded-md shrink-0"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              时间线
            </span>
          )}
          {noticeHtml && (
            <button
              type="button"
              onClick={() => setShowNotice((v) => !v)}
              title="查看版规与公告"
              className="inline-flex items-center gap-1 text-[11.5px] px-1.5 py-1 rounded-lg transition-colors cursor-pointer shrink-0"
              style={{
                backgroundColor: showNotice ? 'var(--accent-soft)' : 'transparent',
                color: showNotice ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
              onMouseEnter={(e) => {
                if (!showNotice) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!showNotice) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Info className="w-3.5 h-3.5" />
              {selectedThreadId === null && (
                <>
                  <span className="hidden md:inline">版规</span>
                  {showNotice ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </>
              )}
            </button>
          )}
          {activeNav.kind === 'feed' && selectedThreadId === null && (
            <button
              type="button"
              onClick={onOpenSettings}
              title="在设置中查看或修改订阅 UUID（可与霞岛同步）"
              className="text-[11px] font-mono-num px-2 py-0.5 rounded-md truncate max-w-[150px] cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              ID: {feedUuid}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
          {/* Filter / Direct jump search bar */}
          <div
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border flex-1 min-w-[110px] transition-colors"
            style={{
              maxWidth: selectedThreadId !== null ? '185px' : '240px',
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border)',
            }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="筛选或输入串号..."
              className="w-full bg-transparent outline-none text-[12.5px]"
              style={{ color: 'var(--text-primary)' }}
            />
            {directId && (
              <button
                type="button"
                onClick={() => onSelectThread(directId)}
                title={`直接打开 No.${directId}`}
                className="px-1.5 py-0.5 rounded text-[11px] flex items-center gap-0.5 shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
            {searchInput && !directId && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="p-0.5 rounded hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {activeNav.kind === 'history' ? (
            <button
              type="button"
              onClick={onClearHistory}
              disabled={history.length === 0}
              className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-[12.5px] transition-colors cursor-pointer disabled:opacity-40 shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清空</span>
            </button>
          ) : activeNav.kind === 'myposts' ? null : (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="刷新列表 (F5)"
              className="w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface)')}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNewThread}
            className="h-8 px-3 rounded-lg flex items-center gap-1.5 text-[12.5px] font-medium transition-opacity hover:opacity-92 cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>发新串</span>
          </button>
        </div>
      </div>

      {/* Sub-bar for "我的订阅": check updates + mark all read (#10) */}
      {activeNav.kind === 'feed' && (
        <div
          className="shrink-0 px-4 py-2 border-b flex items-center justify-between gap-2 flex-wrap text-[12px]"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0" style={{ color: 'var(--text-muted)' }}>
            {feedWatcherStatus?.checking ? (
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--accent-text)' }}>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>
                  慢速检查更新中
                  {feedWatcherStatus.totalToCheck > 0
                    ? ` (${feedWatcherStatus.checkedCount}/${feedWatcherStatus.totalToCheck})`
                    : '…'}
                </span>
              </span>
            ) : feedWatcherStatus?.lastError ? (
              <span className="truncate" style={{ color: 'var(--danger)' }} title={feedWatcherStatus.lastError}>
                上次检查：{feedWatcherStatus.lastError}
              </span>
            ) : feedWatcherStatus?.lastRunAt ? (
              <span className="font-mono-num">
                上次检查：{formatTimestampShort(feedWatcherStatus.lastRunAt)}
              </span>
            ) : (
              <span>点击卡片底部标签可单独切换「只看PO更新 / 所有人更新」</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadFeedCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllFeedsRead}
                className="h-7 px-2.5 rounded-lg border text-[11.5px] flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>全部已读 ({unreadFeedCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCheckFeedUpdates}
              disabled={Boolean(feedWatcherStatus?.checking)}
              title="低速串行检查前 15 个订阅串的新回复（30 秒冷却防风控）"
              className="h-7 px-2.5 rounded-lg border text-[11.5px] flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <BellRing className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>立即检查更新</span>
            </button>
          </div>
        </div>
      )}

      {/* Sub-bar for "我的发言": two tabs + cookie filter + import old thread (#9) */}
      {activeNav.kind === 'myposts' && (
        <div
          className="shrink-0 px-4 py-2 border-b space-y-2"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div
              className="inline-flex p-0.5 rounded-lg border"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <button
                type="button"
                onClick={() => onChangeMyPostsTab('threads')}
                className="h-7 px-3 rounded-md text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: myPostsTab === 'threads' ? 'var(--bg-surface)' : 'transparent',
                  color: myPostsTab === 'threads' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: myPostsTab === 'threads' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                <span>我发的串</span>
                <span className="font-mono-num text-[11px] opacity-70">{myThreads.length}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeMyPostsTab('replies')}
                className="h-7 px-3 rounded-md text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: myPostsTab === 'replies' ? 'var(--bg-surface)' : 'transparent',
                  color: myPostsTab === 'replies' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: myPostsTab === 'replies' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                <span>我的评论</span>
                <span className="font-mono-num text-[11px] opacity-70">{myReplies.length}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {myPostCookieOptions.length > 0 && (
                <select
                  value={cookieFilter}
                  onChange={(e) => setCookieFilter(e.target.value)}
                  className="h-7 px-2 rounded-lg border text-[11.5px] outline-none cursor-pointer"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="__all__">全部饼干</option>
                  {myPostCookieOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}

              {myPostsTab === 'threads' && (
                <button
                  type="button"
                  onClick={() => setImportOpen((v) => !v)}
                  className="h-7 px-2.5 rounded-lg border text-[11.5px] flex items-center gap-1 cursor-pointer"
                  style={{
                    borderColor: importOpen ? 'var(--accent)' : 'var(--border)',
                    backgroundColor: importOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    color: importOpen ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                  title="手动把之前发过的串号补录到「我发的串」"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>补录串号</span>
                </button>
              )}
            </div>
          </div>

          {importOpen && myPostsTab === 'threads' && (
            <form onSubmit={handleImportSubmit} className="flex items-center gap-2 pt-0.5">
              <input
                type="text"
                autoFocus
                value={importTidInput}
                onChange={(e) => setImportTidInput(e.target.value)}
                placeholder="输入串号（如 69908428 或 >>No.69908428）自动拉取收录…"
                className="flex-1 h-8 px-2.5 rounded-lg border font-mono-num text-[12px] outline-none"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={!parseDirectThreadId(importTidInput) || importing}
                className="h-8 px-3 rounded-lg text-[12px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>收录</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Collapsible board notice */}
      {showNotice && noticeHtml && (
        <div
          className="shrink-0 px-5 py-3 border-b text-[12.5px] leading-relaxed max-h-48 overflow-y-auto"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <PostContent
            html={noticeHtml}
            className="text-[12.5px] leading-relaxed"
            onRefClick={onRefClick}
            onRefEnter={onRefEnter}
            onRefLeave={onRefLeave}
            onOpenThread={(tid) => onSelectThread(tid)}
          />
        </div>
      )}

      {/* Main scrollable list */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          setShowScrollTop(e.currentTarget.scrollTop > 480);
        }}
        className="flex-1 overflow-y-auto px-4 py-4"
      >
        <div className="max-w-[780px] mx-auto space-y-3">
          {/* My Posts view (#9) */}
          {activeNav.kind === 'myposts' ? (
            myPostsTab === 'threads' ? (
              filteredMyThreads.length === 0 ? (
                <div className="py-20 text-center space-y-2" style={{ color: 'var(--text-muted)' }}>
                  <p className="text-[14px]">
                    {searchInput || cookieFilter !== '__all__'
                      ? '没有匹配的发串记录'
                      : '还没有记录到你发的串'}
                  </p>
                  {!searchInput && cookieFilter === '__all__' && (
                    <p className="text-[12px]">
                      今后在浮空岛发布的每个新串都会自动跨饼干收录在这里；以前发过的串也可以点上方「补录串号」加进来。
                    </p>
                  )}
                </div>
              ) : (
                filteredMyThreads.map((item) => {
                  const selected = selectedThreadId === item.id;
                  const cookieDisp = resolveRecordCookieDisplay(item.cookieId, item.cookieName, item.cookieLabel);
                  return (
                    <article
                      key={item.id}
                      onClick={() => onSelectThread(item.id)}
                      className="group rounded-xl border px-4 py-3.5 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--bg-active)' : 'var(--bg-surface)',
                        borderColor: selected ? 'var(--accent)' : 'var(--border)',
                        boxShadow: 'var(--shadow-sm)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5 min-h-6">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className="font-mono-num text-[12.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                            {cookieDisp}
                          </span>
                          <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                            {formatTimestampShort(item.createdAt)}
                          </span>
                        </div>
                        <div className="relative flex items-center h-6 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveMyThread(item.id);
                            }}
                            title="从本地记录中移除（不会删除 X岛上的原串）"
                            className="w-6 h-6 rounded-md flex items-center justify-center mr-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity cursor-pointer"
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                            No.{item.id}
                          </span>
                        </div>
                      </div>

                      {hasCustomTitle(item.title) && (
                        <h3 className="text-[15px] font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                          {item.title}
                        </h3>
                      )}

                      <p className="text-[13.5px] leading-relaxed line-clamp-4 whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
                        {item.snippet || (item.hasImage ? '（附图串）' : '（无文字内容）')}
                      </p>

                      <div
                        className="mt-3 pt-2 border-t flex items-center justify-between gap-2"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <div className="flex items-center gap-1.5">
                          {item.forumName && (
                            <span
                              className="text-[11px] px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                            >
                              {item.forumName}
                            </span>
                          )}
                          {item.hasImage && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                            >
                              <ImageIcon className="w-3 h-3" />
                              含图
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[12px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                          <MessageSquare className="w-3.5 h-3.5 opacity-80" />
                          <span>{typeof item.replyCount === 'number' ? item.replyCount : '—'}</span>
                        </div>
                      </div>
                    </article>
                  );
                })
              )
            ) : filteredMyReplies.length === 0 ? (
              <div className="py-20 text-center space-y-2" style={{ color: 'var(--text-muted)' }}>
                <p className="text-[14px]">
                  {searchInput || cookieFilter !== '__all__'
                    ? '没有匹配的评论记录'
                    : '还没有记录到你的评论'}
                </p>
                {!searchInput && cookieFilter === '__all__' && (
                  <p className="text-[12px]">
                    今后在浮空岛回复任意串后，都会自动汇总到这里，点击即可直达对应楼层。
                  </p>
                )}
              </div>
            ) : (
              filteredMyReplies.map((item) => {
                const selected = selectedThreadId === item.threadId;
                const cookieDisp = resolveRecordCookieDisplay(item.cookieId, item.cookieName, item.cookieLabel);
                return (
                  <article
                    key={item.recordId}
                    onClick={() =>
                      onSelectThread(item.threadId, undefined, {
                        page: item.pageHint || 1,
                        highlightId: item.replyId,
                      })
                    }
                    className="group rounded-xl border px-4 py-3.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected ? 'var(--bg-active)' : 'var(--bg-surface)',
                      borderColor: selected ? 'var(--accent)' : 'var(--border)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5 min-h-6">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-mono-num text-[12.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          {cookieDisp}
                        </span>
                        <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {formatTimestampShort(item.createdAt)}
                        </span>
                        {item.hasImage && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10.5px] px-1.5 py-[1px] rounded-full"
                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                          >
                            <ImageIcon className="w-2.5 h-2.5" />
                            含图
                          </span>
                        )}
                      </div>
                      <div className="flex items-center h-6 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveMyReply(item.recordId);
                          }}
                          title="从本地记录中移除"
                          className="w-6 h-6 rounded-md flex items-center justify-center mr-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity cursor-pointer"
                          style={{ color: 'var(--danger)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {item.replyId ? `No.${item.replyId}` : `回复 → No.${item.threadId}`}
                        </span>
                      </div>
                    </div>

                    {hasCustomTitle(item.title) && (
                      <div className="text-[14px] font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </div>
                    )}

                    <p
                      className="text-[13.5px] leading-relaxed line-clamp-5 whitespace-pre-wrap"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.content || '（附图回复）'}
                    </p>

                    {/* Parent thread context quote box */}
                    <div
                      className="mt-2.5 px-3 py-2 rounded-lg text-[12px] flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span className="truncate">
                        原串 <span className="font-mono-num font-medium">No.{item.threadId}</span>
                        {item.forumName ? ` · ${item.forumName}` : ''}
                        {hasCustomTitle(item.threadTitle)
                          ? `：${item.threadTitle}`
                          : item.threadSnippet
                            ? `：${item.threadSnippet}`
                            : ''}
                      </span>
                      <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                        第 {item.pageHint || 1} 页
                      </span>
                    </div>
                  </article>
                );
              })
            )
          ) : activeNav.kind === 'history' ? (
            /* History view */
            filteredHistory.length === 0 ? (
              <div className="py-20 text-center text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
                {searchInput ? '没有匹配的浏览记录' : '还没有浏览记录，点开任意串就会记在这里'}
              </div>
            ) : (
              filteredHistory.map((item) => {
                const selected = selectedThreadId === item.id;
                const imgUrls = getImageUrls(cdnBase, item.img, item.ext);
                return (
                  <article
                    key={item.id}
                    onClick={() => onSelectThread(item.id)}
                    className="rounded-xl border px-4 py-3.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected ? 'var(--bg-active)' : 'var(--bg-surface)',
                      borderColor: selected ? 'var(--accent)' : 'var(--border)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="font-mono-num text-[12.5px] font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.user_hash}
                        </span>
                        <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {formatPostTime(item.now)}
                        </span>
                        {item.forumName && (
                          <span
                            className="text-[11px] px-2 py-[1px] rounded-full"
                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                          >
                            {item.forumName}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        No.{item.id}
                      </span>
                    </div>
                    {hasCustomTitle(item.title) && (
                      <div className="text-[14.5px] font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </div>
                    )}
                    <p
                      className="text-[13.5px] line-clamp-3 leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {item.snippet || '（无文字内容）'}
                    </p>
                    {imgUrls && (
                      <img
                        src={imgUrls.thumb}
                        alt=""
                        loading="lazy"
                        className="mt-2 max-h-28 rounded-lg border object-contain"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    )}
                  </article>
                );
              })
            )
          ) : (
            /* Timeline / Forum / Feed views */
            <>
              {error && (
                <div
                  className="rounded-xl border px-4 py-3 text-[13px] flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--danger-bg)',
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  <span className="break-words">{error}</span>
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="px-2.5 py-1 rounded-lg text-[12px] font-medium shrink-0 border cursor-pointer"
                    style={{ borderColor: 'var(--danger)' }}
                  >
                    重试
                  </button>
                </div>
              )}

              {loading && threads.length === 0 && (
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="rounded-xl border p-4 space-y-2.5 animate-pulse"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <div className="flex justify-between">
                        <div className="h-3.5 w-36 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                        <div className="h-3.5 w-20 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                      </div>
                      <div className="h-4 w-full rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                      <div className="h-4 w-4/5 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                    </div>
                  ))}
                </div>
              )}

              {!loading && !error && filteredThreads.length === 0 && (
                <div className="py-20 text-center space-y-2" style={{ color: 'var(--text-muted)' }}>
                  <p className="text-[14px]">
                    {searchInput
                      ? '当前已加载的串里没有匹配项'
                      : activeNav.kind === 'feed'
                        ? '还没有订阅任何串'
                        : '这一页暂时没有内容'}
                  </p>
                  {directId && (
                    <button
                      type="button"
                      onClick={() => onSelectThread(directId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <span>直接打开 No.{directId}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {activeNav.kind === 'feed' && !searchInput && (
                    <p className="text-[12px]">
                      打开任意串后点击右上角书签即可订阅，或在「外观与设置」中填入霞岛的订阅 UUID 同步。
                    </p>
                  )}
                </div>
              )}

              {filteredThreads.map((thread) => {
                const forumLabel =
                  activeNav.kind !== 'forum' && thread.fid
                    ? forumNameMap.get(Number(thread.fid)) || `版块 #${thread.fid}`
                    : undefined;
                return (
                  <PostCard
                    key={thread.id}
                    post={thread}
                    variant="list"
                    cdnBase={cdnBase}
                    fontSize={fontSize}
                    isSelected={selectedThreadId === thread.id}
                    isSubscribed={subscribedSet.has(thread.id)}
                    forumLabel={forumLabel}
                    feedWatch={feedWatchMap[String(thread.id)]}
                    showFeedControls={activeNav.kind === 'feed'}
                    onChangeFeedWatchMode={onChangeFeedWatchMode}
                    onSelectThread={(p) => onSelectThread(p.id, p)}
                    onOpenImage={onOpenImage}
                    onRefClick={onRefClick}
                    onRefEnter={onRefEnter}
                    onRefLeave={onRefLeave}
                    onOpenThread={(tid) => onSelectThread(tid)}
                  />
                );
              })}

              {threads.length > 0 && (
                <div
                  ref={bottomSentinelRef}
                  data-testid="list-bottom-sentinel"
                  className="min-h-10 pt-2 pb-8 flex items-center justify-center text-[12px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {loadingMore ? (
                    <span role="status" className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>正在加载第 {page + 1} 页…</span>
                    </span>
                  ) : loadMoreError ? (
                    <button
                      type="button"
                      onClick={onLoadMore}
                      className="underline underline-offset-2 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      第 {page + 1} 页加载失败，点击重试
                    </button>
                  ) : autoLoadPaused && hasMore ? (
                    <button
                      type="button"
                      onClick={() => {
                        emptyAutoStreakRef.current = 0;
                        setAutoLoadPaused(false);
                        onLoadMore();
                      }}
                      className="underline underline-offset-2 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      当前过滤规则隐藏了较多项，点击继续加载第 {page + 1} 页
                    </button>
                  ) : hasMore && searchInput.trim().length > 0 ? (
                    <button
                      type="button"
                      onClick={onLoadMore}
                      className="underline underline-offset-2 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      继续加载第 {page + 1} 页以扩大筛选范围
                    </button>
                  ) : !hasMore ? (
                    <span>
                      {activeNav.kind === 'feed'
                        ? `共 ${threads.length} 个订阅串`
                        : `已经到底啦（共加载 ${page} 页）`}
                    </span>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Floating back-to-top button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          title="回到顶部"
          className="animate-pop-in absolute bottom-5 right-5 w-9 h-9 rounded-full border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-secondary)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}
    </section>
  );
};
