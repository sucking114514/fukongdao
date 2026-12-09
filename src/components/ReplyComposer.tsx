import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Droplets,
  FileText,
  Heading,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Smile,
  X,
} from 'lucide-react';
import type { DraftItem, DraftReplySignal, ImageUploadDraft, PublicCookie } from '../types/nmb';
import { fileToImageDraft, formatFileSize, getTitleLengthInfo, TITLE_SOFT_MAX_CHARS } from '../utils/format';
import { CookiePicker } from './CookiePicker';
import { DraftsPicker } from './DraftsPicker';
import { KaomojiPicker } from './KaomojiPicker';
import { SyntaxMenu } from './SyntaxMenu';

interface ReplyComposerProps {
  threadId: number;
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
  onSubmit: (payload: {
    content: string;
    title: string;
    water: boolean;
    image: ImageUploadDraft | null;
    cookieId: string | null;
  }) => Promise<{ ok: boolean; message: string }>;
}

const draftCache = new Map<number, string>();

export const ReplyComposer: React.FC<ReplyComposerProps> = ({
  threadId,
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
  onSubmit,
}) => {
  const isMac = window.fukongdao?.platform === 'darwin';
  const sendShortcut = isMac ? '⌘+Enter' : 'Ctrl+Enter';
  const pasteShortcut = isMac ? '⌘+V' : 'Ctrl+V';
  const [content, setContent] = useState(() => draftCache.get(threadId) || '');
  const [title, setTitle] = useState('');
  const [showTitleInput, setShowTitleInput] = useState(false);
  const [water, setWater] = useState(defaultWatermark);
  const [image, setImage] = useState<ImageUploadDraft | null>(null);
  const [inlineErr, setInlineErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [kaomojiOpen, setKaomojiOpen] = useState(false);
  const [syntaxOpen, setSyntaxOpen] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const kaomojiRef = useRef<HTMLDivElement>(null);
  const syntaxRef = useRef<HTMLDivElement>(null);
  const prevThreadRef = useRef<number>(threadId);
  const lastQuoteSeqRef = useRef<number>(0);
  const lastDraftSeqRef = useRef<number>(0);

  useEffect(() => {
    if (prevThreadRef.current !== threadId) {
      prevThreadRef.current = threadId;
      setContent(draftCache.get(threadId) || '');
      setTitle('');
      setShowTitleInput(false);
      setImage(null);
      setInlineErr(null);
      setKaomojiOpen(false);
      setSyntaxOpen(false);
      setDraftsOpen(false);
      setExpanded(false);
    }
  }, [threadId]);

  useEffect(() => {
    if (content) draftCache.set(threadId, content);
    else draftCache.delete(threadId);
  }, [threadId, content]);

  useEffect(() => {
    setWater(defaultWatermark);
  }, [defaultWatermark]);

  useEffect(() => {
    const syncHeight = () => {
      const el = textareaRef.current;
      if (!el) return;
      if (expanded) {
        const targetHeight = Math.max(260, Math.min(440, Math.round(window.innerHeight * 0.42)));
        el.style.height = `${targetHeight}px`;
      } else {
        el.style.height = 'auto';
        el.style.height = `${Math.min(180, Math.max(44, el.scrollHeight))}px`;
      }
    };
    syncHeight();
    if (!expanded) return;
    window.addEventListener('resize', syncHeight);
    return () => window.removeEventListener('resize', syncHeight);
  }, [content, expanded]);

  // Insert >>No.xxxx when user clicks a floor number
  useEffect(() => {
    if (!quoteSignal || quoteSignal.seq === lastQuoteSeqRef.current) return;
    lastQuoteSeqRef.current = quoteSignal.seq;
    const tag = `>>No.${quoteSignal.id}\n`;
    const el = textareaRef.current;
    if (el) {
      const start = el.selectionStart ?? content.length;
      const end = el.selectionEnd ?? content.length;
      const prefix = start > 0 && content[start - 1] !== '\n' ? '\n' : '';
      const next = `${content.slice(0, start)}${prefix}${tag}${content.slice(end)}`;
      setContent(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + prefix.length + tag.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      setContent((prev) => (prev && !prev.endsWith('\n') ? `${prev}\n${tag}` : `${prev}${tag}`));
    }
  }, [quoteSignal]);

  // Agent bridge draft-only prefill (#11 — NEVER auto-submits)
  useEffect(() => {
    if (!draftSignal || draftSignal.seq === lastDraftSeqRef.current) return;
    lastDraftSeqRef.current = draftSignal.seq;
    setInlineErr(null);
    if (draftSignal.title !== undefined && draftSignal.title.length > 0) {
      setShowTitleInput(true);
      setTitle(draftSignal.title);
    }
    setContent((prev) => (draftSignal.append && prev ? `${prev}\n${draftSignal.content}` : draftSignal.content));
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [draftSignal]);

  // Outside click closes popovers
  useEffect(() => {
    if (!kaomojiOpen && !syntaxOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (kaomojiOpen && kaomojiRef.current && !kaomojiRef.current.contains(target)) {
        setKaomojiOpen(false);
      }
      if (syntaxOpen && syntaxRef.current && !syntaxRef.current.contains(target)) {
        setSyntaxOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [kaomojiOpen, syntaxOpen]);

  const titleInfo = useMemo(() => getTitleLengthInfo(title), [title]);
  const activeCookie = cookies.find((c) => c.id === activeCookieId) ?? null;

  const insertAtCursor = (text: string, cursorOffsetInside?: number) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => prev + text);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = `${content.slice(0, start)}${text}${content.slice(end)}`;
    setContent(next);
    setInlineErr(null);
    requestAnimationFrame(() => {
      el.focus();
      const pos = cursorOffsetInside !== undefined ? start + cursorOffsetInside : start + text.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleInsertGreenText = () => {
    const el = textareaRef.current;
    setSyntaxOpen(false);
    if (!el) {
      setContent((prev) => (prev && !prev.endsWith('\n') ? `${prev}\n>` : `${prev}>`));
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    if (start !== end) {
      const selected = content.slice(start, end);
      const prefixed = selected
        .split('\n')
        .map((line) => (line.startsWith('>') ? line : `>${line}`))
        .join('\n');
      const needLeadingNl = start > 0 && content[start - 1] !== '\n' ? '\n' : '';
      const next = `${content.slice(0, start)}${needLeadingNl}${prefixed}${content.slice(end)}`;
      setContent(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + needLeadingNl.length + prefixed.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      const needNl = start > 0 && content[start - 1] !== '\n' ? '\n' : '';
      insertAtCursor(`${needNl}>`);
    }
  };

  const handleInsertSpoiler = () => {
    const el = textareaRef.current;
    setSyntaxOpen(false);
    if (!el) {
      setContent((prev) => `${prev}[h][/h]`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    if (start !== end) {
      const selected = content.slice(start, end);
      const wrapped = `[h]${selected}[/h]`;
      insertAtCursor(wrapped);
    } else {
      insertAtCursor('[h][/h]', 3);
    }
  };

  const handleInsertRoll = (min: number, max: number) => {
    setSyntaxOpen(false);
    insertAtCursor(`[${min},${max}]`);
  };

  const handleInsertSingleRoll = (n: number) => {
    setSyntaxOpen(false);
    insertAtCursor(`[${n}]`);
  };

  const handleApplyDraft = (payload: {
    title: string;
    content: string;
    image: ImageUploadDraft | null;
  }) => {
    setInlineErr(null);
    if (payload.title.trim().length > 0) {
      setShowTitleInput(true);
      setTitle(payload.title);
    } else {
      setTitle('');
    }
    setContent(payload.content);
    setImage(payload.image);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleAttachFile = async (file: File) => {
    setInlineErr(null);
    try {
      const draft = await fileToImageDraft(file);
      setImage(draft);
    } catch (err) {
      setInlineErr(err instanceof Error ? err.message : '读取图片失败');
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleAttachFile(file);
          return;
        }
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void handleAttachFile(file);
    }
  };

  const canSend = !submitting && (content.trim().length > 0 || image !== null);

  const handleSend = async () => {
    if (!canSend) return;
    if (!activeCookie) {
      onOpenCookieModal();
      return;
    }
    setSubmitting(true);
    setInlineErr(null);
    try {
      const res = await onSubmit({
        content,
        title: showTitleInput ? title : '',
        water,
        image,
        cookieId: activeCookie.id,
      });
      if (res.ok) {
        setContent('');
        draftCache.delete(threadId);
        setTitle('');
        setShowTitleInput(false);
        setImage(null);
        setInlineErr(null);
        setExpanded(false);
      } else {
        setInlineErr(res.message || '回复发送失败');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="shrink-0 px-3.5 pb-3.5 pt-2 border-t"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Inline persistent error banner (#6 — never disappears before user sees it) */}
      {inlineErr && (
        <div
          className="animate-pop-in mb-2 px-3 py-2 rounded-xl border text-[12px] flex items-start justify-between gap-2"
          style={{
            backgroundColor: 'var(--danger-bg)',
            borderColor: 'var(--danger)',
            color: 'var(--danger)',
          }}
        >
          <div className="flex items-start gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="break-words select-text">{inlineErr}</span>
          </div>
          <button
            type="button"
            onClick={() => setInlineErr(null)}
            title="关闭提示"
            className="p-0.5 rounded hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className="rounded-[22px] border transition-all"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: dragOver ? 'var(--accent)' : 'var(--border-strong)',
          boxShadow: dragOver ? '0 0 0 2px var(--accent-soft)' : 'var(--shadow-sm)',
        }}
      >
        {/* Optional title row with soft length indicator (#6) */}
        {showTitleInput && (
          <div
            className="flex items-center gap-2 px-3.5 pt-2.5 pb-1.5 border-b"
            style={{ borderColor: titleInfo.warn ? '#d97706' : 'var(--border)' }}
          >
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (inlineErr) setInlineErr(null);
              }}
              maxLength={100}
              placeholder="回复标题（选填，建议 ≤ 15 字）"
              className="flex-1 bg-transparent outline-none text-[13px] font-medium min-w-0"
              style={{ color: 'var(--text-primary)' }}
            />
            {title.length > 0 && (
              <span
                className="font-mono-num text-[10.5px] shrink-0 whitespace-nowrap"
                style={{ color: titleInfo.warn ? 'var(--sage-text)' : 'var(--text-muted)' }}
                title={`当前 ${titleInfo.chars} 字 / ${titleInfo.utf8Bytes} 字节`}
              >
                {titleInfo.warn ? `${titleInfo.chars}字 · 偏长` : `${titleInfo.chars}/${TITLE_SOFT_MAX_CHARS}`}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setTitle('');
                setShowTitleInput(false);
              }}
              className="p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0"
              style={{ color: 'var(--text-muted)' }}
              title="收起标题栏"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attached single image preview chip */}
        {image && (
          <div className="px-3.5 pt-2.5 flex items-center gap-2.5">
            <div
              className="relative group rounded-lg overflow-hidden border shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <img
                src={image.previewUrl}
                alt="待上传附图"
                className="w-14 h-14 object-cover block"
              />
              <button
                type="button"
                onClick={() => setImage(null)}
                title="移除图片"
                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                {image.name}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {formatFileSize(image.size)} · 每条限 1 张
                </span>
                <button
                  type="button"
                  onClick={() => setWater((v) => !v)}
                  className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded text-[11px] border cursor-pointer"
                  style={{
                    borderColor: water ? 'var(--accent)' : 'var(--border)',
                    backgroundColor: water ? 'var(--accent-soft)' : 'transparent',
                    color: water ? 'var(--accent-text)' : 'var(--text-muted)',
                  }}
                >
                  <Droplets className="w-2.5 h-2.5" />
                  <span>{water ? '已开启水印' : '无水印'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (inlineErr) setInlineErr(null);
          }}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (!e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSend();
            }
          }}
          rows={1}
          maxLength={10000}
          placeholder={`回复 No.${threadId}… 点楼层串号可直接引用，支持粘贴/拖入图片，${sendShortcut} 发送`}
          className="w-full resize-none bg-transparent outline-none px-3.5 pt-2.5 pb-1.5 text-[13.5px] leading-relaxed select-text transition-[height] duration-150"
          style={{ color: 'var(--text-primary)' }}
        />

        {/* Bottom Antigravity-style control bar (padding 8px + inner pill radius 14px = 22px concentric outer radius #24) */}
        <div className="relative px-2 pb-2 pt-1 flex items-center justify-between gap-2">
          {kaomojiOpen && (
            <div
              ref={kaomojiRef}
              className="absolute left-2.5 bottom-full mb-2 z-50"
              style={{ maxWidth: 'calc(100% - 20px)' }}
            >
              <KaomojiPicker
                list={kaomojiList}
                recent={recentKaomoji}
                widthClass="w-[376px] max-w-full"
                onPick={(em) => {
                  insertAtCursor(em);
                  onPickKaomojiRecord(em);
                  setKaomojiOpen(false);
                }}
                onSyncLive={onSyncKaomoji}
              />
            </div>
          )}

          {syntaxOpen && (
            <div ref={syntaxRef} className="absolute left-2 bottom-full mb-2 z-50">
              <SyntaxMenu
                onInsertGreenText={handleInsertGreenText}
                onInsertSpoiler={handleInsertSpoiler}
                onInsertRoll={handleInsertRoll}
                onInsertSingleRoll={handleInsertSingleRoll}
              />
            </div>
          )}

          {draftsOpen && (
            <div className="absolute left-2 bottom-full mb-2 z-50" style={{ maxWidth: 'calc(100% - 16px)' }}>
              <DraftsPicker
                open={draftsOpen}
                onClose={() => setDraftsOpen(false)}
                drafts={drafts}
                onDraftsChange={onDraftsChange}
                currentTitle={showTitleInput ? title : ''}
                currentContent={content}
                currentImage={image}
                onApplyDraft={handleApplyDraft}
                onNotify={onNotify}
                align="left"
              />
            </div>
          )}

          <div className="flex items-center gap-1 min-w-0 flex-wrap">
            {/* Shared custom themed cookie switcher capsule (#4) */}
            <CookiePicker
              cookies={cookies}
              activeCookieId={activeCookieId}
              onSelect={onSelectCookie}
              onOpenManage={onOpenCookieModal}
              size="sm"
              emptyLabel="选择饼干"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleAttachFile(file);
                e.target.value = '';
              }}
            />

            {/* Attach single image */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={`附加图片（每条限 1 张，也可直接 ${pasteShortcut} 粘贴）`}
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: image ? 'var(--accent-soft)' : 'transparent',
                color: image ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (!image) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!image) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            {/* Kaomoji picker trigger */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setSyntaxOpen(false);
                setDraftsOpen(false);
                setKaomojiOpen((v) => !v);
              }}
              title="插入 X岛 颜文字"
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: kaomojiOpen ? 'var(--accent-soft)' : 'transparent',
                color: kaomojiOpen ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (!kaomojiOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!kaomojiOpen) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Smile className="w-4 h-4" />
            </button>

            {/* Optional title toggle */}
            <button
              type="button"
              onClick={() => setShowTitleInput((v) => !v)}
              title="添加可选标题"
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: showTitleInput ? 'var(--accent-soft)' : 'transparent',
                color: showTitleInput ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (!showTitleInput) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!showTitleInput) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Heading className="w-3.5 h-3.5" />
            </button>

            {/* "+" quick syntax menu: green text / spoiler / [n] & [min,max] roll (#13, #23) */}
            <button
              type="button"
              data-testid="reply-syntax-btn"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setKaomojiOpen(false);
                setDraftsOpen(false);
                setSyntaxOpen((v) => !v);
              }}
              title="快捷语法：绿色字 / 黑幕 / Roll 点"
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: syntaxOpen ? 'var(--accent-soft)' : 'transparent',
                color: syntaxOpen ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (!syntaxOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!syntaxOpen) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Plus className={`w-4 h-4 transition-transform duration-150 ${syntaxOpen ? 'rotate-45' : ''}`} />
            </button>

            {/* Drafts box trigger (#19) */}
            <button
              type="button"
              data-testid="reply-drafts-btn"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setKaomojiOpen(false);
                setSyntaxOpen(false);
                setDraftsOpen((v) => !v);
              }}
              title={drafts.length > 0 ? `草稿箱（共 ${drafts.length} 条）` : '草稿箱（暂存标题、正文与附件图片）'}
              className="relative w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: draftsOpen ? 'var(--accent-soft)' : 'transparent',
                color: draftsOpen ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (!draftsOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!draftsOpen) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <FileText className="w-3.5 h-3.5" />
              {drafts.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>

            {/* Expand/collapse reply editor height (#26) */}
            <button
              type="button"
              data-testid="reply-expand-btn"
              aria-pressed={expanded}
              onClick={() => {
                setExpanded((v) => !v);
                requestAnimationFrame(() => textareaRef.current?.focus());
              }}
              title={expanded ? '收起回复区' : '放大回复区（便于撰写大段文字）'}
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: expanded ? 'var(--accent-soft)' : 'transparent',
                color: expanded ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (!expanded) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!expanded) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {content.length > 0 && (
              <span className="text-[10.5px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                {content.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={!canSend}
              title={activeCookie ? `发送回复 (${sendShortcut})` : '请先配置饼干'}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              style={{
                backgroundColor: canSend ? 'var(--accent)' : 'var(--bg-hover)',
                color: canSend ? 'var(--accent-contrast)' : 'var(--text-muted)',
              }}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
