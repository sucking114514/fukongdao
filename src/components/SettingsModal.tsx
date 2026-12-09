import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  X,
} from 'lucide-react';
import type {
  AgentBridgeStatus,
  AppSettings,
  FeedWatchMode,
  FontSizeMode,
  ForumGroup,
  ThemeMode,
} from '../types/nmb';
import { getForumDisplayName } from '../utils/format';
import { DUTY_ROOM_FID } from './NewThreadModal';

interface SettingsModalProps {
  open: boolean;
  defaultOpenAdvanced?: boolean;
  settings: AppSettings;
  forumGroups: ForumGroup[];
  feedUuid: string;
  agentStatus: AgentBridgeStatus | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRotateAgentToken: () => Promise<void>;
  onUpdateFeedUuid: (uuid: string) => Promise<void>;
  onNotify: (type: 'info' | 'success' | 'error', text: string) => void;
  onClose: () => void;
}

const THEMES: {
  id: ThemeMode;
  name: string;
  desc: string;
  rail: string;
  canvas: string;
  card: string;
  accent: string;
}[] = [
  { id: 'light', name: '浅色', desc: '清澈现代', rail: '#f3f4f7', canvas: '#f8f9fb', card: '#ffffff', accent: '#2563eb' },
  { id: 'dark', name: '深色', desc: '静谧低眩光', rail: '#111318', canvas: '#161920', card: '#1c2029', accent: '#5b9bff' },
  { id: 'system', name: '跟随系统', desc: '自动切换浅/深', rail: '#d7dbe2', canvas: '#8d96a6', card: '#ffffff', accent: '#3b82f6' },
  { id: 'green', name: '豆沙绿', desc: '护眼阅读', rail: '#d8e6d9', canvas: '#e2eee3', card: '#ebf4ec', accent: '#27734b' },
  { id: 'sepia', name: '暖米黄', desc: '纸感书页', rail: '#eae1ce', canvas: '#f2ebda', card: '#faf5e9', accent: '#a65b1c' },
];

const FONT_SIZES: { id: FontSizeMode; label: string }[] = [
  { id: 'sm', label: '紧凑' },
  { id: 'md', label: '标准' },
  { id: 'lg', label: '宽松大图文' },
];

const FEED_INTERVAL_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: '关闭自动检查' },
  { value: 5, label: '每 5 分钟' },
  { value: 10, label: '每 10 分钟' },
  { value: 15, label: '每 15 分钟（推荐）' },
  { value: 30, label: '每 30 分钟' },
  { value: 60, label: '每 60 分钟' },
];

/**
 * Settings modal (#2, #3, #8, #10, #11).
 * - Closes ONLY when clicking top-right × (#3).
 * - Replaces literal backticks with <code> (#2).
 * - Collapses endpoint URLs & local Agent bridge under "高级选项" by default (#8).
 */
export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  defaultOpenAdvanced = false,
  settings,
  forumGroups,
  feedUuid,
  agentStatus,
  onUpdateSettings,
  onRotateAgentToken,
  onUpdateFeedUuid,
  onNotify,
  onClose,
}) => {
  const isMac = window.fukongdao?.platform === 'darwin';
  const [uuidDraft, setUuidDraft] = useState(feedUuid);
  const [apiDraft, setApiDraft] = useState(settings.apiBase);
  const [webDraft, setWebDraft] = useState(settings.webBase);
  const [portDraft, setPortDraft] = useState(String(settings.agentBridgePort || 17865));
  const [cookieBlockInput, setCookieBlockInput] = useState('');
  const [kwBlockInput, setKwBlockInput] = useState('');
  const [forumBlockSelect, setForumBlockSelect] = useState('');
  const [imageDirInfo, setImageDirInfo] = useState<{
    currentDir: string;
    defaultDir: string;
    isDefault: boolean;
  } | null>(null);
  const [pickingDir, setPickingDir] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [showToken, setShowToken] = useState(false);

  const forumLabelMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of forumGroups) {
      for (const f of g.forums || []) {
        const id = Number(f.id);
        if (id > 0) map.set(id, getForumDisplayName(f.name, f.showName));
      }
    }
    return map;
  }, [forumGroups]);

  const blockableForumGroups = useMemo(() => {
    const blockedSet = new Set((settings.blockedForums || []).map((n) => Number(n)));
    return forumGroups
      .map((g) => ({
        groupName: g.name,
        items: (g.forums || [])
          .filter((f) => {
            const id = Number(f.id);
            return id > 0 && id !== DUTY_ROOM_FID && !blockedSet.has(id);
          })
          .map((f) => ({ id: Number(f.id), label: getForumDisplayName(f.name, f.showName) })),
      }))
      .filter((g) => g.items.length > 0);
  }, [forumGroups, settings.blockedForums]);

  useEffect(() => {
    if (open) {
      setUuidDraft(feedUuid);
      setApiDraft(settings.apiBase);
      setWebDraft(settings.webBase);
      setPortDraft(String(settings.agentBridgePort || 17865));
      setAdvancedOpen(defaultOpenAdvanced);
      setShowToken(false);
      window.fukongdao?.app
        .getImageSaveDir()
        .then(setImageDirInfo)
        .catch(() => {});
    }
  }, [
    open,
    defaultOpenAdvanced,
    feedUuid,
    settings.apiBase,
    settings.webBase,
    settings.agentBridgePort,
    settings.imageSaveDir,
  ]);

  if (!open) return null;

  const addBlockedCookie = () => {
    const val = cookieBlockInput.trim();
    if (!val) return;
    if (!settings.blockedCookies.includes(val)) {
      onUpdateSettings({ blockedCookies: [...settings.blockedCookies, val] });
    }
    setCookieBlockInput('');
  };

  const addBlockedKeyword = () => {
    const val = kwBlockInput.trim();
    if (!val) return;
    if (!settings.blockedKeywords.includes(val)) {
      onUpdateSettings({ blockedKeywords: [...settings.blockedKeywords, val] });
    }
    setKwBlockInput('');
  };

  const addBlockedForum = () => {
    const fid = Number(forumBlockSelect);
    if (!Number.isFinite(fid) || fid <= 0 || fid === DUTY_ROOM_FID) return;
    const prev = settings.blockedForums || [];
    if (!prev.includes(fid)) {
      onUpdateSettings({ blockedForums: [...prev, fid] });
      const label = forumLabelMap.get(fid) || `版块 #${fid}`;
      onNotify('info', `已屏蔽「${label}」`);
    }
    setForumBlockSelect('');
  };

  const handlePickImageSaveDir = async () => {
    if (pickingDir) return;
    setPickingDir(true);
    try {
      const res = await window.fukongdao.app.pickImageSaveDir();
      if (res.ok && res.dir) {
        onUpdateSettings({ imageSaveDir: res.isDefault ? '' : res.dir });
        const refreshed = await window.fukongdao.app.getImageSaveDir();
        setImageDirInfo(refreshed);
        onNotify('success', `图片保存位置已更新为：${res.dir}`);
      } else if (res.error) {
        onNotify('error', res.error);
      }
    } finally {
      setPickingDir(false);
    }
  };

  const handleResetImageSaveDir = async () => {
    onUpdateSettings({ imageSaveDir: '' });
    const refreshed = await window.fukongdao.app.getImageSaveDir().catch(() => null);
    if (refreshed) {
      setImageDirInfo({
        currentDir: refreshed.defaultDir,
        defaultDir: refreshed.defaultDir,
        isDefault: true,
      });
    }
    onNotify('info', '已恢复默认图片保存位置');
  };

  const handleOpenImageSaveDir = async () => {
    const res = await window.fukongdao.app.openFolder(imageDirInfo?.currentDir);
    if (!res.ok) {
      onNotify('error', res.error || '打开目录失败');
    } else if (res.notice) {
      onNotify('info', res.notice);
    }
  };

  const commitPort = () => {
    const num = Number.parseInt(portDraft, 10);
    if (Number.isInteger(num) && num >= 1024 && num <= 65535) {
      if (num !== settings.agentBridgePort) {
        onUpdateSettings({ agentBridgePort: num });
      }
    } else {
      setPortDraft(String(settings.agentBridgePort || 17865));
      onNotify('error', '端口范围需在 1024 ~ 65535 之间');
    }
  };

  return (
    <div
      data-testid="settings-modal"
      className="no-drag fixed inset-0 z-[95] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
    >
      <div
        className="animate-pop-in w-full max-w-[590px] max-h-[86vh] rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              外观与设置
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            title="关闭"
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Theme gallery */}
          <section>
            <h3 className="text-[12.5px] font-semibold mb-2.5" style={{ color: 'var(--text-secondary)' }}>
              主题与阅读背景色
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {THEMES.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t.id })}
                    className="rounded-xl border p-2 text-left transition-all cursor-pointer relative"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      boxShadow: active ? '0 0 0 1px var(--accent)' : 'none',
                    }}
                  >
                    <div
                      className="h-11 rounded-lg overflow-hidden border flex mb-1.5"
                      style={{ borderColor: 'rgba(128,128,128,0.22)' }}
                    >
                      <div className="w-1/4 h-full" style={{ backgroundColor: t.rail }} />
                      <div
                        className="flex-1 h-full p-1 flex flex-col gap-1"
                        style={{
                          background:
                            t.id === 'system'
                              ? 'linear-gradient(135deg, #f8f9fb 50%, #161920 50%)'
                              : t.canvas,
                        }}
                      >
                        <div className="h-2.5 rounded-xs" style={{ backgroundColor: t.card }} />
                        <div className="h-1.5 w-2/3 rounded-xs" style={{ backgroundColor: t.accent, opacity: 0.8 }} />
                      </div>
                    </div>
                    <div
                      className="text-[12px] font-semibold flex items-center justify-between"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <span>{t.name}</span>
                      {active && <Check className="w-3 h-3" style={{ color: 'var(--accent)' }} />}
                    </div>
                    <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {t.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Reading font size & toggles */}
          <section className="space-y-3">
            <h3 className="text-[12.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              阅读与发帖偏好
            </h3>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px]" style={{ color: 'var(--text-primary)' }}>正文字号</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  同时应用于串列表与右侧看串分栏
                </div>
              </div>
              <div
                className="flex rounded-lg p-0.5 border"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {FONT_SIZES.map((fs) => {
                  const active = settings.fontSize === fs.id;
                  return (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => onUpdateSettings({ fontSize: fs.id })}
                      className="px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                        boxShadow: active ? 'var(--shadow-sm)' : 'none',
                      }}
                    >
                      {fs.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-[13px]" style={{ color: 'var(--text-primary)' }}>隐藏官方 Tips 提示楼</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  过滤串内自动插入的{' '}
                  <code
                    className="font-mono-num text-[11px] px-1 py-[1px] rounded"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                  >
                    No.9999999
                  </code>{' '}
                  提示条目
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.hideTips}
                onChange={(e) => onUpdateSettings({ hideTips: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-[13px]" style={{ color: 'var(--text-primary)' }}>上传图片默认勾选水印</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  发串或回帖时仍可单次切换
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.defaultWatermark}
                onChange={(e) => onUpdateSettings({ defaultWatermark: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>

            {/* Image save directory setting (#18) */}
            <div className="pt-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13px] flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <span>图片保存位置</span>
                  {imageDirInfo?.isDefault && (
                    <span
                      className="text-[10.5px] px-1.5 py-[1px] rounded-md"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                    >
                      默认
                    </span>
                  )}
                </div>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  默认位于{isMac ? '图片目录内的 FuKongDao 文件夹' : '安装目录内的 saved-images 文件夹'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div
                  data-testid="settings-img-dir-path"
                  title={imageDirInfo?.currentDir || ''}
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border font-mono-num text-[12px] flex items-center truncate select-text"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {imageDirInfo?.currentDir || '加载中...'}
                </div>
                <button
                  type="button"
                  data-testid="settings-pick-img-dir"
                  disabled={pickingDir}
                  onClick={() => void handlePickImageSaveDir()}
                  className="h-8 px-2.5 rounded-lg text-[12px] font-medium shrink-0 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  修改
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenImageSaveDir()}
                  title={`在${isMac ? '访达' : '资源管理器'}中打开该文件夹`}
                  className="h-8 px-2 rounded-lg border text-[12px] flex items-center gap-1 shrink-0 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>打开</span>
                </button>
                {imageDirInfo && !imageDirInfo.isDefault && (
                  <button
                    type="button"
                    data-testid="settings-reset-img-dir"
                    onClick={() => void handleResetImageSaveDir()}
                    title={`恢复默认路径：${imageDirInfo.defaultDir}`}
                    className="h-8 px-2 rounded-lg border text-[12px] flex items-center gap-1 shrink-0 cursor-pointer"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>默认</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Feed UUID & Auto-update checker (#10) */}
          <section className="space-y-3">
            <h3 className="text-[12.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              我的订阅与自动检查更新
            </h3>

            <div className="space-y-1.5">
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                云端订阅 ID（UUID）— 可填入霞岛/蓝岛同款 ID 互通
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={uuidDraft}
                  onChange={(e) => setUuidDraft(e.target.value)}
                  className="flex-1 h-8 px-2.5 rounded-lg border font-mono-num text-[12.5px] outline-none"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    window.fukongdao?.app.copyText(feedUuid);
                    onNotify('success', '已复制订阅 ID');
                  }}
                  className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void onUpdateFeedUuid(uuidDraft).then(() => onNotify('success', '订阅 ID 已更新'));
                  }}
                  disabled={uuidDraft.trim() === feedUuid}
                  className="h-8 px-3 rounded-lg text-[12px] font-medium cursor-pointer disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
                >
                  保存
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px]" style={{ color: 'var(--text-primary)' }}>定时检查间隔</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  低速串行排队（每串间隔 ≥ 1.6 秒、遇限流自动退避），有更新时显示小红点
                </div>
              </div>
              <select
                value={settings.feedCheckIntervalMin}
                onChange={(e) => onUpdateSettings({ feedCheckIntervalMin: Number(e.target.value) })}
                className="h-8 px-2.5 rounded-lg border text-[12px] outline-none cursor-pointer shrink-0"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {FEED_INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px]" style={{ color: 'var(--text-primary)' }}>新订阅默认提醒范围</div>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  在「我的订阅」列表中仍可为每个串单独切换
                </div>
              </div>
              <div
                className="flex rounded-lg p-0.5 border shrink-0"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {(
                  [
                    { id: 'all', label: '所有人更新' },
                    { id: 'po', label: '只看PO更新' },
                  ] as { id: FeedWatchMode; label: string }[]
                ).map((m) => {
                  const active = settings.feedDefaultWatchMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ feedDefaultWatchMode: m.id })}
                      className="px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                        boxShadow: active ? 'var(--shadow-sm)' : 'none',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Blocklists */}
          <section className="space-y-3">
            <h3 className="text-[12.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              本地屏蔽过滤
            </h3>

            {/* Blocked forums (#17) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>屏蔽板块</div>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  也可在左侧板块栏右键直接屏蔽
                </span>
              </div>
              <div className="flex gap-2">
                <select
                  data-testid="settings-block-forum-select"
                  value={forumBlockSelect}
                  onChange={(e) => setForumBlockSelect(e.target.value)}
                  className="flex-1 h-8 px-2.5 rounded-lg border text-[12.5px] outline-none cursor-pointer"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="">选择要屏蔽的板块…</option>
                  {blockableForumGroups.map((grp) => (
                    <optgroup key={grp.groupName} label={grp.groupName}>
                      {grp.items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="settings-block-forum-add"
                  disabled={!forumBlockSelect}
                  onClick={addBlockedForum}
                  className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>屏蔽</span>
                </button>
              </div>
              {(settings.blockedForums || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(settings.blockedForums || []).map((fid) => {
                    const label = forumLabelMap.get(fid) || `版块 #${fid}`;
                    return (
                      <span
                        key={fid}
                        data-testid={`settings-blocked-forum-${fid}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px]"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                      >
                        {label}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              blockedForums: (settings.blockedForums || []).filter((x) => x !== fid),
                            })
                          }
                          title={`解除屏蔽「${label}」`}
                          className="hover:opacity-70 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>屏蔽饼干 ID</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cookieBlockInput}
                  onChange={(e) => setCookieBlockInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addBlockedCookie()}
                  placeholder="输入要屏蔽的饼干（如 LcVJszr）"
                  className="flex-1 h-8 px-2.5 rounded-lg border text-[12.5px] font-mono-num outline-none"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={addBlockedCookie}
                  className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>添加</span>
                </button>
              </div>
              {settings.blockedCookies.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {settings.blockedCookies.map((c) => (
                    <span
                      key={c}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono-num"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {c}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            blockedCookies: settings.blockedCookies.filter((x) => x !== c),
                          })
                        }
                        title={`解除屏蔽 ${c}`}
                        className="hover:opacity-70 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>屏蔽关键词</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={kwBlockInput}
                  onChange={(e) => setKwBlockInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addBlockedKeyword()}
                  placeholder="输入要屏蔽的关键词"
                  className="flex-1 h-8 px-2.5 rounded-lg border text-[12.5px] outline-none"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={addBlockedKeyword}
                  className="h-8 px-2.5 rounded-lg border text-[12px] flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>添加</span>
                </button>
              </div>
              {settings.blockedKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {settings.blockedKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px]"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {kw}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            blockedKeywords: settings.blockedKeywords.filter((x) => x !== kw),
                          })
                        }
                        className="hover:opacity-70 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Collapsed by default: Advanced (Endpoint URLs & Local Agent Bridge, #8 & #11) */}
          <section className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="w-full flex items-center justify-between py-1.5 text-[12.5px] font-medium cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <span className="inline-flex items-center gap-1.5">
                {advancedOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <span>高级选项（接口线路与本地 Agent 控制接口）</span>
              </span>
              {agentStatus?.running && (
                <span
                  className="text-[10.5px] px-2 py-[1px] rounded-full font-mono-num"
                  style={{ backgroundColor: 'var(--success-bg)', color: 'var(--success)' }}
                >
                  Agent :{agentStatus.port}
                </span>
              )}
            </button>

            {advancedOpen && (
              <div className="mt-3 space-y-4">
                {/* Local Agent Bridge (#11) */}
                <div
                  className="rounded-xl border p-3.5 space-y-3"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        <Bot className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                        <span>本地 Agent 控制接口（默认关闭）</span>
                      </div>
                      <p className="text-[11.5px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        仅监听 <code className="font-mono-num">127.0.0.1</code>。支持读取当前帖子（含纯文本）、同屏切板块/开串与预填草稿，<strong>绝不暴露饼干凭证，也绝不自动代发帖子</strong>。
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.agentBridgeEnabled}
                      onChange={(e) => onUpdateSettings({ agentBridgeEnabled: e.target.checked })}
                      className="w-4 h-4 mt-1 accent-[var(--accent)] cursor-pointer shrink-0"
                    />
                  </div>

                  {agentStatus?.error && (
                    <div
                      className="px-2.5 py-1.5 rounded-lg text-[11.5px]"
                      style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}
                    >
                      {agentStatus.error}
                    </div>
                  )}

                  {settings.agentBridgeEnabled && (
                    <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span style={{ color: 'var(--text-secondary)' }}>状态</span>
                        <span
                          className="font-mono-num text-[11.5px]"
                          style={{ color: agentStatus?.running ? 'var(--success)' : 'var(--text-muted)' }}
                        >
                          {agentStatus?.running
                            ? `运行中 · http://127.0.0.1:${agentStatus.port}`
                            : '未启动'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>监听端口</span>
                        <input
                          type="number"
                          min={1024}
                          max={65535}
                          value={portDraft}
                          onChange={(e) => setPortDraft(e.target.value)}
                          onBlur={commitPort}
                          onKeyDown={(e) => e.key === 'Enter' && commitPort()}
                          className="w-28 h-7 px-2 rounded-lg border font-mono-num text-[12px] outline-none text-right"
                          style={{
                            borderColor: 'var(--border)',
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          鉴权 Bearer Token
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type={showToken ? 'text' : 'password'}
                            readOnly
                            value={settings.agentBridgeToken}
                            className="flex-1 h-7 px-2 rounded-lg border font-mono-num text-[11.5px] outline-none"
                            style={{
                              borderColor: 'var(--border)',
                              backgroundColor: 'var(--bg-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowToken((v) => !v)}
                            title={showToken ? '隐藏 Token' : '显示 Token'}
                            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                          >
                            {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              window.fukongdao?.app.copyText(settings.agentBridgeToken);
                              onNotify('success', '已复制 Agent Token');
                            }}
                            title="复制 Token"
                            className="h-7 px-2 rounded-lg border text-[11.5px] flex items-center gap-1 cursor-pointer"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                          >
                            <Copy className="w-3 h-3" />
                            <span>复制</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRotateAgentToken()}
                            title="重新生成随机 Token"
                            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <label className="flex items-center justify-between gap-3 cursor-pointer pt-0.5">
                        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          允许截取浮空岛窗口内画面（用于 UI 调试）
                        </span>
                        <input
                          type="checkbox"
                          checked={settings.agentBridgeAllowScreenshot}
                          onChange={(e) => onUpdateSettings({ agentBridgeAllowScreenshot: e.target.checked })}
                          className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Endpoint URLs (collapsed by default to avoid accidental edits, #8) */}
                <div
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      接口线路（通常无需修改）
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setApiDraft('https://api.nmb.best');
                        setWebDraft('https://www.nmbxd1.com');
                        onUpdateSettings({
                          apiBase: 'https://api.nmb.best',
                          webBase: 'https://www.nmbxd1.com',
                        });
                        onNotify('info', '已恢复默认接口线路');
                      }}
                      className="inline-flex items-center gap-1 text-[11.5px] cursor-pointer hover:underline"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>恢复默认</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>读取 API</div>
                      <input
                        type="text"
                        value={apiDraft}
                        onChange={(e) => setApiDraft(e.target.value)}
                        onBlur={() => {
                          if (apiDraft.trim() && apiDraft.trim() !== settings.apiBase) {
                            onUpdateSettings({ apiBase: apiDraft.trim() });
                          }
                        }}
                        className="w-full h-8 px-2.5 rounded-lg border font-mono-num text-[12px] outline-none"
                        style={{
                          borderColor: 'var(--border)',
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <div>
                      <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>主站 / 发帖地址</div>
                      <input
                        type="text"
                        value={webDraft}
                        onChange={(e) => setWebDraft(e.target.value)}
                        onBlur={() => {
                          if (webDraft.trim() && webDraft.trim() !== settings.webBase) {
                            onUpdateSettings({ webBase: webDraft.trim() });
                          }
                        }}
                        className="w-full h-8 px-2.5 rounded-lg border font-mono-num text-[12px] outline-none"
                        style={{
                          borderColor: 'var(--border)',
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
