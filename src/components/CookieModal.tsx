import React, { useEffect, useState } from 'react';
import {
  Check,
  Cookie,
  Download,
  Edit3,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { PublicCookie } from '../types/nmb';
import { formatCookieDisplay } from '../utils/format';
import type { ConfirmDialogConfig } from './ConfirmModal';

interface CookieModalProps {
  open: boolean;
  cookies: PublicCookie[];
  activeCookieId: string | null;
  onCookiesUpdated: (cookies: PublicCookie[], activeCookieId: string | null) => void;
  onRequestConfirm: (config: ConfirmDialogConfig) => void;
  onNotify: (type: 'info' | 'success' | 'error', text: string) => void;
  onClose: () => void;
}

const InlineCode: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <code
    className="font-mono-num text-[11px] px-1 py-[1px] rounded"
    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
  >
    {children}
  </code>
);

/**
 * Cookie management modal (#1, #2, #3, #4, #14).
 * - Displays 7-char official short cookie names instead of raw userhash strings.
 * - Supports one-click syncing the entire cookie table page from the built-in login window,
 *   automatically backfilling 7-char names for already saved legacy cookies.
 * - Closes ONLY when clicking top-right × (#3).
 */
export const CookieModal: React.FC<CookieModalProps> = ({
  open,
  cookies,
  activeCookieId,
  onCookiesUpdated,
  onRequestConfirm,
  onNotify,
  onClose,
}) => {
  const [rawInput, setRawInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [loginLabel, setLoginLabel] = useState('');
  const [loginOpen, setLoginOpen] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [detected, setDetected] = useState<{ maskedHash: string; cookieName?: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [editingShortId, setEditingShortId] = useState<string | null>(null);
  const [editingShortName, setEditingShortName] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const offDetected = window.fukongdao.cookies.onLoginCookieDetected((info) => {
      setDetected(info);
    });
    const offClosed = window.fukongdao.cookies.onLoginWindowClosed(() => {
      setLoginOpen(false);
    });
    return () => {
      offDetected();
      offClosed();
    };
  }, [open]);

  if (!open) return null;

  const isMac = window.fukongdao?.platform === 'darwin';
  const hasMissingShortName = cookies.some((c) => !c.cookieName);

  const handleOpenLogin = async () => {
    setErr(null);
    try {
      await window.fukongdao.cookies.openLoginWindow();
      setLoginOpen(true);
      const check = await window.fukongdao.cookies.readLoginWindowCookie();
      if (check.found && check.maskedHash) {
        setDetected({ maskedHash: check.maskedHash, cookieName: check.cookieName });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : '打开登录窗口失败');
    }
  };

  const handleRefreshDetected = async () => {
    const res = await window.fukongdao.cookies.readLoginWindowCookie();
    if (res.found && res.maskedHash) {
      setDetected({ maskedHash: res.maskedHash, cookieName: res.cookieName });
      onNotify(
        'info',
        res.cookieName ? `已识别饼干：🍪${res.cookieName}` : '已检测到启用中的饼干，建议点击「一键同步本页」自动配对短名',
      );
    } else {
      setDetected(null);
      onNotify('info', '暂未检测到饼干，请先在官方窗口登录并进入「饼干列表」');
    }
  };

  const handleSyncAll = async () => {
    if (syncingAll) return;
    setErr(null);
    setSyncingAll(true);
    try {
      const res = await window.fukongdao.cookies.syncFromLoginWindow();
      if (res.cookies) {
        onCookiesUpdated(res.cookies, res.activeCookieId ?? null);
      }
      if (res.ok) {
        onNotify('success', res.message);
      } else {
        setErr(res.message);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : '同步失败');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSaveDetected = async () => {
    setErr(null);
    const res = await window.fukongdao.cookies.saveLoginWindowCookie(loginLabel);
    if (!res.ok) {
      setErr(res.error || '捕获失败');
      return;
    }
    if (res.cookies) {
      onCookiesUpdated(res.cookies, res.activeCookieId ?? null);
    }
    setLoginLabel('');
    const title = res.added ? formatCookieDisplay(res.added) : '饼干';
    if (res.duplicate && res.nameUpdated) {
      onNotify('success', `已为已有饼干补全短名：${title}`);
    } else if (res.duplicate) {
      onNotify('success', `饼干 ${title} 已存在，已切换为当前使用`);
    } else {
      onNotify('success', `已保存并切换到 ${title}`);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const res = await window.fukongdao.cookies.add(rawInput, labelInput);
      onCookiesUpdated(res.cookies, res.activeCookieId);
      setRawInput('');
      setLabelInput('');
      const name = formatCookieDisplay(res.added);
      onNotify('success', res.duplicate ? `已更新并切换到 ${name}` : `已导入 ${name}`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : '导入失败');
    }
  };

  const handleSetActive = async (id: string) => {
    const res = await window.fukongdao.cookies.setActive(id);
    onCookiesUpdated(res.cookies, res.activeCookieId);
  };

  const handleSaveRename = async (id: string) => {
    const res = await window.fukongdao.cookies.rename(id, editingLabel);
    onCookiesUpdated(res.cookies, res.activeCookieId);
    setEditingId(null);
  };

  const handleSaveShortName = async (id: string) => {
    const clean = editingShortName.trim();
    if (clean) {
      const res = await window.fukongdao.cookies.setShortName(id, clean);
      onCookiesUpdated(res.cookies, res.activeCookieId);
    }
    setEditingShortId(null);
  };

  const handleRequestRemove = (c: PublicCookie) => {
    const display = formatCookieDisplay(c);
    onRequestConfirm({
      title: '确认移除饼干',
      highlight: display,
      description: '移除后仅从浮空岛本机记录中删除，不会影响你在 X岛官方账号中的饼干本体。',
      confirmLabel: '确认移除',
      danger: true,
      onConfirm: () => {
        void window.fukongdao.cookies.remove(c.id).then((res) => {
          onCookiesUpdated(res.cookies, res.activeCookieId);
          onNotify('info', `已移除 ${display}`);
        });
      },
    });
  };

  return (
    <div className="no-drag fixed inset-0 z-[95] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className="animate-pop-in w-full max-w-[560px] max-h-[86vh] rounded-2xl border flex flex-col overflow-hidden"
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
            <Cookie className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              饼干管理
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭饼干管理"
            title="关闭"
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Security notice */}
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-[12px]"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--success)' }} />
            <span>
              {isMac
                ? '所有饼干凭证仅保存在本机，默认使用系统钥匙串加密，界面已隐藏原始编码串。'
                : '所有饼干凭证仅保存在本机并由 Windows 系统安全存储加密，界面已隐藏原始编码串。'}
            </span>
          </div>

          {err && (
            <div
              className="px-3 py-2 rounded-xl border text-[12.5px] flex items-start justify-between gap-2"
              style={{
                backgroundColor: 'var(--danger-bg)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <span className="break-words">{err}</span>
              <button type="button" onClick={() => setErr(null)} className="cursor-pointer shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Saved cookies list */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                已保存的饼干（{cookies.length}）
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                起特殊备注时不显示 🍪，留空恢复 🍪+短名
              </span>
            </div>

            {hasMissingShortName && (
              <div
                className="mb-2.5 px-3 py-2 rounded-xl border text-[11.5px] flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                <span>有旧饼干尚未配对 7 位短名：打开登录窗进入「饼干列表」点「一键同步本页」即可自动补全。</span>
              </div>
            )}

            {cookies.length === 0 ? (
              <div
                className="rounded-xl border border-dashed py-6 text-center text-[12.5px]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
              >
                还没有导入饼干。未配置饼干时仍可正常刷串，发串与回复前导入即可。
              </div>
            ) : (
              <div className="space-y-1.5">
                {cookies.map((c) => {
                  const active = c.id === activeCookieId;
                  const editing = editingId === c.id;
                  const editingShort = editingShortId === c.id;
                  const display = formatCookieDisplay(c);
                  const isMonoMain = !c.customLabel && Boolean(c.cookieName);

                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      <div
                        className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                        onClick={() => !editing && !editingShort && void handleSetActive(c.id)}
                      >
                        <div
                          className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                            backgroundColor: active ? 'var(--accent)' : 'transparent',
                            color: 'var(--accent-contrast)',
                          }}
                        >
                          {active && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          {editing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingLabel}
                              onChange={(e) => setEditingLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveRename(c.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              onBlur={() => void handleSaveRename(c.id)}
                              placeholder="输入特殊备注（留空恢复 🍪+短名）"
                              className="w-full h-6 px-1.5 rounded border text-[12.5px] outline-none"
                              style={{
                                borderColor: 'var(--accent)',
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-primary)',
                              }}
                            />
                          ) : (
                            <div
                              className={`text-[13.5px] font-medium truncate ${isMonoMain ? 'font-mono-num' : ''}`}
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {display}
                            </div>
                          )}

                          {/* Sub-line: show official 7-char cookie ID (NOT raw userhash!) */}
                          <div className="flex items-center gap-2 mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {editingShort ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingShortName}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setEditingShortName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleSaveShortName(c.id);
                                  if (e.key === 'Escape') setEditingShortId(null);
                                }}
                                onBlur={() => void handleSaveShortName(c.id)}
                                placeholder="填入 7 位短饼干名"
                                className="h-5 px-1.5 rounded border font-mono-num text-[11px] outline-none w-36"
                                style={{
                                  borderColor: 'var(--accent)',
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-primary)',
                                }}
                              />
                            ) : c.cookieName ? (
                              c.customLabel ? (
                                <span className="font-mono-num">
                                  饼干 ID：{c.cookieName}
                                </span>
                              ) : null
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingShortId(c.id);
                                  setEditingShortName('');
                                }}
                                className="underline decoration-dotted cursor-pointer hover:opacity-80"
                                style={{ color: 'var(--accent-text)' }}
                              >
                                尚未配对短名（同步或点此手动填入）
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(c.id);
                            setEditingLabel(c.customLabel || '');
                          }}
                          title="设置或清除特殊备注"
                          className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                          style={{ color: 'var(--text-secondary)' }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestRemove(c)}
                          title="移除此饼干（需二次确认）"
                          className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                          style={{ color: 'var(--danger)' }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--danger-bg)')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Method 1: Built-in official member window */}
          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  方式一：官方用户系统同步与捕获（推荐）
                </div>
                <p className="text-[11.5px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  在内置窗口登录后进入「饼干管理 → 饼干列表」，直接点「一键同步本页」即可自动导入全部饼干并配对 7 位短名；也可以单行点「应用 / 二维码」逐个保存。
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleOpenLogin()}
                className="h-8 px-3 rounded-lg text-[12px] font-medium flex items-center gap-1.5 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{loginOpen ? '切到登录窗' : '打开登录窗'}</span>
              </button>
            </div>

            {loginOpen && (
              <div
                className="pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => void handleSyncAll()}
                  disabled={syncingAll}
                  className="h-8 px-3 rounded-lg border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{
                    borderColor: 'var(--accent)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {syncingAll ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{syncingAll ? '正在读取本页饼干…' : '一键同步本页全部饼干'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRefreshDetected()}
                  className="inline-flex items-center gap-1 text-[11.5px] cursor-pointer hover:underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>重新读取当前饼干</span>
                </button>
              </div>
            )}

            {detected && (
              <div
                className="pt-2.5 border-t flex flex-col gap-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="text-[12px]" style={{ color: 'var(--success)' }}>
                  {detected.cookieName
                    ? `已捕获饼干：🍪${detected.cookieName}`
                    : '已捕获当前启用饼干（未识别到短名，建议在列表页点对应行「应用」或使用「一键同步」）'}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={loginLabel}
                    onChange={(e) => setLoginLabel(e.target.value)}
                    placeholder={
                      detected.cookieName
                        ? `特殊备注（留空直接显示 🍪${detected.cookieName}）`
                        : '特殊备注（选填）'
                    }
                    className="flex-1 h-8 px-2.5 rounded-lg border text-[12.5px] outline-none"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveDetected()}
                    className="h-8 px-3 rounded-lg text-[12px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--success)',
                      color: '#ffffff',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>保存饼干</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Method 2: Manual / QR URL / XiaDao JSON paste (proper <code> tags, #2) */}
          <form
            onSubmit={handleManualAdd}
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-surface)' }}
          >
            <div>
              <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                方式二：粘贴手动导入
              </div>
              <p className="text-[11.5px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                支持官方二维码图片链接（<InlineCode>qrcode.php?...</InlineCode>）、霞岛导出 JSON（
                <InlineCode>{'{"cookie":"...","name":"..."}'}</InlineCode>）、
                <InlineCode>userhash=...</InlineCode> 或纯 <InlineCode>userhash</InlineCode>。前两种会自动提取 7 位短名。
              </p>
            </div>
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              maxLength={32}
              placeholder="特殊备注（选填，留空则显示 🍪+7位短名）"
              className="w-full h-8 px-2.5 rounded-lg border text-[12.5px] outline-none"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            />
            <textarea
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              rows={2}
              placeholder="粘贴二维码图片链接、JSON 或 userhash 内容…"
              className="w-full p-2.5 rounded-lg border text-[12px] font-mono-num outline-none resize-none select-text"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!rawInput.trim()}
                className="h-8 px-3.5 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>导入饼干</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
