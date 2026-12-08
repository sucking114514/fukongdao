import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Clock,
  Cookie,
  History,
  MessageSquareText,
  Settings,
} from 'lucide-react';
import type { ForumGroup, NavTarget, TimelineItem } from '../types/nmb';
import { getForumDisplayName } from '../utils/format';
import { DUTY_ROOM_FID } from './NewThreadModal';

interface SidebarProps {
  collapsed: boolean;
  timelines: TimelineItem[];
  forumGroups: ForumGroup[];
  blockedForums: number[];
  onBlockForum: (fid: number, label: string) => void;
  expandedGroups: string[];
  onToggleGroup: (groupId: string) => void;
  activeNav: NavTarget;
  onSelectNav: (nav: NavTarget) => void;
  unreadFeedCount: number;
  onOpenCookies: () => void;
  onOpenSettings: () => void;
  loadingMeta: boolean;
}

interface ForumContextMenuState {
  fid: number;
  label: string;
  x: number;
  y: number;
}

/**
 * Left narrow forum rail (#9, #10, #12).
 * - "我的订阅" displays a crisp red dot ONLY when subscribed threads have unread updates (#10).
 * - Unified "我的发言" entry housing "我发的串" & "我的评论" tabs (#9).
 * - Bottom cookie button always reads "饼干管理" with NO count badge (#12).
 */
export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  timelines,
  forumGroups,
  blockedForums,
  onBlockForum,
  expandedGroups,
  onToggleGroup,
  activeNav,
  onSelectNav,
  unreadFeedCount,
  onOpenCookies,
  onOpenSettings,
  loadingMeta,
}) => {
  const [ctxMenu, setCtxMenu] = useState<ForumContextMenuState | null>(null);
  const ctxRef = useRef<HTMLDivElement>(null);

  const blockedSet = useMemo(() => new Set(blockedForums.map((n) => Number(n))), [blockedForums]);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onDown = (e: MouseEvent) => {
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [ctxMenu]);

  if (collapsed) {
    return null;
  }

  const isGroupOpen = (id: string) => expandedGroups.includes(id);

  const handleForumContextMenu = (e: React.MouseEvent, fid: number, label: string) => {
    if (fid === DUTY_ROOM_FID) return; // keep 值班室 accessible for reporting (#21)
    e.preventDefault();
    e.stopPropagation();
    const menuW = 148;
    const menuH = 44;
    const x = Math.min(Math.max(8, e.clientX), Math.max(8, window.innerWidth - menuW - 8));
    const y = Math.min(Math.max(8, e.clientY), Math.max(8, window.innerHeight - menuH - 8));
    setCtxMenu({ fid, label, x, y });
  };

  return (
    <aside
      className="w-[216px] shrink-0 h-full flex flex-col select-none"
      style={{
        backgroundColor: 'var(--bg-rail)',
      }}
    >
      {/* Scrollable forum groups */}
      <nav
        className="flex-1 overflow-y-auto px-2 py-2 space-y-1"
        onScroll={() => {
          if (ctxMenu) setCtxMenu(null);
        }}
      >
        {/* Timeline group */}
        <div>
          <button
            type="button"
            onClick={() => onToggleGroup('__timeline__')}
            className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] font-semibold tracking-wide transition-colors cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            {isGroupOpen('__timeline__') ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
            )}
            <Clock className="w-3.5 h-3.5 shrink-0 opacity-80" />
            <span className="truncate">时间线</span>
          </button>

          {isGroupOpen('__timeline__') && (
            <div className="mt-0.5 space-y-0.5 pl-2">
              {timelines.map((tl) => {
                const label = tl.display_name || tl.name;
                const active = activeNav.kind === 'timeline' && activeNav.id === tl.id;
                return (
                  <button
                    key={tl.id}
                    type="button"
                    onClick={() =>
                      onSelectNav({
                        kind: 'timeline',
                        id: tl.id,
                        name: label,
                        notice: tl.notice,
                        maxPage: tl.max_page,
                      })
                    }
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                      fontWeight: active ? 600 : 400,
                    }}
                    onMouseEnter={(e) => {
                      if (!active) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--border-strong)',
                      }}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="my-1.5 mx-2 border-t" style={{ borderColor: 'var(--border)' }} />

        {loadingMeta && forumGroups.length === 0 && (
          <div className="px-2.5 py-3 space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-6 rounded-md animate-pulse"
                style={{ backgroundColor: 'var(--bg-hover)' }}
              />
            ))}
          </div>
        )}

        {/* Forum groups (hides blocked forums, supports right-click quick block #17) */}
        {forumGroups.map((group) => {
          const forums = (group.forums || []).filter(
            (f) => Number(f.id) > 0 && !blockedSet.has(Number(f.id)),
          );
          if (forums.length === 0) return null;
          const open = isGroupOpen(group.id);
          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => onToggleGroup(group.id)}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12px] font-semibold tracking-wide transition-colors cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {open ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  )}
                  <span className="truncate">{group.name}</span>
                </span>
                <span
                  className="text-[10.5px] font-mono-num opacity-60"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {forums.length}
                </span>
              </button>

              {open && (
                <div className="mt-0.5 space-y-0.5 pl-2">
                  {forums.map((forum) => {
                    const fid = Number(forum.id);
                    const label = getForumDisplayName(forum.name, forum.showName);
                    const active = activeNav.kind === 'forum' && activeNav.id === fid;
                    return (
                      <button
                        key={forum.id}
                        type="button"
                        data-testid={`sidebar-forum-${fid}`}
                        onClick={() =>
                          onSelectNav({
                            kind: 'forum',
                            id: fid,
                            name: label,
                            msg: forum.msg,
                          })
                        }
                        onContextMenu={(e) => handleForumContextMenu(e, fid, label)}
                        title={fid === DUTY_ROOM_FID ? label : `${label}（右键可屏蔽板块）`}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                          color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                          fontWeight: active ? 600 : 400,
                        }}
                        onMouseEnter={(e) => {
                          if (!active) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                        }}
                        onMouseLeave={(e) => {
                          if (!active) e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom fixed utilities */}
      <div
        className="shrink-0 border-t p-2 space-y-0.5"
        style={{ borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => onSelectNav({ kind: 'feed', name: '我的订阅' })}
          title={unreadFeedCount > 0 ? `我的订阅（${unreadFeedCount} 个串有新更新）` : '我的订阅'}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors cursor-pointer"
          style={{
            backgroundColor: activeNav.kind === 'feed' ? 'var(--bg-active)' : 'transparent',
            color: activeNav.kind === 'feed' ? 'var(--accent-text)' : 'var(--text-secondary)',
            fontWeight: activeNav.kind === 'feed' ? 600 : 500,
          }}
          onMouseEnter={(e) => {
            if (activeNav.kind !== 'feed') e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
          }}
          onMouseLeave={(e) => {
            if (activeNav.kind !== 'feed') e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Bookmark className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">我的订阅</span>
          </span>
          {unreadFeedCount > 0 && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: '#ef4444' }}
              aria-label={`${unreadFeedCount} 个订阅串有更新`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectNav({ kind: 'myposts', name: '我的发言' })}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors cursor-pointer"
          style={{
            backgroundColor: activeNav.kind === 'myposts' ? 'var(--bg-active)' : 'transparent',
            color: activeNav.kind === 'myposts' ? 'var(--accent-text)' : 'var(--text-secondary)',
            fontWeight: activeNav.kind === 'myposts' ? 600 : 500,
          }}
          onMouseEnter={(e) => {
            if (activeNav.kind !== 'myposts') e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
          }}
          onMouseLeave={(e) => {
            if (activeNav.kind !== 'myposts') e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
          <span>我的发言</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectNav({ kind: 'history', name: '浏览历史' })}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors cursor-pointer"
          style={{
            backgroundColor: activeNav.kind === 'history' ? 'var(--bg-active)' : 'transparent',
            color: activeNav.kind === 'history' ? 'var(--accent-text)' : 'var(--text-secondary)',
            fontWeight: activeNav.kind === 'history' ? 600 : 500,
          }}
          onMouseEnter={(e) => {
            if (activeNav.kind !== 'history') e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
          }}
          onMouseLeave={(e) => {
            if (activeNav.kind !== 'history') e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          <span>浏览历史</span>
        </button>

        <div className="my-1 mx-1 border-t" style={{ borderColor: 'var(--border)' }} />

        {/* Fixed "饼干管理" entry with NO numeric unread-like circle badge (#12) */}
        <button
          type="button"
          onClick={onOpenCookies}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <Cookie className="w-3.5 h-3.5 shrink-0" />
          <span>饼干管理</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <Settings className="w-3.5 h-3.5 shrink-0" />
          <span>外观与设置</span>
        </button>
      </div>

      {/* Right-click context menu for blocking a forum (#17) */}
      {ctxMenu && (
        <div
          ref={ctxRef}
          data-testid="sidebar-forum-ctx-menu"
          className="no-drag animate-pop-in fixed z-[110] min-w-[144px] rounded-xl border p-1"
          style={{
            left: ctxMenu.x,
            top: ctxMenu.y,
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <button
            type="button"
            data-testid="sidebar-ctx-block-forum"
            onClick={() => {
              const target = ctxMenu;
              setCtxMenu(null);
              onBlockForum(target.fid, target.label);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-left transition-colors cursor-pointer"
            style={{ color: 'var(--danger)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--danger-bg)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <Ban className="w-3.5 h-3.5 shrink-0" />
            <span>屏蔽板块</span>
          </button>
        </div>
      )}
    </aside>
  );
};
