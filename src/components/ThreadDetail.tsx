import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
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
} from '../types/nmb';
import { isTipsPost, stripTagsInline } from '../utils/format';
import { PostCard } from './PostCard';
import { ReplyComposer } from './ReplyComposer';

const REPLIES_PER_PAGE = 19;

interface ThreadDetailProps {
  threadId: number;
  width: number;
  onStartResize: (e: React.MouseEvent) => void;
  thread: PostItem | null;
  replies: PostItem[];
  page: number;
  maxLoadedPage: number;
  poFilterMode: PoFilterMode;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  highlightedFloorId: number | null;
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
  onLoadNextPage: () => void;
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
  page,
  maxLoadedPage,
  poFilterMode,
  loading,
  loadingMore,
  error,
  highlightedFloorId,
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
  onLoadNextPage,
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
  const [pageInput, setPageInput] = useState(String(page));
  const [sharedCopied, setSharedCopied] = useState(false);

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  useEffect(() => {
    setSharedCopied(false);
  }, [threadId]);

  useEffect(() => {
    if (!highlightedFloorId) {
      scrollRef.current?.scrollTo({ top: 0 });
    }
  }, [threadId, page, poFilterMode]);

  useEffect(() => {
    if (!highlightedFloorId) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`floor-${highlightedFloorId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [highlightedFloorId, replies]);

  const totalReplies = thread?.ReplyCount ?? replies.length;
  const totalPages = Math.max(1, Math.ceil(totalReplies / REPLIES_PER_PAGE));
  const hasNextPage = maxLoadedPage < totalPages;
  const isPoOnly = poFilterMode === 'po-only';
  const isExcludePo = poFilterMode === 'exclude-po';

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

  const handlePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(pageInput);
    if (Number.isInteger(num) && num >= 1 && num <= totalPages) {
      onJumpPage(num);
    } else {
      setPageInput(String(page));
    }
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
        className="shrink-0 px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="font-mono-num text-[13.5px] font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            No.{threadId}
          </span>
          {forumName && (
            <span
              className="text-[11px] px-2 py-0.5 rounded-md truncate shrink-0"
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
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-2.5">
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
          <div className="flex items-center justify-between gap-2 px-1 py-1">
            <div className="flex items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              <span>
                {isPoOnly
                  ? '仅显示 PO 主回复'
                  : isExcludePo
                    ? `不看 PO 回复（当前显示 ${visibleReplies.length} 条）`
                    : `全部回复 (${totalReplies})`}
              </span>
              {totalPages > 1 && (
                <span className="font-mono-num">
                  · 第 {page === maxLoadedPage ? page : `${page}-${maxLoadedPage}`} / {totalPages} 页
                </span>
              )}
            </div>

            {totalPages > 1 && !isPoOnly && (
              <form onSubmit={handlePageSubmit} className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => onJumpPage(page - 1)}
                  className="w-6 h-6 rounded border flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  style={{
                    borderColor: 'var(--border)',
                    color: 'var(--text-secondary)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <input
                  type="text"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ''))}
                  className="w-9 h-6 rounded border text-center font-mono-num text-[11.5px] outline-none"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  /{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => onJumpPage(page + 1)}
                  className="w-6 h-6 rounded border flex items-center justify-center disabled:opacity-35 cursor-pointer"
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
                    onClick={() => onJumpPage(totalPages)}
                    className="h-6 px-1.5 rounded border text-[11px] cursor-pointer ml-0.5"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    末页
                  </button>
                )}
              </form>
            )}
          </div>
        )}

        {/* Replies list */}
        {visibleReplies.map((reply) => (
          <PostCard
            key={reply.id}
            post={reply}
            variant="detail"
            cdnBase={cdnBase}
            fontSize={fontSize}
            isPo={Boolean(thread && reply.user_hash === thread.user_hash)}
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

        {thread && !loading && visibleReplies.length === 0 && (
          <div className="py-10 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            {isPoOnly
              ? 'PO 主本页暂无其他回复'
              : isExcludePo
                ? '本页暂无其他岛民回复'
                : '暂无回复，在下方发第一条吧'}
          </div>
        )}

        {/* Load next page inline */}
        {thread && !isPoOnly && hasNextPage && (
          <div className="pt-1 pb-2 flex justify-center">
            <button
              type="button"
              onClick={onLoadNextPage}
              disabled={loadingMore}
              className="h-8 px-4 rounded-lg border text-[12.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface)')}
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {loadingMore ? '加载中...' : `继续加载第 ${maxLoadedPage + 1} / ${totalPages} 页`}
              </span>
            </button>
          </div>
        )}

        {thread && isPoOnly && replies.length >= REPLIES_PER_PAGE && (
          <div className="pt-1 pb-2 flex justify-center">
            <button
              type="button"
              onClick={onLoadNextPage}
              disabled={loadingMore}
              className="h-8 px-4 rounded-lg border text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>加载更多 PO 回复</span>
            </button>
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
