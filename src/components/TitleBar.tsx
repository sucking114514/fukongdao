import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Minus,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  Square,
  Sun,
  X,
} from 'lucide-react';
import type { AgentBridgeStatus, ThemeMode } from '../types/nmb';
import appIconUrl from '../assets/app-icon.png';

interface TitleBarProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  activeTitle: string;
  agentStatus: AgentBridgeStatus | null;
  onClickAgentBadge: () => void;
}

const THEME_OPTIONS: { id: ThemeMode; label: string; swatch: string; icon?: React.ReactNode }[] = [
  { id: 'light', label: '浅色', swatch: '#ffffff', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'dark', label: '深色', swatch: '#1c2029', icon: <Moon className="w-3.5 h-3.5" /> },
  {
    id: 'system',
    label: '跟随系统',
    swatch: 'linear-gradient(135deg, #ffffff 50%, #1c2029 50%)',
    icon: <Monitor className="w-3.5 h-3.5" />,
  },
  { id: 'green', label: '豆沙绿（护眼）', swatch: '#d8ead9' },
  { id: 'sepia', label: '暖米黄（纸感）', swatch: '#f3ead6' },
];

export const TitleBar: React.FC<TitleBarProps> = ({
  theme,
  onChangeTheme,
  sidebarCollapsed,
  onToggleSidebar,
  activeTitle,
  agentStatus,
  onClickAgentBadge,
}) => {
  const isMac = window.fukongdao?.platform === 'darwin';
  const [maximized, setMaximized] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMac) return;
    window.fukongdao?.window.isMaximized().then(setMaximized).catch(() => {});
    const off = window.fukongdao?.window.onMaximizedChange(setMaximized);
    return () => off?.();
  }, [isMac]);

  useEffect(() => {
    if (!themeOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [themeOpen]);

  return (
    <header
      className={`drag-region h-10 shrink-0 flex items-center justify-between ${isMac ? 'pl-[76px] pr-2.5' : 'px-2.5'} select-none`}
      style={{
        backgroundColor: 'var(--bg-rail)',
      }}
    >
      {/* Left: Brand + Sidebar toggle */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? '展开板块栏' : '收起板块栏'}
          className="no-drag w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 pl-1 pr-2 min-w-0">
          <img
            src={appIconUrl}
            alt=""
            width={20}
            height={20}
            draggable={false}
            aria-hidden="true"
            className="w-5 h-5 shrink-0 select-none"
          />
          <span
            className="text-[13px] font-semibold tracking-tight whitespace-nowrap"
            style={{ color: 'var(--text-primary)' }}
          >
            浮空岛
          </span>
          {activeTitle && (
            <>
              <span style={{ color: 'var(--border-strong)' }}>/</span>
              <span
                className="text-[12.5px] truncate max-w-[260px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {activeTitle}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Right: Optional Agent Bridge indicator + Quick theme switcher + Window controls */}
      <div className="flex items-center gap-0.5 no-drag">
        {agentStatus?.running && (
          <button
            type="button"
            onClick={onClickAgentBadge}
            title={`本地 Agent 控制接口运行中：http://127.0.0.1:${agentStatus.port}（点击管理或关闭）`}
            className="h-6 px-2 mr-1 rounded-full flex items-center gap-1.5 text-[11px] font-mono-num transition-opacity hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: 'var(--success-bg)',
              color: 'var(--success)',
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--success)' }} />
            <Bot className="w-3 h-3" />
            <span>API</span>
          </button>
        )}

        <div className="relative mr-1" ref={menuRef}>
          <button
            type="button"
            onClick={() => setThemeOpen((v) => !v)}
            title="切换外观主题"
            className="h-7 px-2 rounded-md flex items-center gap-1.5 text-[12px] transition-colors cursor-pointer"
            style={{
              color: 'var(--text-secondary)',
              backgroundColor: themeOpen ? 'var(--bg-hover)' : 'transparent',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => {
              if (!themeOpen) e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {THEME_OPTIONS.find((t) => t.id === theme)?.label.split('（')[0] ?? '主题'}
            </span>
          </button>

          {themeOpen && (
            <div
              className="animate-pop-in absolute right-0 top-8 w-44 rounded-xl border p-1.5 z-50"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <div
                className="px-2 py-1 text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                界面主题
              </div>
              {THEME_OPTIONS.map((opt) => {
                const active = opt.id === theme;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeTheme(opt.id);
                      setThemeOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[12.5px] text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                    onMouseEnter={(e) => {
                      if (!active) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <span
                      className="w-4 h-4 rounded-full border shrink-0"
                      style={{
                        background: opt.swatch,
                        borderColor: 'var(--border-strong)',
                      }}
                    />
                    <span className="flex-1 truncate">{opt.label}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!isMac && (
          <>
            <button
              type="button"
              onClick={() => window.fukongdao?.window.minimize()}
              aria-label="最小化"
              className="w-9 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => window.fukongdao?.window.toggleMaximize().then(setMaximized)}
              aria-label={maximized ? '还原' : '最大化'}
              className="w-9 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              {maximized ? <Copy className="w-3 h-3 rotate-90" /> : <Square className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={() => window.fukongdao?.window.close()}
              aria-label="关闭"
              className="w-9 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#e81123';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = 'var(--text-secondary)';
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </header>
  );
};
