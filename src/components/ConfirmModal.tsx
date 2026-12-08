import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmDialogConfig {
  title: string;
  description: string;
  highlight?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface ConfirmModalProps {
  config: ConfirmDialogConfig | null;
  onClose: () => void;
}

/**
 * Theme-consistent confirmation modal (#14).
 * Intentionally does NOT close when clicking backdrop or pressing Esc (#3).
 */
export const ConfirmModal: React.FC<ConfirmModalProps> = ({ config, onClose }) => {
  if (!config) return null;

  return (
    <div className="no-drag fixed inset-0 z-[115] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className="animate-pop-in w-full max-w-[400px] rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle
              className="w-4 h-4 shrink-0"
              style={{ color: config.danger ? 'var(--danger)' : 'var(--accent)' }}
            />
            <h3 className="text-[14px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {config.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-4 space-y-2.5">
          {config.highlight && (
            <div
              className="inline-flex items-center px-2.5 py-1 rounded-lg font-mono-num text-[13px] font-semibold"
              style={{
                backgroundColor: config.danger ? 'var(--danger-bg)' : 'var(--bg-subtle)',
                color: config.danger ? 'var(--danger)' : 'var(--text-primary)',
              }}
            >
              {config.highlight}
            </div>
          )}
          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {config.description}
          </p>
        </div>

        <div
          className="px-4 py-3 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg border text-[12.5px] font-medium transition-colors cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface)')}
          >
            {config.cancelLabel || '取消'}
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = config.onConfirm;
              onClose();
              fn();
            }}
            className="h-8 px-3.5 rounded-lg text-[12.5px] font-medium transition-opacity hover:opacity-92 cursor-pointer"
            style={{
              backgroundColor: config.danger ? 'var(--danger)' : 'var(--accent)',
              color: '#ffffff',
            }}
          >
            {config.confirmLabel || '确认'}
          </button>
        </div>
      </div>
    </div>
  );
};
