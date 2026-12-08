import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookmarkPlus, FileText, Image as ImageIcon, Loader2, Trash2 } from 'lucide-react';
import type { DraftItem, ImageUploadDraft } from '../types/nmb';

const HOLD_DELETE_MS = 3000;

interface HoldDeleteButtonProps {
  draftId: string;
  disabled?: boolean;
  onConfirmDelete: (id: string) => void;
}

const HoldDeleteButton: React.FC<HoldDeleteButtonProps> = ({
  draftId,
  disabled,
  onConfirmDelete,
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [remainingSec, setRemainingSec] = useState(3.0);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startRef.current = null;
    triggeredRef.current = false;
    setHolding(false);
    setProgress(0);
    setRemainingSec(3.0);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const tick = useCallback(
    (now: number) => {
      if (startRef.current === null || triggeredRef.current) return;
      const elapsed = now - startRef.current;
      const ratio = Math.min(1, Math.max(0, elapsed / HOLD_DELETE_MS));
      setProgress(ratio);
      setRemainingSec(Math.max(0, (HOLD_DELETE_MS - elapsed) / 1000));
      if (elapsed >= HOLD_DELETE_MS) {
        triggeredRef.current = true;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        startRef.current = null;
        setHolding(false);
        setProgress(0);
        onConfirmDelete(draftId);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    },
    [draftId, onConfirmDelete],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    triggeredRef.current = false;
    startRef.current = performance.now();
    setHolding(true);
    setProgress(0);
    setRemainingSec(3.0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!holding) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (
      e.clientX < rect.left - 8 ||
      e.clientX > rect.right + 8 ||
      e.clientY < rect.top - 8 ||
      e.clientY > rect.bottom + 8
    ) {
      cancelHold();
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      data-testid={`draft-delete-${draftId}`}
      title="长按 3 秒删除此草稿"
      aria-label="长按 3 秒删除此草稿"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => {
        e.stopPropagation();
        cancelHold();
      }}
      onPointerCancel={cancelHold}
      onLostPointerCapture={cancelHold}
      onBlur={cancelHold}
      className="relative overflow-hidden shrink-0 h-8 min-w-[66px] px-2 rounded-lg border flex items-center justify-center gap-1 text-[11px] font-medium select-none transition-colors cursor-pointer disabled:opacity-40"
      style={{
        borderColor: holding ? 'var(--danger)' : 'var(--border)',
        backgroundColor: holding ? 'var(--danger-bg)' : 'var(--bg-subtle)',
        color: holding ? 'var(--danger)' : 'var(--text-muted)',
      }}
    >
      {/* Left-to-right fill bar while holding */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0"
        style={{
          width: `${Math.round(progress * 1000) / 10}%`,
          backgroundColor: 'var(--danger)',
          opacity: holding ? 0.24 : 0,
        }}
      />
      <Trash2 className="relative z-10 w-3 h-3 shrink-0 pointer-events-none" />
      <span className="relative z-10 font-mono-num whitespace-nowrap pointer-events-none">
        {holding ? `${remainingSec.toFixed(1)}s` : '按住删'}
      </span>
    </button>
  );
};

function formatDraftTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return `今天 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

interface DraftsPickerProps {
  open: boolean;
  onClose: () => void;
  drafts: DraftItem[];
  onDraftsChange: (drafts: DraftItem[]) => void;
  currentTitle: string;
  currentContent: string;
  currentImage: ImageUploadDraft | null;
  onApplyDraft: (payload: {
    title: string;
    content: string;
    image: ImageUploadDraft | null;
    imageMissing?: boolean;
  }) => void;
  onNotify: (type: 'info' | 'success' | 'error', text: string) => void;
  align?: 'left' | 'right';
}

export const DraftsPicker: React.FC<DraftsPickerProps> = ({
  open,
  onClose,
  drafts,
  onDraftsChange,
  currentTitle,
  currentContent,
  currentImage,
  onApplyDraft,
  onNotify,
}) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const hasCurrentContent = Boolean(
    currentTitle.trim() || currentContent.trim() || currentImage?.base64,
  );

  useEffect(() => {
    if (!open) return;
    window.fukongdao?.drafts
      .list()
      .then((list) => onDraftsChange(list))
      .catch(() => {});
  }, [open, onDraftsChange]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveCurrent = async () => {
    if (!hasCurrentContent || saving) return;
    setSaving(true);
    try {
      const res = await window.fukongdao.drafts.save({
        title: currentTitle,
        content: currentContent,
        image: currentImage
          ? {
              name: currentImage.name,
              mimeType: currentImage.mimeType,
              base64: currentImage.base64,
              size: currentImage.size,
            }
          : null,
      });
      if (res.ok) {
        onDraftsChange(res.drafts);
        onNotify('success', '已保存为新草稿');
      } else {
        onNotify('error', res.error || '保存草稿失败');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '保存草稿失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectDraft = async (item: DraftItem) => {
    if (loadingId) return;
    setLoadingId(item.id);
    try {
      const res = await window.fukongdao.drafts.load(item.id);
      if (!res.ok || !res.draft) {
        onNotify('error', res.error || '读取草稿失败');
        return;
      }
      onApplyDraft({
        title: res.draft.title,
        content: res.draft.content,
        image: res.image ?? null,
        imageMissing: res.imageMissing,
      });
      if (res.imageMissing) {
        onNotify('info', '已填入草稿文字（原附件图片文件已缺失，草稿已保留）');
      } else {
        onNotify('success', '已填入草稿（原草稿已保留）');
      }
      onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '读取草稿失败');
    } finally {
      setLoadingId(null);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    setDeletingId(id);
    try {
      const next = await window.fukongdao.drafts.delete(id);
      onDraftsChange(next);
      onNotify('info', '草稿已删除');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除草稿失败');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      ref={boxRef}
      data-testid="drafts-popover"
      className={`animate-pop-in w-[372px] max-w-[calc(100vw-32px)] rounded-xl border p-2 flex flex-col gap-2`}
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow-lg)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header + Save button */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
          <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>草稿箱</span>
          <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
            ({drafts.length})
          </span>
        </div>
        <button
          type="button"
          data-testid="drafts-save-current"
          disabled={!hasCurrentContent || saving}
          onClick={() => void handleSaveCurrent()}
          title={hasCurrentContent ? '将当前标题、正文和附件图片保存为新草稿' : '先输入标题、正文或添加图片'}
          className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium flex items-center gap-1.5 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
          }}
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
          <span>存为新草稿</span>
        </button>
      </div>

      {/* Hint bar */}
      <div
        className="px-2 py-1 rounded-lg text-[11px] flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
      >
        <span>点击草稿复制到输入栏（保留原稿）</span>
        <span>右侧长按 3 秒删除</span>
      </div>

      {/* Draft list */}
      <div className="max-h-[260px] overflow-y-auto flex flex-col gap-1.5 pr-0.5">
        {drafts.length === 0 ? (
          <div
            className="py-7 text-center text-[12px] rounded-lg border border-dashed"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            还没有草稿，点击右上角「存为新草稿」暂存当前内容
          </div>
        ) : (
          drafts.map((item) => {
            const isLoading = loadingId === item.id;
            const isDeleting = deletingId === item.id;
            const summary = item.content.replace(/\s+/g, ' ').trim();
            return (
              <div
                key={item.id}
                data-testid={`draft-row-${item.id}`}
                className="flex items-center gap-2 p-1.5 rounded-lg border transition-colors"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <button
                  type="button"
                  disabled={isLoading || isDeleting}
                  onClick={() => void handleSelectDraft(item)}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left rounded-md px-1 py-0.5 transition-colors cursor-pointer disabled:opacity-50"
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  title="点击复制此草稿到当前输入栏（不会删除原草稿）"
                >
                  {item.image && (
                    item.thumbDataUrl ? (
                      <img
                        src={item.thumbDataUrl}
                        alt={item.image.origName}
                        className="w-10 h-10 rounded-md object-cover shrink-0 border"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-md shrink-0 border flex items-center justify-center"
                        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                      >
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    )
                  )}
                  <div className="flex-1 min-w-0">
                    {item.title.trim() ? (
                      <div
                        className="text-[12px] font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.title.trim()}
                      </div>
                    ) : null}
                    <div
                      className="text-[11.5px] truncate"
                      style={{ color: summary ? 'var(--text-secondary)' : 'var(--text-muted)' }}
                    >
                      {summary || (item.image ? `[仅图片附件] ${item.image.origName}` : '（无正文）')}
                    </div>
                    <div
                      className="mt-0.5 flex items-center gap-2 text-[10.5px] font-mono-num"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>{formatDraftTime(item.updatedAt)}</span>
                      {item.image && (
                        <span className="inline-flex items-center gap-0.5 truncate max-w-[110px]">
                          <ImageIcon className="w-2.5 h-2.5 shrink-0" />
                          {formatFileSize(item.image.size) || '附图'}
                        </span>
                      )}
                      {isLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                    </div>
                  </div>
                </button>

                <HoldDeleteButton
                  draftId={item.id}
                  disabled={isLoading || isDeleting}
                  onConfirmDelete={(id) => void handleDeleteDraft(id)}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
