import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface LightboxImage {
  fullUrl: string;
  thumbUrl?: string;
  name?: string;
}

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
  onNotify: (type: 'info' | 'success' | 'error', text: string) => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ image, onClose, onNotify }) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setLoaded(false);
    setCopied(false);
  }, [image?.fullUrl]);

  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setScale((s) => Math.min(5, Number((s + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        setScale((s) => Math.max(0.25, Number((s - 0.25).toFixed(2))));
      } else if (e.key === '0') {
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [image, onClose]);

  if (!image) return null;

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setScale((prev) => {
      const next = Math.min(5, Math.max(0.25, Number((prev + delta).toFixed(2))));
      if (next <= 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await window.fukongdao.app.saveImage(image.fullUrl, image.name);
      if (res.ok) {
        onNotify('success', res.notice ? `图片已保存。保存对话框：${res.notice}` : '图片已保存');
      } else if (res.canceled) {
        if (res.notice) onNotify('info', `保存对话框：${res.notice}`);
      } else {
        onNotify('error', res.error || '保存图片失败');
      }
    } finally {
      setSaving(false);
    }
  };

  const convertDataUrlToPng = (dataUrl: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = el.naturalWidth || el.width;
          canvas.height = el.naturalHeight || el.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('无法创建画布上下文'));
            return;
          }
          ctx.drawImage(el, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('转换图片格式失败'));
        }
      };
      el.onerror = () => reject(new Error('图片解码失败'));
      el.src = dataUrl;
    });

  const handleCopyImage = async () => {
    if (copying) return;
    setCopying(true);
    try {
      const res = await window.fukongdao.app.copyImage(image.fullUrl);
      if (res.ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
        onNotify('success', '图片已复制到剪贴板');
      } else if (res.needsCanvasConvert && res.dataUrl) {
        const pngDataUrl = await convertDataUrlToPng(res.dataUrl);
        const res2 = await window.fukongdao.app.copyImageDataUrl(pngDataUrl);
        if (res2.ok) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
          onNotify('success', '图片已复制到剪贴板');
        } else {
          onNotify('error', res2.error || '复制图片失败');
        }
      } else {
        onNotify('error', res.error || '复制图片失败');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '复制图片失败');
    } finally {
      setCopying(false);
    }
  };

  return (
    <div
      data-testid="image-lightbox"
      className="no-drag fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/82 backdrop-blur-xs select-none"
      onClick={onClose}
      onWheel={handleWheel}
      onMouseMove={(e) => {
        if (!dragging) return;
        setOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
      }}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => setDragging(false)}
    >
      {/* Top toolbar — explicit no-drag overrides underlying frameless TitleBar drag-region (#20) */}
      <div
        data-testid="lightbox-toolbar"
        className="no-drag absolute top-4 right-4 flex items-center gap-1 px-1.5 py-1.5 rounded-full bg-neutral-900/88 border border-white/15 text-white/90 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setScale((s) => Math.max(0.25, Number((s - 0.25).toFixed(2))))}
          title="缩小 (-)"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
        >
          <ZoomOut className="w-4 h-4 pointer-events-none" />
        </button>
        <span className="font-mono-num text-[11.5px] min-w-[44px] text-center pointer-events-none">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setScale((s) => Math.min(5, Number((s + 0.25).toFixed(2))))}
          title="放大 (+)"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
        >
          <ZoomIn className="w-4 h-4 pointer-events-none" />
        </button>
        <button
          type="button"
          onClick={() => {
            setScale(1);
            setOffset({ x: 0, y: 0 });
          }}
          title="重置大小 (0)"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 pointer-events-none" />
        </button>
        <div className="w-px h-4 bg-white/20 mx-0.5" />
        <button
          type="button"
          data-testid="lightbox-copy"
          onClick={() => void handleCopyImage()}
          disabled={copying}
          title="复制到剪贴板"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer disabled:opacity-50"
          style={{ color: copied ? '#4ade80' : undefined }}
        >
          {copying ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin pointer-events-none" />
          ) : copied ? (
            <Check className="w-4 h-4 pointer-events-none" />
          ) : (
            <Copy className="w-3.5 h-3.5 pointer-events-none" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          title="保存原图"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin pointer-events-none" />
          ) : (
            <Download className="w-4 h-4 pointer-events-none" />
          )}
        </button>
        <button
          type="button"
          onClick={() => window.fukongdao?.app.openExternal(image.fullUrl)}
          title="在浏览器打开原图"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 pointer-events-none" />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="关闭 (Esc)"
          className="no-drag w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/20 cursor-pointer"
        >
          <X className="w-4 h-4 pointer-events-none" />
        </button>
      </div>

      {!loaded && (
        <div className="absolute flex items-center gap-2 text-white/80 text-[13px] pointer-events-none">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载原图中...</span>
        </div>
      )}

      <img
        src={image.fullUrl}
        alt={image.name || '原图'}
        draggable={false}
        onLoad={() => setLoaded(true)}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (scale !== 1) {
            setScale(1);
            setOffset({ x: 0, y: 0 });
          } else {
            setScale(2);
          }
        }}
        onMouseDown={(e) => {
          if (scale <= 1) return;
          e.preventDefault();
          setDragging(true);
          setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
        }}
        className="max-w-[92vw] max-h-[88vh] object-contain rounded-md shadow-2xl"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transition: dragging ? 'none' : 'transform 0.12s ease-out',
          cursor: scale > 1 ? (dragging ? 'grabbing' : 'grab') : 'zoom-in',
          opacity: loaded ? 1 : 0.25,
        }}
      />

      {image.name && (
        <div className="absolute bottom-3 px-3 py-1 rounded-full bg-black/55 text-white/75 text-[11.5px] font-mono-num">
          {image.name} · 滚轮缩放 · 双击切换 2x
        </div>
      )}
    </div>
  );
};
