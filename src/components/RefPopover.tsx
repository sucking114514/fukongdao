import React from 'react';
import { Loader2 } from 'lucide-react';
import type { PostItem } from '../types/nmb';
import { formatPostTime, getImageUrls, hasCustomTitle } from '../utils/format';
import { PostContent } from './PostContent';

export interface RefPreviewState {
  refId: number;
  rect: DOMRect;
  loading: boolean;
  post?: PostItem;
  error?: string;
}

interface RefPopoverProps {
  preview: RefPreviewState | null;
  poHash?: string;
  ownCookieHashes?: ReadonlySet<string>;
  cdnBase: string;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onOpenImage: (fullUrl: string, thumbUrl: string, name?: string) => void;
  onJumpOrOpen: (refId: number) => void;
}

export const RefPopover: React.FC<RefPopoverProps> = ({
  preview,
  poHash,
  ownCookieHashes,
  cdnBase,
  onMouseEnter,
  onMouseLeave,
  onOpenImage,
  onJumpOrOpen,
}) => {
  if (!preview) return null;

  const width = 410;
  const padding = 14;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = preview.rect.left;
  if (left + width > vw - padding) {
    left = Math.max(padding, vw - width - padding);
  }
  const showAbove = preview.rect.bottom + 240 > vh && preview.rect.top > 200;
  const top = showAbove ? undefined : Math.min(vh - 80, preview.rect.bottom + 8);
  const bottom = showAbove ? Math.max(padding, vh - preview.rect.top + 8) : undefined;

  const post = preview.post;
  const imgUrls = post ? getImageUrls(cdnBase, post.img, post.ext) : null;
  const isPo = Boolean(post && poHash && post.user_hash === poHash);

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="animate-pop-in fixed z-[80] rounded-xl border p-3.5 max-h-[340px] overflow-y-auto"
      style={{
        left,
        top,
        bottom,
        width: Math.min(width, vw - padding * 2),
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-lg)',
      }}
    >
      {preview.loading && (
        <div
          className="flex items-center gap-2 text-[12.5px] py-2"
          style={{ color: 'var(--text-muted)' }}
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>正在加载 No.{preview.refId}...</span>
        </div>
      )}

      {!preview.loading && preview.error && (
        <div className="text-[12.5px]" style={{ color: 'var(--danger)' }}>
          无法加载 No.{preview.refId}：{preview.error}
        </div>
      )}

      {!preview.loading && post && (
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {isPo ? (
                <span
                  className="inline-flex items-center gap-1 pl-1.5 pr-1 py-[2px] rounded-md border leading-none"
                  style={{
                    backgroundColor: 'var(--po-bg)',
                    borderColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
                  }}
                >
                  <span
                    className="font-mono-num text-[12px] font-bold"
                    style={{ color: post.admin === 1 ? 'var(--admin)' : 'var(--po-text)' }}
                  >
                    {post.user_hash}
                  </span>
                  <span
                    className="text-[9.5px] font-bold px-1 py-[1px] rounded-[4px] leading-none"
                    style={{
                      backgroundColor: post.admin === 1 ? 'var(--admin)' : 'var(--accent)',
                      color: post.admin === 1 ? '#ffffff' : 'var(--accent-contrast)',
                    }}
                  >
                    PO
                  </span>
                </span>
              ) : (
                <span
                  className="font-mono-num text-[12px] font-semibold"
                  style={{ color: post.admin === 1 ? 'var(--admin)' : 'var(--text-primary)' }}
                >
                  {post.user_hash}
                </span>
              )}
              {Boolean(post.user_hash && ownCookieHashes?.has(post.user_hash.trim())) && (
                <span
                  className="text-[9.5px] font-semibold px-1 py-[1px] rounded-[4px] border leading-none"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))',
                    borderColor: 'color-mix(in srgb, var(--accent) 26%, transparent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  我
                </span>
              )}
              <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {formatPostTime(post.now)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onJumpOrOpen(post.id)}
              className="font-mono-num text-[11px] px-1.5 py-0.5 rounded hover:underline cursor-pointer"
              style={{ color: 'var(--accent-text)' }}
              title="定位或打开该串"
            >
              No.{post.id}
            </button>
          </div>

          {hasCustomTitle(post.title) && (
            <div className="text-[13.5px] font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
              {post.title}
            </div>
          )}

          <PostContent
            html={post.content}
            className="text-[13px] leading-relaxed"
            onRefClick={onJumpOrOpen}
            onOpenThread={onJumpOrOpen}
          />

          {imgUrls && (
            <button
              type="button"
              onClick={() => onOpenImage(imgUrls.full, imgUrls.thumb, `${post.id}${post.ext}`)}
              className="mt-2 block rounded-md overflow-hidden border cursor-zoom-in"
              style={{ borderColor: 'var(--border)' }}
            >
              <img
                src={imgUrls.thumb}
                alt={`No.${post.id}`}
                className="max-h-36 w-auto object-contain block"
              />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
