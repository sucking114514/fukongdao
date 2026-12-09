import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Droplets,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Send,
  Smile,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { DraftItem, DraftThreadSignal, ForumGroup, ImageUploadDraft, PublicCookie } from '../types/nmb';
import {
  fileToImageDraft,
  formatFileSize,
  getForumDisplayName,
  getTitleLengthInfo,
  TITLE_SOFT_MAX_CHARS,
} from '../utils/format';
import { CookiePicker } from './CookiePicker';
import { DraftsPicker } from './DraftsPicker';
import { KaomojiPicker } from './KaomojiPicker';
import { SyntaxMenu } from './SyntaxMenu';

export const DUTY_ROOM_FID = 18;

const FALLBACK_REPORT_REASONS: readonly string[] = [
  '黄赌毒',
  '政治敏感',
  '谣言欺诈',
  '广告q群',
  '引战辱骂',
  '串版',
  '错字自删',
  '错饼自删',
];

interface NewThreadModalProps {
  open: boolean;
  defaultFid: number;
  forumGroups: ForumGroup[];
  cookies: PublicCookie[];
  activeCookieId: string | null;
  kaomojiList: string[];
  recentKaomoji: string[];
  defaultWatermark: boolean;
  draftSignal: DraftThreadSignal | null;
  drafts: DraftItem[];
  reportReasons: string[];
  reportTargetId?: number | null;
  onDraftsChange: (drafts: DraftItem[]) => void;
  onNotify: (type: 'info' | 'success' | 'error', text: string) => void;
  onSelectCookie: (id: string) => void;
  onOpenCookieModal: () => void;
  onPickKaomojiRecord: (em: string) => void;
  onSyncKaomoji: () => Promise<void>;
  onClose: () => void;
  onSubmit: (payload: {
    fid: number;
    title: string;
    content: string;
    name: string;
    email: string;
    water: boolean;
    image: ImageUploadDraft | null;
    cookieId: string | null;
  }) => Promise<{ ok: boolean; message: string }>;
}

/**
 * Clean new thread dialog.
 * - Strictly closes ONLY via top-right × button (no backdrop click / Esc close, #3).
 * - Uses shared themed CookiePicker instead of native <select> (#4).
 * - Anchors KaomojiPicker & SyntaxMenu to full footer bar so they never get squished (#5, #13).
 * - Displays soft title length warning & persistent inline error banner (#6).
 */
export const NewThreadModal: React.FC<NewThreadModalProps> = ({
  open,
  defaultFid,
  forumGroups,
  cookies,
  activeCookieId,
  kaomojiList,
  recentKaomoji,
  defaultWatermark,
  draftSignal,
  drafts,
  reportReasons,
  reportTargetId = null,
  onDraftsChange,
  onNotify,
  onSelectCookie,
  onOpenCookieModal,
  onPickKaomojiRecord,
  onSyncKaomoji,
  onClose,
  onSubmit,
}) => {
  const isMac = window.fukongdao?.platform === 'darwin';
  const sendShortcut = isMac ? '⌘+Enter' : 'Ctrl+Enter';
  const pasteShortcut = isMac ? '⌘+V' : 'Ctrl+V';
  const [fid, setFid] = useState<number>(defaultFid || 4);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [water, setWater] = useState(defaultWatermark);
  const [image, setImage] = useState<ImageUploadDraft | null>(null);
  const [inlineErr, setInlineErr] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [kaomojiOpen, setKaomojiOpen] = useState(false);
  const [syntaxOpen, setSyntaxOpen] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const kaomojiRef = useRef<HTMLDivElement>(null);
  const syntaxRef = useRef<HTMLDivElement>(null);
  const lastDraftSeqRef = useRef<number>(0);

  const flatOptions = useMemo(() => {
    const groups: { groupName: string; items: { id: number; label: string }[] }[] = [];
    for (const g of forumGroups) {
      const items = (g.forums || [])
        .filter((f) => Number(f.id) > 0)
        .map((f) => ({ id: Number(f.id), label: getForumDisplayName(f.name, f.showName) }));
      if (items.length > 0) {
        groups.push({ groupName: g.name, items });
      }
    }
    return groups;
  }, [forumGroups]);

  useEffect(() => {
    if (open) {
      if (reportTargetId) {
        setFid(DUTY_ROOM_FID);
        setReportReason('');
      } else if (defaultFid > 0) {
        setFid(defaultFid);
      }
      setWater(defaultWatermark);
      setInlineErr(null);
      setKaomojiOpen(false);
      setSyntaxOpen(false);
      setDraftsOpen(false);
      setTimeout(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }, 60);
    }
  }, [open, defaultFid, defaultWatermark, reportTargetId]);

  // Agent bridge / Report quick prefill (#11, #21 — NEVER auto-submits)
  useEffect(() => {
    if (!draftSignal || draftSignal.seq === lastDraftSeqRef.current) return;
    lastDraftSeqRef.current = draftSignal.seq;
    if (draftSignal.fid && draftSignal.fid > 0) setFid(draftSignal.fid);
    setTitle(draftSignal.title);
    setContent(draftSignal.content);
    if (draftSignal.reportTargetId) {
      setReportReason('');
    }
    setInlineErr(null);
  }, [draftSignal]);

  // Close inner popovers when clicking outside them (does NOT close the modal itself!)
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

  if (!open) return null;

  const activeCookie = cookies.find((c) => c.id === activeCookieId) ?? null;
  const isReportMode = Boolean(reportTargetId);
  const isDutyRoom = fid === DUTY_ROOM_FID;
  const reasonOptions = reportReasons.length > 0 ? reportReasons : FALLBACK_REPORT_REASONS;
  const missingReportReason = isDutyRoom && !reportReason;
  const canSend =
    !submitting && !missingReportReason && (content.trim().length > 0 || image !== null);

  const handleAttachFile = async (file: File) => {
    setInlineErr(null);
    try {
      const draft = await fileToImageDraft(file);
      setImage(draft);
    } catch (err) {
      setInlineErr(err instanceof Error ? err.message : '读取图片失败');
    }
  };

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
      insertAtCursor(`[h]${content.slice(start, end)}[/h]`);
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
    setTitle(payload.title);
    setContent(payload.content);
    setImage(payload.image);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleSubmit = async () => {
    if (missingReportReason) {
      setInlineErr('在值班室发帖前必须先选择「举报理由」');
      return;
    }
    if (!canSend) return;
    if (!activeCookie) {
      onOpenCookieModal();
      return;
    }
    setSubmitting(true);
    setInlineErr(null);
    // Match official Xdao inline report script: append " 举报理由:<reason>" at end of body (#21)
    const trimmed = content.trimEnd();
    const finalContent =
      isDutyRoom && reportReason && !/举报理由\s*[:：]/.test(trimmed)
        ? `${trimmed} 举报理由:${reportReason}`
        : content;
    try {
      const res = await onSubmit({
        fid,
        title,
        content: finalContent,
        name: showAdvanced ? name : '',
        email: showAdvanced ? email : '',
        water,
        image,
        cookieId: activeCookie.id,
      });
      if (res.ok) {
        setTitle('');
        setContent('');
        setImage(null);
        setName('');
        setEmail('');
        setReportReason('');
        setShowAdvanced(false);
        setInlineErr(null);
        onClose();
      } else {
        setInlineErr(res.message || '发串失败，请检查内容后重试');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="new-thread-modal"
      className="no-drag fixed inset-0 z-[90] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
    >
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer?.files?.[0];
          if (file && file.type.startsWith('image/')) void handleAttachFile(file);
        }}
        className="animate-pop-in w-full max-w-[620px] rounded-2xl border flex flex-col overflow-visible"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <h2
              className="text-[15px] font-semibold flex items-center gap-1.5"
              style={{ color: 'var(--text-primary)' }}
            >
              {isReportMode && (
                <TriangleAlert className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />
              )}
              <span>{isReportMode ? `举报 No.${reportTargetId}` : '发新串'}</span>
            </h2>
            {isReportMode ? (
              <span
                className="h-7 px-2.5 rounded-lg border text-[12px] inline-flex items-center font-medium"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                值班室
              </span>
            ) : (
              <select
                value={fid}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setFid(next);
                  if (next !== DUTY_ROOM_FID) setReportReason('');
                }}
                className="h-7 px-2.5 rounded-lg border text-[12.5px] outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                {flatOptions.map((grp) => (
                  <optgroup key={grp.groupName} label={grp.groupName}>
                    {grp.items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭发新串窗口"
            title="关闭"
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean form body */}
        <div className="p-5 space-y-3">
          {/* Persistent inline error banner (#6) */}
          {inlineErr && (
            <div
              className="animate-pop-in px-3.5 py-2.5 rounded-xl border text-[12.5px] flex items-start justify-between gap-2.5"
              style={{
                backgroundColor: 'var(--danger-bg)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words select-text leading-relaxed">{inlineErr}</span>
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

          {/* Required report reason selector when posting to 值班室 (fid=18, #21) */}
          {isDutyRoom && (
            <div
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border flex-wrap"
              style={{
                borderColor: missingReportReason ? 'var(--danger)' : 'var(--border)',
                backgroundColor: missingReportReason ? 'var(--danger-bg)' : 'var(--bg-subtle)',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <label
                  htmlFor="fkd-report-reason"
                  className="text-[12.5px] font-medium shrink-0 flex items-center gap-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <TriangleAlert
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: missingReportReason ? 'var(--danger)' : 'var(--text-secondary)' }}
                  />
                  <span>举报理由</span>
                </label>
                <select
                  id="fkd-report-reason"
                  data-testid="report-reason-select"
                  value={reportReason}
                  onChange={(e) => {
                    setReportReason(e.target.value);
                    if (inlineErr) setInlineErr(null);
                  }}
                  className="h-7 px-2.5 rounded-md border text-[12.5px] outline-none cursor-pointer min-w-[148px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="">选择举报理由</option>
                  {reasonOptions.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>
              <span
                className="text-[11.5px] shrink-0"
                style={{ color: missingReportReason ? 'var(--danger)' : 'var(--text-muted)' }}
              >
                {missingReportReason ? '请发送前选择理由' : `发送时自动附加：举报理由:${reportReason}`}
              </span>
            </div>
          )}

          {/* Title input with live soft length counter (#6) */}
          <div className="space-y-1">
            <div
              className="w-full h-9 px-3 rounded-lg border flex items-center gap-2 transition-colors"
              style={{
                borderColor: titleInfo.warn ? '#d97706' : 'var(--border)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (inlineErr) setInlineErr(null);
                }}
                maxLength={100}
                placeholder="标题（选填，留空即无标题，建议 ≤ 15 字）"
                className="flex-1 bg-transparent outline-none text-[14px] font-medium min-w-0"
                style={{ color: 'var(--text-primary)' }}
              />
              {title.length > 0 && (
                <span
                  className="font-mono-num text-[11px] shrink-0 whitespace-nowrap"
                  style={{ color: titleInfo.warn ? 'var(--sage-text)' : 'var(--text-muted)' }}
                  title={`当前 ${titleInfo.chars} 个字符 / ${titleInfo.utf8Bytes} 字节（X岛后端标题限制较严）`}
                >
                  {titleInfo.chars}/{TITLE_SOFT_MAX_CHARS}
                </span>
              )}
            </div>
            {titleInfo.warn && (
              <div className="text-[11px] px-1" style={{ color: 'var(--sage-text)' }}>
                标题偏长（当前 {titleInfo.chars} 字 / {titleInfo.utf8Bytes} 字节），X岛服务端可能会提示“标题太长”并拒发，建议精简至 15 字以内。
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (inlineErr) setInlineErr(null);
            }}
            onPaste={(e) => {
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
            }}
            onKeyDown={(e) => {
              if (!e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            rows={7}
            maxLength={10000}
            placeholder={
              isReportMode
                ? `已预填被举报串号，请补充详细违规说明… 支持粘贴/拖入截图，${sendShortcut} 发送`
                : `写下想发的内容… 支持直接粘贴或拖入 1 张图片，${sendShortcut} 发送`
            }
            className="w-full p-3.5 rounded-lg border outline-none text-[14px] leading-relaxed resize-y min-h-[150px] max-h-[340px] select-text"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          />

          {/* Attached image preview */}
          {image && (
            <div
              className="flex items-center gap-3 p-2.5 rounded-lg border"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
            >
              <img
                src={image.previewUrl}
                alt="附图预览"
                className="w-16 h-16 rounded-md object-cover border shrink-0"
                style={{ borderColor: 'var(--border)' }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                  {image.name}
                </div>
                <div className="text-[11px] font-mono-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {formatFileSize(image.size)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWater((v) => !v)}
                className="h-7 px-2.5 rounded-lg border text-[11.5px] flex items-center gap-1 cursor-pointer shrink-0"
                style={{
                  borderColor: water ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: water ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: water ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                <Droplets className="w-3 h-3" />
                <span>{water ? '水印：开' : '水印：关'}</span>
              </button>
              <button
                type="button"
                onClick={() => setImage(null)}
                className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                style={{ color: 'var(--text-muted)' }}
                title="移除图片"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Optional collapsed advanced fields (Name / Email) */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1 text-[11.5px] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {showAdvanced ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>高级字段（名称 / E-mail，通常无需填写）</span>
            </button>
            {showAdvanced && (
              <div className="grid grid-cols-2 gap-2.5 mt-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  placeholder="名称（默认无名氏）"
                  className="h-8 px-2.5 rounded-lg border text-[12.5px] outline-none"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={100}
                  placeholder="E-mail（选填）"
                  className="h-8 px-2.5 rounded-lg border text-[12.5px] outline-none"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Footer action bar — popovers anchor to the full footer width so they never collapse (#5) */}
        <div
          className="relative px-5 py-3 border-t flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          {kaomojiOpen && (
            <div ref={kaomojiRef} className="absolute left-5 bottom-full mb-2 z-50">
              <KaomojiPicker
                list={kaomojiList}
                recent={recentKaomoji}
                widthClass="w-[412px] max-w-[calc(100vw-64px)]"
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
            <div ref={syntaxRef} className="absolute left-5 bottom-full mb-2 z-50">
              <SyntaxMenu
                onInsertGreenText={handleInsertGreenText}
                onInsertSpoiler={handleInsertSpoiler}
                onInsertRoll={handleInsertRoll}
                onInsertSingleRoll={handleInsertSingleRoll}
              />
            </div>
          )}

          {draftsOpen && (
            <div className="absolute left-5 bottom-full mb-2 z-50">
              <DraftsPicker
                open={draftsOpen}
                onClose={() => setDraftsOpen(false)}
                drafts={drafts}
                onDraftsChange={onDraftsChange}
                currentTitle={title}
                currentContent={content}
                currentImage={image}
                onApplyDraft={handleApplyDraft}
                onNotify={onNotify}
                align="left"
              />
            </div>
          )}

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Custom themed cookie dropdown (#4) */}
            <CookiePicker
              cookies={cookies}
              activeCookieId={activeCookieId}
              onSelect={onSelectCookie}
              onOpenManage={onOpenCookieModal}
              size="md"
              emptyLabel="先导入饼干"
            />

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleAttachFile(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title={`附加图片（每条限 1 张，也可直接 ${pasteShortcut} 粘贴）`}
              className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                borderColor: image ? 'var(--accent)' : 'var(--border)',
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
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{image ? '换图' : '附图'}</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setSyntaxOpen(false);
                setDraftsOpen(false);
                setKaomojiOpen((v) => !v);
              }}
              className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                borderColor: kaomojiOpen ? 'var(--accent)' : 'var(--border)',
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
              <Smile className="w-3.5 h-3.5" />
              <span>颜文字</span>
            </button>

            {/* "+" quick syntax button (#13, #23) */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setKaomojiOpen(false);
                setDraftsOpen(false);
                setSyntaxOpen((v) => !v);
              }}
              title="快捷语法：绿色字 / 黑幕 / Roll 点"
              className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors"
              style={{
                borderColor: syntaxOpen ? 'var(--accent)' : 'var(--border)',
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
              data-testid="modal-drafts-btn"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setKaomojiOpen(false);
                setSyntaxOpen(false);
                setDraftsOpen((v) => !v);
              }}
              title="草稿箱（保存/填入标题、正文与附件图片）"
              className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                borderColor: draftsOpen ? 'var(--accent)' : 'var(--border)',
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
              <span>草稿{drafts.length > 0 ? ` (${drafts.length})` : ''}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {content.length}/10000
            </span>
            <button
              type="button"
              data-testid="modal-submit-btn"
              onClick={() => void handleSubmit()}
              disabled={!canSend}
              className="h-8 px-4 rounded-lg text-[13px] font-medium flex items-center gap-1.5 transition-opacity hover:opacity-92 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                backgroundColor: isReportMode ? 'var(--danger)' : 'var(--accent)',
                color: isReportMode ? '#ffffff' : 'var(--accent-contrast)',
              }}
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{submitting ? '发送中...' : isReportMode ? '提交举报' : '发布新串'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
