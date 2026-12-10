import React, { useState } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  Copy,
  ImageOff,
  MessageSquare,
  Quote,
  TriangleAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import type { FeedWatchEntry, FeedWatchMode, FontSizeMode, PostItem } from '../types/nmb';
import {
  formatPostTime,
  getImageUrls,
  hasCustomName,
  hasCustomTitle,
  isTipsPost,
  stripHtmlToText,
} from '../utils/format';
import { PostContent } from './PostContent';

interface PostCardProps {
  post: PostItem;
  variant: 'list' | 'detail';
  cdnBase: string;
  fontSize: FontSizeMode;
  isPo?: boolean;
  isMe?: boolean;
  isSelected?: boolean;
  isSubscribed?: boolean;
  isHighlighted?: boolean;
  forumLabel?: string;
  /** Feed watch metadata when rendered inside "我的订阅" (#10 & #15) */
  feedWatch?: FeedWatchEntry;
  showFeedControls?: boolean;
  onChangeFeedWatchMode?: (tid: number, mode: FeedWatchMode) => void;
  onSelectThread?: (post: PostItem) => void;
  onQuoteNo?: (no: number) => void;
  onOpenImage?: (fullUrl: string, thumbUrl: string, name?: string) => void;
  onRefClick?: (refId: number) => void;
  onRefEnter?: (refId: number, rect: DOMRect) => void;
  onRefLeave?: () => void;
  onOpenThread?: (threadId: number) => void;
  onBlockCookie?: (hash: string) => void;
  onReportPost?: (postId: number) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  variant,
  cdnBase,
  fontSize,
  isPo = false,
  isMe = false,
  isSelected = false,
  isSubscribed = false,
  isHighlighted = false,
  forumLabel,
  feedWatch,
  showFeedControls = false,
  onChangeFeedWatchMode,
  onSelectThread,
  onQuoteNo,
  onOpenImage,
  onRefClick,
  onRefEnter,
  onRefLeave,
  onOpenThread,
  onBlockCookie,
  onReportPost,
}) => {
  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);

  const isAdmin = post.admin === 1;
  const isSage = post.sage === 1;
  const isTips = isTipsPost(post.id, post.user_hash);
  const imgUrls = getImageUrls(cdnBase, post.img, post.ext);
  const formattedTime = formatPostTime(post.now);
  const showTitle = hasCustomTitle(post.title);
  const showName = hasCustomName(post.name);
  const bodySizeClass =
    fontSize === 'sm' ? 'post-body-sm' : fontSize === 'lg' ? 'post-body-lg' : 'post-body-md';

  // Prefer actual post.ReplyCount; fallback to cached feedWatch count; never fake "0" when unknown (#15)
  const resolvedReplyCount: number | null =
    typeof post.ReplyCount === 'number'
      ? post.ReplyCount
      : feedWatch && typeof feedWatch.lastCheckedReplyCount === 'number'
        ? feedWatch.lastCheckedReplyCount
        : feedWatch && typeof feedWatch.lastReadReplyCount === 'number'
          ? feedWatch.lastReadReplyCount
          : null;

  const hasUnread = Boolean(feedWatch?.hasUnread);

  const handleCopyContent = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = stripHtmlToText(post.content);
    window.fukongdao?.app.copyText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  if (variant === 'list') {
    return (
      <article
        onClick={() => onSelectThread?.(post)}
        className="group rounded-xl border px-4 py-3.5 transition-colors cursor-pointer relative"
        style={{
          backgroundColor: isSelected ? 'var(--bg-active)' : 'var(--bg-surface)',
          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
          boxShadow: isSelected ? '0 0 0 1px var(--accent-soft)' : 'var(--shadow-sm)',
        }}
        onMouseEnter={(e) => {
          if (!isSelected) {
            e.currentTarget.style.borderColor = 'var(--border-strong)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isSelected) {
            e.currentTarget.style.borderColor = 'var(--border)';
          }
        }}
      >
        {/* Header bar: LEFT = **cookie** YYYY-MM-DD HH:MM, RIGHT = No.xxxxxx */}
        <div className="flex items-center justify-between gap-2 mb-2 min-h-5">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {hasUnread && showFeedControls && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: '#ef4444' }}
                title={feedWatch?.unreadReason === 'po' ? 'PO 主有新回复' : '有新回复'}
              />
            )}
            <span
              className="font-mono-num text-[12.5px] font-bold tracking-tight truncate"
              style={{
                color: isAdmin ? 'var(--admin)' : 'var(--text-primary)',
              }}
            >
              {post.user_hash || '未知饼干'}
            </span>
            {showName && (
              <span
                className="text-[11.5px] px-1.5 py-[1px] rounded"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {post.name}
              </span>
            )}
            <span
              className="font-mono-num text-[11.5px] shrink-0"
              style={{ color: 'var(--text-muted)' }}
              title={post.now}
            >
              {formattedTime}
            </span>
            {isAdmin && (
              <span
                className="text-[10px] font-semibold px-1.5 py-[1px] rounded-md"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--admin)' }}
              >
                红名
              </span>
            )}
            {isSage && (
              <span
                className="text-[10px] font-semibold px-1.5 py-[1px] rounded-md"
                style={{ backgroundColor: 'var(--sage-bg)', color: 'var(--sage-text)' }}
              >
                SAGE
              </span>
            )}
            {hasUnread && showFeedControls && (
              <span
                className="text-[10.5px] font-medium px-1.5 py-[1px] rounded-md"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}
              >
                {feedWatch?.unreadReason === 'po'
                  ? 'PO 有更新'
                  : feedWatch && feedWatch.unreadDelta > 0
                    ? `+${feedWatch.unreadDelta} 新回复`
                    : '有更新'}
              </span>
            )}
          </div>

          <span
            className="font-mono-num text-[11.5px] shrink-0 transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            No.{post.id}
          </span>
        </div>

        {/* Optional real title */}
        {showTitle && (
          <h3
            className="text-[15px] font-semibold mb-1.5 leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {post.title}
          </h3>
        )}

        {/* PO body only */}
        <PostContent
          html={post.content}
          className={bodySizeClass}
          compact
          onRefClick={onRefClick}
          onRefEnter={onRefEnter}
          onRefLeave={onRefLeave}
          onOpenThread={onOpenThread}
        />

        {/* Standalone image block below text */}
        {imgUrls && (
          <div className="mt-2.5">
            {!imgError ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenImage?.(imgUrls.full, imgUrls.thumb, `${post.id}${post.ext}`);
                }}
                className="block rounded-md overflow-hidden border transition-opacity hover:opacity-90 cursor-zoom-in max-w-full"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
              >
                <img
                  src={imgUrls.thumb}
                  alt={`No.${post.id} 附图`}
                  loading="lazy"
                  onError={() => setImgError(true)}
                  className="max-h-56 max-w-[320px] w-auto h-auto object-contain block"
                />
              </button>
            ) : (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] border"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <ImageOff className="w-3.5 h-3.5" />
                <span>图片加载失败</span>
              </div>
            )}
          </div>
        )}

        {/* Footer: board tag + subscribed / watch-mode toggle + reply count */}
        <div
          className="mt-3 pt-2 flex items-center justify-between gap-2 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            {forumLabel && (
              <span
                className="text-[11px] px-2 py-0.5 rounded-md truncate"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {forumLabel}
              </span>
            )}
            {isSubscribed && !showFeedControls && (
              <span
                className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-md"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                }}
              >
                <Bookmark className="w-2.5 h-2.5 fill-current" />
                已订阅
              </span>
            )}
            {showFeedControls && onChangeFeedWatchMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextMode: FeedWatchMode = feedWatch?.mode === 'po' ? 'all' : 'po';
                  onChangeFeedWatchMode(post.id, nextMode);
                }}
                title="点击切换该串的更新提醒范围"
                className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer"
                style={{
                  borderColor: feedWatch?.mode === 'po' ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: feedWatch?.mode === 'po' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  color: feedWatch?.mode === 'po' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {feedWatch?.mode === 'po' ? (
                  <>
                    <UserCheck className="w-3 h-3" />
                    <span>只看PO更新</span>
                  </>
                ) : (
                  <>
                    <Users className="w-3 h-3" />
                    <span>所有人更新</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-1 text-[12px] font-mono-num shrink-0"
            style={{ color: 'var(--text-muted)' }}
            title={resolvedReplyCount === null ? '订阅接口未返回回复数，打开串或检查更新后自动显示' : `共 ${resolvedReplyCount} 条回复`}
          >
            <MessageSquare className="w-3.5 h-3.5 opacity-80" />
            <span>{resolvedReplyCount === null ? '—' : resolvedReplyCount}</span>
          </div>
        </div>
      </article>
    );
  }

  // Detail floor card inside right split pane
  // Fixed min-h-6 header + absolutely positioned hover actions => ZERO layout shift (#7)
  // Action button order: [Block] | [Copy] [Quote]   No.xxxxxx => keeps Block far away from No. (#14)
  const cardBg = isTips ? 'var(--bg-subtle)' : 'var(--bg-surface)';

  return (
    <article
      id={`floor-${post.id}`}
      data-floor-id={post.id}
      className={`group rounded-xl border px-4 py-3 transition-colors ${isHighlighted ? 'floor-flash' : ''}`}
      style={{
        backgroundColor: cardBg,
        borderColor: isPo ? 'var(--border-strong)' : 'var(--border)',
        opacity: isTips ? 0.78 : 1,
      }}
    >
      {/* Header bar: fixed min-h-6 prevents any vertical jump on hover */}
      <div className="flex items-center justify-between gap-2 mb-1.5 min-h-6">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {isPo && !isTips ? (
            <span
              data-testid={`po-badge-${post.id}`}
              className="inline-flex items-center gap-1.5 pl-2 pr-1 py-[2px] rounded-md border leading-none"
              style={{
                backgroundColor: 'var(--po-bg)',
                borderColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
              }}
              title="本串 PO 主"
            >
              <span
                className="font-mono-num text-[12.5px] font-bold tracking-tight"
                style={{
                  color: isAdmin ? 'var(--admin)' : 'var(--po-text)',
                }}
              >
                {post.user_hash || '未知饼干'}
              </span>
              <span
                className="text-[10px] font-bold tracking-wide px-1.5 py-[1.5px] rounded-[4px] leading-none"
                style={{
                  backgroundColor: isAdmin ? 'var(--admin)' : 'var(--accent)',
                  color: isAdmin ? '#ffffff' : 'var(--accent-contrast)',
                }}
              >
                PO
              </span>
            </span>
          ) : (
            <span
              className="font-mono-num text-[12.5px] font-semibold tracking-tight leading-none"
              style={{
                color: isAdmin ? 'var(--admin)' : 'var(--text-primary)',
              }}
            >
              {post.user_hash || '未知饼干'}
            </span>
          )}
          {isMe && (
            <span
              data-testid={`me-badge-${post.id}`}
              className="text-[10px] font-semibold px-1.5 py-[1.5px] rounded-[4px] border leading-none"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))',
                borderColor: 'color-mix(in srgb, var(--accent) 26%, transparent)',
                color: 'var(--accent-text)',
              }}
              title="当前为你的已保存饼干"
            >
              我
            </span>
          )}
          {showName && (
            <span
              className="text-[11px] px-1.5 py-[1px] rounded-md leading-tight"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {post.name}
            </span>
          )}
          <span
            className="font-mono-num text-[11.5px] leading-none"
            style={{ color: 'var(--text-muted)' }}
            title={post.now}
          >
            {formattedTime}
          </span>
          {isTips && (
            <span
              className="text-[10px] px-1.5 py-[1px] rounded-md leading-tight"
              style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-muted)' }}
            >
              Tips
            </span>
          )}
          {isSage && (
            <span
              className="text-[10px] font-semibold px-1.5 py-[1px] rounded-md leading-tight"
              style={{ backgroundColor: 'var(--sage-bg)', color: 'var(--sage-text)' }}
            >
              SAGE
            </span>
          )}
        </div>

        <div className="relative flex items-center shrink-0 h-6">
          {!isTips && (
            <div
              className="absolute right-full top-1/2 -translate-y-1/2 mr-1.5 flex items-center gap-0.5 pl-3 pr-1 py-0.5 rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity duration-120"
              style={{
                background: `linear-gradient(to right, transparent, ${cardBg} 18%)`,
              }}
            >
              {(onReportPost || (onBlockCookie && !isAdmin && post.user_hash)) && (
                <>
                  {onReportPost && (
                    <button
                      type="button"
                      data-testid={`floor-report-${post.id}`}
                      onClick={() => onReportPost(post.id)}
                      title={`举报 No.${post.id}（发至值班室）`}
                      className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--danger-bg)';
                        e.currentTarget.style.color = 'var(--danger)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }}
                    >
                      <TriangleAlert className="w-3 h-3 pointer-events-none" />
                    </button>
                  )}
                  {onBlockCookie && !isAdmin && post.user_hash && (
                    <button
                      type="button"
                      data-testid={`floor-block-${post.id}`}
                      onClick={() => onBlockCookie(post.user_hash)}
                      title={`屏蔽饼干 ${post.user_hash}（需二次确认）`}
                      className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--danger-bg)';
                        e.currentTarget.style.color = 'var(--danger)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }}
                    >
                      <Ban className="w-3 h-3 pointer-events-none" />
                    </button>
                  )}
                  <span
                    className="w-px h-3 mx-0.5"
                    style={{ backgroundColor: 'var(--border)' }}
                    aria-hidden="true"
                  />
                </>
              )}
              <button
                type="button"
                onClick={handleCopyContent}
                title="复制正文"
                className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {copied ? (
                  <Check className="w-3 h-3" style={{ color: 'var(--success)' }} />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
              {onQuoteNo && (
                <button
                  type="button"
                  onClick={() => onQuoteNo(post.id)}
                  title={`引用 >>No.${post.id}`}
                  className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <Quote className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={isTips}
            onClick={() => !isTips && onQuoteNo?.(post.id)}
            title={isTips ? '官方提示楼' : `点击引用 >>No.${post.id} 到下方回帖框`}
            className="h-6 font-mono-num text-[11.5px] px-1.5 rounded-md flex items-center transition-colors cursor-pointer disabled:cursor-default"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => {
              if (!isTips) {
                e.currentTarget.style.backgroundColor = 'var(--accent-soft)';
                e.currentTarget.style.color = 'var(--accent-text)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = 'var(--text-muted)';
            }}
          >
            No.{post.id}
          </button>
        </div>
      </div>

      {/* Real custom title */}
      {showTitle && !isTips && (
        <h3
          className="text-[15.5px] font-semibold mb-1.5 leading-snug"
          style={{ color: 'var(--text-primary)' }}
        >
          {post.title}
        </h3>
      )}

      {/* Body */}
      <PostContent
        html={post.content}
        className={bodySizeClass}
        onRefClick={onRefClick}
        onRefEnter={onRefEnter}
        onRefLeave={onRefLeave}
        onOpenThread={onOpenThread}
      />

      {/* Standalone image block below content */}
      {imgUrls && (
        <div className="mt-2.5">
          {!imgError ? (
            <button
              type="button"
              onClick={() => onOpenImage?.(imgUrls.full, imgUrls.thumb, `${post.id}${post.ext}`)}
              className="block rounded-md overflow-hidden border transition-opacity hover:opacity-90 cursor-zoom-in max-w-full"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              <img
                src={imgUrls.thumb}
                alt={`No.${post.id} 附图`}
                loading="lazy"
                onError={() => setImgError(true)}
                className="max-h-80 max-w-full w-auto h-auto object-contain block"
              />
            </button>
          ) : (
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] border"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <ImageOff className="w-3.5 h-3.5" />
              <span>图片加载失败</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
};
