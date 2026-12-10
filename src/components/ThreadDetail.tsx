import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Bookmark,
  Check,
  Loader2,
  RefreshCw,
  Share2,
  TriangleAlert,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type {
  DraftItem,
  DraftReplySignal,
  FontSizeMode,
  ImageUploadDraft,
  PoFilterMode,
  PostItem,
  PublicCookie,
  ReadingPosition,
} from '../types/nmb';
import { isTipsPost, stripTagsInline } from '../utils/format';
import { PagePicker } from './PagePicker';
import { PostCard } from './PostCard';
import { ReplyComposer } from './ReplyComposer';

export const REPLIES_PER_PAGE = 19;
const PAGE_LOAD_COOLDOWN_MS = 240;
const FLOOR_JUMP_GUARD_MS = 500;
const READING_SAVE_DELAY_MS = 400;

export type PageDirection = 'previous' | 'next';

export interface PageLoad {
  direction: PageDirection;
  page: number;
}

export interface DetailPosition {
  floorId?: number;
  atReplies?: boolean;
  restored?: boolean;
}

interface ThreadDetailProps {
  threadId: number;
  width: number;
  onStartResize: (e: React.MouseEvent) => void;
  thread: PostItem | null;
  replies: PostItem[];
  replyPageMap: Record<number, number>;
  page: number;
  minLoadedPage: number;
  maxLoadedPage: number;
  poHasNextPage: boolean;
  poFilterMode: PoFilterMode;
  loading: boolean;
  loadingMore: PageLoad | null;
  pageErrors: Partial<Record<PageDirection, number>>;
  error: string | null;
  position: DetailPosition | null;
  isSubscribed: boolean;
  forumName?: string;
  cdnBase: string;
  fontSize: FontSizeMode;
  hideTips: boolean;
  blockedCookies: string[];
  blockedKeywords: string[];
  cookies: PublicCookie[];
  activeCookieId: string | null;
  kaomojiList: string[];
  recentKaomoji: string[];
  defaultWatermark: boolean;
  quoteSignal: { id: number; seq: number } | null;
  draftSignal: DraftReplySignal | null;
  drafts: DraftItem[];
  onDraftsChange: (drafts: DraftItem[]) => void;
  onNotify: (type: 'info' | 'success' | 'error', text: string) => void;
  onSelectCookie: (id: string) => void;
  onOpenCookieModal: () => void;
  onPickKaomojiRecord: (em: string) => void;
  onSyncKaomoji: () => Promise<void>;
  onCyclePoFilter: () => void;
  onToggleSubscribe: () => void;
  onShareThreadNo: (tid: number) => void;
  onReportPost: (postId: number) => void;
  onRefresh: () => void;
  onJumpPage: (page: number) => void;
  onLoadPage: (direction: PageDirection, beforePrepend?: () => void) => void;
  onReadingPageChange: (page: number) => void;
  onSaveReadingProgress: (position: ReadingPosition) => void;
  onReadingRestored: () => void;
  onQuoteNo: (no: number) => void;
  onSubmitReply: (payload: {
    content: string;
    title: string;
    water: boolean;
    image: ImageUploadDraft | null;
    cookieId: string | null;
  }) => Promise<{ ok: boolean; message: string }>;
  onOpenImage: (fullUrl: string, thumbUrl: string, name?: string) => void;
  onRefClick: (refId: number) => void;
  onRefEnter: (refId: number, rect: DOMRect) => void;
  onRefLeave: () => void;
  onOpenThread: (tid: number) => void;
  onBlockCookie: (hash: string) => void;
  onClose: () => void;
}

export const ThreadDetail: React.FC<ThreadDetailProps> = ({
  threadId,
  width,
  onStartResize,
  thread,
  replies,
  replyPageMap,
  page,
  minLoadedPage,
  maxLoadedPage,
  poHasNextPage,
  poFilterMode,
  loading,
  loadingMore,
  pageErrors,
  error,
  position,
  isSubscribed,
  forumName,
  cdnBase,
  fontSize,
  hideTips,
  blockedCookies,
  blockedKeywords,
  cookies,
  activeCookieId,
  kaomojiList,
  recentKaomoji,
  defaultWatermark,
  quoteSignal,
  draftSignal,
  drafts,
  onDraftsChange,
  onNotify,
  onSelectCookie,
  onOpenCookieModal,
  onPickKaomojiRecord,
  onSyncKaomoji,
  onCyclePoFilter,
  onToggleSubscribe,
  onShareThreadNo,
  onReportPost,
  onRefresh,
  onJumpPage,
  onLoadPage,
  onReadingPageChange,
  onSaveReadingProgress,
  onReadingRestored,
  onQuoteNo,
  onSubmitReply,
  onOpenImage,
  onRefClick,
  onRefEnter,
  onRefLeave,
  onOpenThread,
  onBlockCookie,
  onClose,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const replyListRef = useRef<HTMLDivElement>(null);
  const readingFloorsRef = useRef<NodeListOf<HTMLElement> | null>(null);
  const positionedRef = useRef<DetailPosition | null>(null);
  const protectedUntilRef = useRef(0);
  const prependSnapshotRef = useRef<{ scrollTop: number; scrollHeight: number } | null>(null);
  const lastScrollTopRef = useRef(0);
  const wantsPreviousRef = useRef(false);
  const checkPreviousRef = useRef<(() => void) | null>(null);
  const readingTimerRef = useRef<number | null>(null);
  const pendingReadingRef = useRef<ReadingPosition | null>(null);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [highlightedFloorId, setHighlightedFloorId] = useState<number | null>(null);

  const totalReplies = thread?.ReplyCount ?? replies.length;
  const totalPages = Math.max(maxLoadedPage, Math.ceil(totalReplies / REPLIES_PER_PAGE));
  const isPoOnly = poFilterMode === 'po-only';
  const isExcludePo = poFilterMode === 'exclude-po';
  const hasNextPage = isPoOnly ? poHasNextPage : maxLoadedPage < totalPages;
  const hasPreviousPage = !isPoOnly && minLoadedPage > 1;

  const ownCookieHashSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of cookies) {
      const name = c.cookieName?.trim();
      if (name) set.add(name);
    }
    return set;
  }, [cookies]);

  const isMePost = (p: PostItem) => Boolean(p.user_hash && ownCookieHashSet.has(p.user_hash.trim()));

  const visibleReplies = useMemo(() => {
    const blockedCookieSet = new Set(blockedCookies.map((c) => c.trim().toLowerCase()).filter(Boolean));
    const keywords = blockedKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
    const poHash = thread?.user_hash?.trim();
    return replies.filter((r) => {
      if (hideTips && isTipsPost(r.id, r.user_hash)) return false;
      if (isExcludePo && poHash && r.user_hash === poHash) return false;
      if (r.user_hash && blockedCookieSet.has(r.user_hash.toLowerCase())) return false;
      if (keywords.length > 0) {
        const plain = `${r.title || ''} ${stripTagsInline(r.content)}`.toLowerCase();
        if (keywords.some((kw) => plain.includes(kw))) return false;
      }
      return true;
    });
  }, [replies, hideTips, isExcludePo, thread?.user_hash, blockedCookies, blockedKeywords]);

  useEffect(() => {
    setSharedCopied(false);
  }, [threadId]);

  useLayoutEffect(() => {
    readingFloorsRef.current = replyListRef.current?.querySelectorAll<HTMLElement>(
      'article[data-floor-id]:not([data-floor-id="9999999"])',
    ) ?? null;
  }, [visibleReplies]);

  const flushReading = useCallback(() => {
    if (readingTimerRef.current !== null) {
      window.clearTimeout(readingTimerRef.current);
      readingTimerRef.current = null;
    }
    const pending = pendingReadingRef.current;
    pendingReadingRef.current = null;
    if (pending) onSaveReadingProgress(pending);
  }, [onSaveReadingProgress]);

  useLayoutEffect(() => flushReading, [flushReading]);

  const capturePrepend = useCallback(() => {
    const root = scrollRef.current;
    if (root) prependSnapshotRef.current = { scrollTop: root.scrollTop, scrollHeight: root.scrollHeight };
  }, []);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    const previous = prependSnapshotRef.current;
    if (!root || !previous) return;
    prependSnapshotRef.current = null;
    root.scrollTop = previous.scrollTop + (root.scrollHeight - previous.scrollHeight);
    lastScrollTopRef.current = root.scrollTop;
    wantsPreviousRef.current = false;
  }, [minLoadedPage]);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || position === positionedRef.current) return;
    if (position && loading) return;
    positionedRef.current = position;
    flushReading();
    wantsPreviousRef.current = false;
    protectedUntilRef.current = performance.now() + (position?.floorId ? FLOOR_JUMP_GUARD_MS : PAGE_LOAD_COOLDOWN_MS);

    const floor = position?.floorId ? root.querySelector<HTMLElement>(`[id="floor-${position.floorId}"]`) : null;
    const target = floor ?? (position?.atReplies ? topSentinelRef.current : null);
    if (target) {
      const rect = target.getBoundingClientRect();
      const inset = floor ? Math.max(0, (root.clientHeight - rect.height) / 2) : 0;
      root.scrollTop += rect.top - root.getBoundingClientRect().top - inset;
    } else if (!position?.floorId) {
      root.scrollTop = 0;
    }
    lastScrollTopRef.current = root.scrollTop;
    setHighlightedFloorId(floor ? position?.floorId ?? null : null);
    if (floor && position?.floorId && replyPageMap[position.floorId] !== undefined) {
      onReadingPageChange(replyPageMap[position.floorId]);
    }
    if (position?.restored) onReadingRestored();
  }, [position, loading, replyPageMap, flushReading, onReadingPageChange, onReadingRestored]);

  useEffect(() => {
    if (highlightedFloorId === null) return;
    const timer = window.setTimeout(() => setHighlightedFloorId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlightedFloorId, position]);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    const top = topSentinelRef.current;
    const bottom = bottomSentinelRef.current;
    if (!root || !thread || !position || loading || loadingMore || error) return;

    const observePrevious = hasPreviousPage && !pageErrors.previous;
    const observeNext = hasNextPage && !pageErrors.next;
    if (!observePrevious && !observeNext) return;

    let active = true;
    let requested = false;
    let topNear = false;
    const requestPrevious = () => {
      if (!active || requested || !topNear || !wantsPreviousRef.current) return;
      const rect = top?.getBoundingClientRect();
      const viewport = root.getBoundingClientRect();
      if (!rect || rect.bottom < viewport.top - 220 || rect.top > viewport.bottom + 220) return;
      requested = true;
      wantsPreviousRef.current = false;
      onLoadPage('previous', capturePrepend);
    };
    checkPreviousRef.current = requestPrevious;

    const observer = new IntersectionObserver((entries) => {
      if (!active || requested) return;
      for (const entry of entries) {
        if (entry.target === top) topNear = entry.isIntersecting;
      }
      requestPrevious();
      if (!requested && entries.some((entry) => entry.target === bottom && entry.isIntersecting)) {
        requested = true;
        onLoadPage('next');
      }
    }, { root, rootMargin: '220px 0px' });

    // Re-arm after each request, including when filtering leaves the bottom sentinel in view.
    const timer = window.setTimeout(() => {
      if (observePrevious && top) observer.observe(top);
      if (observeNext && bottom) observer.observe(bottom);
    }, Math.max(PAGE_LOAD_COOLDOWN_MS, protectedUntilRef.current - performance.now()));

    return () => {
      active = false;
      checkPreviousRef.current = null;
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [thread, position, loading, loadingMore, error, hasPreviousPage, hasNextPage,
    pageErrors, onLoadPage, capturePrepend]);

  const handleScroll = () => {
    const root = scrollRef.current;
    if (!root || loading || error || !position || root.scrollTop === lastScrollTopRef.current) return;
    wantsPreviousRef.current = root.scrollTop < lastScrollTopRef.current;
    lastScrollTopRef.current = root.scrollTop;
    if (wantsPreviousRef.current) checkPreviousRef.current?.();
    if (isPoOnly) return;

    if (readingTimerRef.current !== null) window.clearTimeout(readingTimerRef.current);
    readingTimerRef.current = null;
    pendingReadingRef.current = null;
    if (root.scrollTop < 40 && minLoadedPage === 1) {
      onReadingPageChange(1);
      return;
    }

    const floors = readingFloorsRef.current;
    if (!floors?.length) return;
    const viewport = root.getBoundingClientRect();
    const readingLine = viewport.top + root.clientHeight / 3;
    // Floors are in DOM order; find the first one extending past the reading line.
    let low = 0;
    let high = floors.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (floors[mid].getBoundingClientRect().bottom <= readingLine) low = mid + 1;
      else high = mid;
    }
    const findVisible = (floor: HTMLElement | undefined) => {
      const rect = floor?.getBoundingClientRect();
      return rect && rect.bottom > viewport.top && rect.top < viewport.bottom ? floor : undefined;
    };
    const floor = findVisible(floors[low]) ?? findVisible(floors[low - 1]);
    const floorId = Number(floor?.dataset.floorId);
    if (!Number.isSafeInteger(floorId) || floorId <= 0) return;
    const readingPage = replyPageMap[floorId] ?? page;
    if (readingPage !== page) onReadingPageChange(readingPage);
    pendingReadingRef.current = { threadId, page: readingPage, floorId };
    readingTimerRef.current = window.setTimeout(
      flushReading,
      Math.max(READING_SAVE_DELAY_MS, protectedUntilRef.current - performance.now()),
    );
  };

  const handleShare = () => {
    onShareThreadNo(threadId);
    setSharedCopied(true);
    window.setTimeout(() => setSharedCopied(false), 1400);
  };

  return (
    <aside
      className="animate-panel-in shrink-0 h-full flex flex-col border-l border-r border-t rounded-t-xl overflow-hidden relative"
      style={{
        width,
        maxWidth: '72vw',
        minWidth: '380px',
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Left draggable resize handle */}
      <div
        onMouseDown={onStartResize}
        title="拖拽调整右侧分栏宽度"
        className="absolute left-0 top-0 bottom-0 w-1.5 -ml-[3px] cursor-col-resize z-20 group"
      >
        <div
          className="w-[2px] h-full mx-auto opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ backgroundColor: 'var(--accent)' }}
        />
      </div>

      {/* Top header */}
      <div
        className="relative z-30 shrink-0 px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          <span
            className="font-mono-num text-[13.5px] font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            No.{threadId}
          </span>
          {forumName && (
            <span
              className="text-[11px] px-2 py-0.5 rounded-md truncate"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              {forumName}
            </span>
          )}
          {thread && (
            <span
              className="font-mono-num text-[11px] shrink-0"
              style={{ color: 'var(--text-muted)' }}
            >
              {totalReplies} 回复
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {totalPages > 1 && !isPoOnly && (
            <PagePicker page={page} totalPages={totalPages} loading={loading} onJumpPage={onJumpPage} />
          )}
          <button
            type="button"
            data-testid="po-filter-btn"
            data-po-filter={poFilterMode}
            onClick={onCyclePoFilter}
            title={
              isPoOnly
                ? '当前：只看 PO 主回复（点击切换为不看 PO）'
                : isExcludePo
                  ? '当前：不看 PO 主回复（点击恢复显示所有回复）'
                  : '当前：显示所有回复（点击切换为只看 PO）'
            }
            className="h-7 px-2 rounded-lg text-[11.5px] font-medium flex items-center gap-1 transition-colors cursor-pointer border"
            style={{
              backgroundColor: poFilterMode !== 'all' ? 'var(--accent-soft)' : 'transparent',
              borderColor: poFilterMode !== 'all' ? 'var(--accent)' : 'var(--border)',
              color: poFilterMode !== 'all' ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
          >
            {isPoOnly ? (
              <UserCheck className="w-3.5 h-3.5" />
            ) : isExcludePo ? (
              <UserMinus className="w-3.5 h-3.5" />
            ) : (
              <Users className="w-3.5 h-3.5" />
            )}
            <span>{isPoOnly ? '只看PO' : isExcludePo ? '不看PO' : '全部回复'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSubscribe}
            title={isSubscribed ? '取消订阅' : '订阅此串'}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            style={{
              backgroundColor: isSubscribed ? 'var(--accent-soft)' : 'transparent',
              color: isSubscribed ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
            onMouseEnter={(e) => {
              if (!isSubscribed) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
            }}
            onMouseLeave={(e) => {
              if (!isSubscribed) e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSubscribed ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="刷新回复"
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })}
            title="直达底部回复"
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>

          {/* Replaced "Open in browser" with "分享串号" copying >>No.xxxxxxx (#16) */}
          <button
            type="button"
            onClick={handleShare}
            title={`分享串号（复制 >>No.${threadId}）`}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            style={{ color: sharedCopied ? 'var(--success)' : 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            {sharedCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
          </button>

          {/* Report thread button -> posts to 值班室 fid=18 (#21) */}
          <button
            type="button"
            data-testid="detail-report-thread"
            onClick={() => onReportPost(threadId)}
            title={`举报此串 No.${threadId}（发至值班室）`}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--danger-bg)';
              e.currentTarget.style.color = 'var(--danger)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = 'var(--text-secondary)';
            }}
          >
            <TriangleAlert className="w-3.5 h-3.5 pointer-events-none" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="关闭侧边分栏 (Esc)"
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable thread content */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={(e) => {
          if (e.deltaY < 0 && e.currentTarget.scrollTop <= 1) {
            wantsPreviousRef.current = true;
            checkPreviousRef.current?.();
          }
        }}
        className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-2.5"
        style={{ overflowAnchor: 'none', scrollBehavior: 'auto' }}
      >
        {error && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-[12.5px] flex items-center justify-between gap-2"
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
              className="px-2 py-0.5 rounded border text-[11.5px] shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--danger)' }}
            >
              重试
            </button>
          </div>
        )}

        {loading && !thread && (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="rounded-xl border p-4 space-y-2 animate-pulse"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex justify-between">
                  <div className="h-3.5 w-32 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                  <div className="h-3.5 w-20 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                </div>
                <div className="h-4 w-full rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                <div className="h-4 w-2/3 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }} />
              </div>
            ))}
          </div>
        )}

        {/* PO Post — also supports block user (#22) & report (#21) */}
        {thread && (
          <PostCard
            post={thread}
            variant="detail"
            cdnBase={cdnBase}
            fontSize={fontSize}
            isPo
            isMe={isMePost(thread)}
            isHighlighted={highlightedFloorId === thread.id}
            onQuoteNo={onQuoteNo}
            onOpenImage={onOpenImage}
            onRefClick={onRefClick}
            onRefEnter={onRefEnter}
            onRefLeave={onRefLeave}
            onOpenThread={onOpenThread}
            onBlockCookie={onBlockCookie}
            onReportPost={onReportPost}
          />
        )}

        {/* Divider between PO and replies */}
        {thread && (
          <div className="flex items-center gap-2 px-1 py-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>
              {isPoOnly
                ? '仅显示 PO 主回复'
                : isExcludePo
                  ? `不看 PO 回复（当前显示 ${visibleReplies.length} 条）`
                  : `全部回复 (${totalReplies})`}
            </span>
            {totalPages > 1 && !isPoOnly && (
              <span className="font-mono-num">
                · 第 {minLoadedPage === maxLoadedPage ? minLoadedPage : `${minLoadedPage}-${maxLoadedPage}`} / {totalPages} 页
              </span>
            )}
          </div>
        )}

        <div ref={topSentinelRef} className="relative h-px">
          {pageErrors.previous && (
            <button
              type="button"
              disabled={loading || Boolean(loadingMore)}
              onClick={() => onLoadPage('previous', capturePrepend)}
              className="absolute bottom-0 right-0 rounded-md border px-2 text-[11.5px] cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              第 {pageErrors.previous} 页加载失败，重试
            </button>
          )}
        </div>

        {visibleReplies.length > 0 && (
          <div ref={replyListRef} className="space-y-2.5">
            {visibleReplies.map((reply) => (
              <PostCard
                key={reply.id}
                post={reply}
                variant="detail"
                cdnBase={cdnBase}
                fontSize={fontSize}
                isPo={Boolean(thread && reply.user_hash === thread.user_hash)}
                isMe={isMePost(reply)}
                isHighlighted={highlightedFloorId === reply.id}
                onQuoteNo={onQuoteNo}
                onOpenImage={onOpenImage}
                onRefClick={onRefClick}
                onRefEnter={onRefEnter}
                onRefLeave={onRefLeave}
                onOpenThread={onOpenThread}
                onBlockCookie={onBlockCookie}
                onReportPost={onReportPost}
              />
            ))}
          </div>
        )}

        {thread && !loading && visibleReplies.length === 0 && (
          <div className="py-10 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            {isPoOnly
              ? 'PO 主本页暂无其他回复'
              : isExcludePo
                ? '本页暂无其他岛民回复'
                : '暂无回复，在下方发第一条吧'}
          </div>
        )}

        {thread && position && (
          <div ref={bottomSentinelRef} className="min-h-6 flex justify-center items-center pb-1 text-[11.5px]"
            style={{ color: 'var(--text-muted)' }}>
            {loadingMore?.direction === 'next' ? (
              <span role="status" className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                正在加载第 {loadingMore.page}{isPoOnly ? '' : ` / ${totalPages}`} 页…
              </span>
            ) : pageErrors.next ? (
              <button
                type="button"
                onClick={() => onLoadPage('next')}
                disabled={loading || Boolean(loadingMore)}
                className="underline underline-offset-2 cursor-pointer disabled:opacity-50"
              >
                第 {pageErrors.next} 页加载失败，重试
              </button>
            ) : !loading && !error && !hasNextPage ? (
              <span>已加载全部 {isPoOnly ? maxLoadedPage : totalPages} 页</span>
            ) : null}
          </div>
        )}
      </div>

      {/* Bottom pinned reply composer */}
      <ReplyComposer
        threadId={threadId}
        cookies={cookies}
        activeCookieId={activeCookieId}
        kaomojiList={kaomojiList}
        recentKaomoji={recentKaomoji}
        defaultWatermark={defaultWatermark}
        quoteSignal={quoteSignal}
        draftSignal={draftSignal}
        drafts={drafts}
        onDraftsChange={onDraftsChange}
        onNotify={onNotify}
        onSelectCookie={onSelectCookie}
        onOpenCookieModal={onOpenCookieModal}
        onPickKaomojiRecord={onPickKaomojiRecord}
        onSyncKaomoji={onSyncKaomoji}
        onSubmit={onSubmitReply}
      />
    </aside>
  );
};
