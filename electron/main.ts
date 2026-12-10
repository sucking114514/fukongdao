import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, nativeTheme, session, shell } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { AgentBridgeServer } from './agentBridge';
import { FeedWatcher } from './feedWatcher';
import * as nmbApi from './nmbApi';
import {
  AppSettings,
  FeedWatchMode,
  getStore,
  HistoryItem,
  maskHash,
  MyReplyRecord,
  MyThreadRecord,
  parseQrCodeUrl,
  ThemeMode,
} from './store';

interface MemberCookieRow {
  rowId: string;
  name: string;
  applyHref: string;
  qrHref: string;
}

let mainWindow: BrowserWindow | null = null;
let loginWindow: BrowserWindow | null = null;
let lastDetectedMemberHash: string | null = null;
let lastDetectedMemberName: string | undefined = undefined;
let pendingMemberCookieName: string | undefined = undefined;
const memberRowById = new Map<string, MemberCookieRow>();
let lastMemberRows: MemberCookieRow[] = [];

let feedWatcher: FeedWatcher | null = null;
let agentBridge: AgentBridgeServer | null = null;

function getDefaultImageSaveDir(): string {
  if (process.platform === 'darwin') {
    return path.join(app.getPath('pictures'), 'FuKongDao');
  }
  return path.join(path.dirname(app.getPath('exe')), 'saved-images');
}

function getEffectiveImageSaveDir(customDir?: string): string {
  const trimmed = (customDir || '').trim();
  return trimmed || getDefaultImageSaveDir();
}

function ensureDirectory(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.statSync(dir).isDirectory()) {
    throw new Error('目标路径不是文件夹');
  }
}

function prepareImageDirectory(target: string): { dir: string; notice?: string } {
  try {
    ensureDirectory(target);
    return { dir: target };
  } catch (err) {
    const picturesDir = app.getPath('pictures');
    if (path.resolve(target) === path.resolve(picturesDir)) {
      throw new Error(`无法使用系统图片目录 ${picturesDir}：${err instanceof Error ? err.message : String(err)}`);
    }
    try {
      ensureDirectory(picturesDir);
    } catch (fallbackErr) {
      const detail = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
      throw new Error(`无法使用图片保存目录 ${target}，也无法使用系统图片目录 ${picturesDir}：${detail}`);
    }
    return { dir: picturesDir, notice: `无法使用配置的图片保存目录，已回退到系统图片目录：${picturesDir}` };
  }
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return base || 'image.jpg';
}

function resolveAppIconPath(): string | undefined {
  const candidates = [
    path.join(__dirname, '..', 'assets', 'icon.ico'),
    path.join(__dirname, '..', 'assets', 'icon.png'),
    path.join(__dirname, '..', 'dist', 'icon.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function getThemeBackgroundColor(theme: ThemeMode): string {
  switch (theme) {
    case 'dark':
      return '#13151a';
    case 'green':
      return '#e6efe6';
    case 'sepia':
      return '#f6f1e4';
    case 'system':
      return nativeTheme.shouldUseDarkColors ? '#13151a' : '#f5f6f8';
    case 'light':
    default:
      return '#f5f6f8';
  }
}

function notifyLoginDetected(): void {
  if (!lastDetectedMemberHash || !mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('cookies:login-detected', {
    maskedHash: maskHash(lastDetectedMemberHash),
    cookieName: lastDetectedMemberName || undefined,
  });
}

function registerMacApplicationMenu(): void {
  if (process.platform !== 'darwin') return;

  const viewMenu: MenuItemConstructorOptions[] = [
    {
      label: '刷新当前视图',
      accelerator: 'CommandOrControl+R',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('app:refresh-view');
        }
      },
    },
  ];
  if (!app.isPackaged) {
    viewMenu.push({ type: 'separator' }, { role: 'toggleDevTools' });
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { label: '视图', submenu: viewMenu },
    { role: 'windowMenu' },
  ]));
}

function createMainWindow(): void {
  const store = getStore();
  const settings = store.getSettings();
  const savedBounds = store.getWindowBounds();
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: savedBounds?.width ?? 1360,
    height: savedBounds?.height ?? 860,
    x: savedBounds?.x,
    y: savedBounds?.y,
    minWidth: 880,
    minHeight: 580,
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 14, y: 12 } }
      : { frame: false }),
    title: '浮空岛',
    icon: resolveAppIconPath(),
    backgroundColor: getThemeBackgroundColor(settings.theme),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  if (savedBounds?.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMaximized = mainWindow.isMaximized();
    const b = mainWindow.getNormalBounds();
    store.setWindowBounds({
      width: b.width,
      height: b.height,
      x: b.x,
      y: b.y,
      isMaximized,
    });
  };
  mainWindow.on('close', saveBounds);
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.close();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

async function readMemberUserHash(): Promise<string | null> {
  const memberSession = session.fromPartition('persist:nmb-member');
  const all = await memberSession.cookies.get({ name: 'userhash' });
  const match = all.find(
    (c) => c.value && c.value.trim().length > 0 && /nmbxd|nmb\.best/i.test(c.domain || ''),
  );
  return match?.value?.trim() || all[0]?.value?.trim() || null;
}

/**
 * Scan official /Member cookie table rows in loginWindow to map DB id -> 7-char cookie name
 * and collect apply / qrcode links. Also attaches a tiny read-only click tracker so clicking
 * "应用" or "二维码" always remembers the exact row's short name.
 */
async function scanLoginWindowPage(): Promise<MemberCookieRow[]> {
  if (!loginWindow || loginWindow.isDestroyed()) return [];
  try {
    const res = (await loginWindow.webContents.executeJavaScript(`(() => {
      const rows = [];
      const trs = Array.from(document.querySelectorAll('table tr'));
      for (const tr of trs) {
        const tds = Array.from(tr.querySelectorAll('td'));
        if (tds.length < 3) continue;
        let rowId = '';
        let name = '';
        for (const td of tds) {
          const txt = (td.textContent || '').trim();
          if (!rowId && /^\\d{2,10}$/.test(txt)) {
            rowId = txt;
          } else if (!name && /^[A-Za-z0-9]{5,12}$/.test(txt) && !/^\\d+$/.test(txt)) {
            name = txt;
          }
        }
        if (!name) continue;
        const links = Array.from(tr.querySelectorAll('a[href]'));
        let applyHref = '';
        let qrHref = '';
        for (const a of links) {
          const text = (a.textContent || '').trim();
          const href = a.href || '';
          if (!rowId) {
            const m = href.match(/\\/id\\/(\\d+)/i);
            if (m) rowId = m[1];
          }
          if (/应用|启用|导入|切换/.test(text) || /switchTo|use|apply|switch/i.test(href)) {
            applyHref = href;
          } else if (/二维|qr/i.test(text) || /export|qr/i.test(href)) {
            qrHref = href;
          }
        }
        // Check data/onclick attrs on buttons if not <a>
        const btns = Array.from(tr.querySelectorAll('button, a'));
        for (const b of btns) {
          const text = (b.textContent || '').trim();
          const oc = b.getAttribute('onclick') || '';
          const urlInOc = (oc.match(/['"]([^'"]*(?:Cookie|switch|export|qr)[^'"]*)['"]/i) || [])[1];
          if (urlInOc) {
            const abs = new URL(urlInOc, location.href).href;
            if (!applyHref && /应用|启用|切换/.test(text)) applyHref = abs;
            if (!qrHref && /二维|qr/i.test(text)) qrHref = abs;
          }
        }
        rows.push({ rowId, name, applyHref, qrHref });
      }

      // Attach a lightweight read-only click tracker once per document
      if (!window.__fkdCookieTrackerBound) {
        window.__fkdCookieTrackerBound = true;
        document.addEventListener('click', (ev) => {
          const el = ev.target && ev.target.closest ? ev.target.closest('tr') : null;
          if (!el) return;
          for (const td of Array.from(el.querySelectorAll('td'))) {
            const txt = (td.textContent || '').trim();
            if (/^[A-Za-z0-9]{5,12}$/.test(txt) && !/^\\d+$/.test(txt)) {
              window.__fkdLastClickedCookieName = txt;
              break;
            }
          }
        }, true);
      }

      // Check if page currently shows any qrcode.php URL
      const qrUrls = [];
      for (const img of Array.from(document.querySelectorAll('img[src]'))) {
        if (/qrcode/i.test(img.src)) qrUrls.push(img.src);
      }
      return { rows, qrUrls };
    })()`)) as { rows: MemberCookieRow[]; qrUrls: string[] };

    if (Array.isArray(res.rows) && res.rows.length > 0) {
      lastMemberRows = res.rows;
      for (const r of res.rows) {
        if (r.rowId) memberRowById.set(r.rowId, r);
      }
    }

    if (Array.isArray(res.qrUrls)) {
      for (const qurl of res.qrUrls) {
        const parsed = parseQrCodeUrl(qurl);
        if (parsed?.hash) {
          lastDetectedMemberHash = parsed.hash;
          lastDetectedMemberName = parsed.cookieName || lastDetectedMemberName;
          notifyLoginDetected();
        }
      }
    }

    return res.rows || [];
  } catch {
    return [];
  }
}

async function readLastClickedNameFromLoginWindow(): Promise<string | undefined> {
  if (!loginWindow || loginWindow.isDestroyed()) return undefined;
  try {
    const val = await loginWindow.webContents.executeJavaScript(
      `typeof window.__fkdLastClickedCookieName === 'string' ? window.__fkdLastClickedCookieName : ''`,
    );
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  } catch {
    return undefined;
  }
}

function extractCookieFromHtmlOrQr(html: string): { hash: string; cookieName?: string } | null {
  // 1) Look for qrcode.php URL inside HTML/JS
  const qrMatches = html.match(/https?:\/\/[^\s"'<>]*qrcode[^\s"'<>]*/gi) || [];
  for (const rawUrl of qrMatches) {
    const unescaped = rawUrl.replace(/&amp;/g, '&').replace(/\\\//g, '/');
    const parsed = parseQrCodeUrl(unescaped);
    if (parsed?.hash) return { hash: parsed.hash, cookieName: parsed.cookieName };
  }
  // 2) Look for inline JSON {"cookie":"...","name":"..."}
  const jsonMatch = html.match(/\{\s*["']cookie["']\s*:\s*["']([^"']+)["'](?:\s*,\s*["']name["']\s*:\s*["']([^"']+)["'])?\s*\}/i);
  if (jsonMatch?.[1]) {
    return { hash: jsonMatch[1].trim(), cookieName: jsonMatch[2]?.trim() };
  }
  const revJson = html.match(/\{\s*["']name["']\s*:\s*["']([^"']+)["']\s*,\s*["']cookie["']\s*:\s*["']([^"']+)["']\s*\}/i);
  if (revJson?.[2]) {
    return { hash: revJson[2].trim(), cookieName: revJson[1]?.trim() };
  }
  return null;
}

function setupMemberCookieWatcher(): void {
  const memberSession = session.fromPartition('persist:nmb-member');

  // Intercept clicks on "应用" / "二维码" & qrcode.php image requests
  memberSession.webRequest.onBeforeRequest(
    { urls: ['https://*/*', 'http://*/*'] },
    (details, callback) => {
      try {
        const u = details.url;
        if (/qrcode/i.test(u) && /[?&](?:text|data|content)=/i.test(u)) {
          const parsed = parseQrCodeUrl(u);
          if (parsed?.hash) {
            lastDetectedMemberHash = parsed.hash;
            if (parsed.cookieName) lastDetectedMemberName = parsed.cookieName;
            notifyLoginDetected();
          }
        } else if (/nmbxd|nmb\.best/i.test(u) && /\/Member\/.*Cookie/i.test(u)) {
          const idMatch = u.match(/\/id\/(\d+)/i) || u.match(/[?&]id=(\d+)/i);
          if (idMatch?.[1]) {
            const row = memberRowById.get(idMatch[1]);
            if (row?.name) {
              pendingMemberCookieName = row.name;
            }
          }
        }
      } catch {
        // never block requests
      }
      callback({});
    },
  );

  memberSession.cookies.on('changed', (_event, cookie, _cause, removed) => {
    if (removed) return;
    if (cookie.name !== 'userhash' || !cookie.value?.trim()) return;
    if (!/nmbxd|nmb\.best/i.test(cookie.domain || '')) return;
    lastDetectedMemberHash = cookie.value.trim();

    const capturedPending = pendingMemberCookieName;
    if (capturedPending) {
      lastDetectedMemberName = capturedPending;
      pendingMemberCookieName = undefined;
      notifyLoginDetected();
      return;
    }

    void readLastClickedNameFromLoginWindow().then((clicked) => {
      if (clicked) lastDetectedMemberName = clicked;
      notifyLoginDetected();
    });
  });
}

async function syncAllCookiesFromLoginWindow(): Promise<{
  ok: boolean;
  message: string;
  addedCount?: number;
  updatedCount?: number;
  totalFound?: number;
  cookies?: unknown[];
  activeCookieId?: string | null;
}> {
  if (!loginWindow || loginWindow.isDestroyed()) {
    return { ok: false, message: '请先点击「打开登录窗」，登录后进入「饼干管理 → 饼干列表」页面再同步' };
  }

  let rows = await scanLoginWindowPage();
  if (rows.length === 0 && lastMemberRows.length > 0) {
    rows = lastMemberRows;
  }
  if (rows.length === 0) {
    return {
      ok: false,
      message: '当前登录窗口未识别到饼干列表表格，请先在登录窗中打开「饼干管理 → 饼干列表」页',
    };
  }

  const memberSession = session.fromPartition('persist:nmb-member');
  const store = getStore();
  const webBase = store.getSettings().webBase;
  const sessionCookies = await memberSession.cookies.get({});
  const cookieHeaderBase = sessionCookies
    .filter((c) => /nmbxd|nmb\.best/i.test(c.domain || ''))
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');

  let addedCount = 0;
  let updatedCount = 0;
  let resolvedCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i > 0) await new Promise((r) => setTimeout(r, 260));

    let foundHash: string | null = null;
    let foundName: string = row.name;

    // Strategy A: fetch QR code endpoint (does not mutate active web session cookie)
    const qrCandidates = [
      row.qrHref,
      row.rowId ? `${webBase}/Member/User/Cookie/export/id/${row.rowId}.html` : '',
      row.rowId ? `${webBase}/Member/User/Cookie/qrcode/id/${row.rowId}.html` : '',
    ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);

    for (const qUrl of qrCandidates) {
      try {
        const res = await fetch(qUrl, {
          headers: {
            Cookie: cookieHeaderBase,
            Referer: `${webBase}/Member/User/Cookie/index.html`,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;
        const text = await res.text();
        const extracted = extractCookieFromHtmlOrQr(text);
        if (extracted?.hash) {
          foundHash = extracted.hash;
          if (extracted.cookieName) foundName = extracted.cookieName;
          break;
        }
      } catch {
        // try next candidate
      }
    }

    // Strategy B: fallback to calling "应用" (switchTo) endpoint with redirect: manual to read Set-Cookie: userhash=...
    if (!foundHash) {
      const applyCandidates = [
        row.applyHref,
        row.rowId ? `${webBase}/Member/User/Cookie/switchTo/id/${row.rowId}.html` : '',
      ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);

      for (const aUrl of applyCandidates) {
        try {
          const res = await fetch(aUrl, {
            headers: {
              Cookie: cookieHeaderBase,
              Referer: `${webBase}/Member/User/Cookie/index.html`,
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
            },
            redirect: 'manual',
            signal: AbortSignal.timeout(8000),
          });
          const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
          for (const sc of setCookies) {
            const m = sc.match(/^userhash=([^;]+)/i);
            if (m?.[1] && m[1] !== 'deleted') {
              foundHash = m[1].trim();
              break;
            }
          }
          if (foundHash) break;
        } catch {
          // try next
        }
      }
    }

    if (foundHash) {
      resolvedCount++;
      const r = store.upsertCookie({
        hash: foundHash,
        cookieName: foundName,
        makeActive: false,
      });
      if (!r.duplicate) addedCount++;
      else if (r.nameUpdated) updatedCount++;
    }
  }

  const pub = store.getPublicCookies();
  if (resolvedCount === 0) {
    return {
      ok: false,
      message: `识别到 ${rows.length} 块饼干，但未能自动读取 userhash；请直接在登录窗点对应行的「应用」或「二维码」逐个捕获`,
      totalFound: rows.length,
      cookies: pub.cookies,
      activeCookieId: pub.activeCookieId,
    };
  }

  const parts: string[] = [];
  if (addedCount > 0) parts.push(`新增 ${addedCount} 块`);
  if (updatedCount > 0) parts.push(`补全短名 ${updatedCount} 块`);
  if (parts.length === 0) parts.push(`${resolvedCount} 块已是最新`);

  return {
    ok: true,
    message: `同步完成（识别 ${rows.length} 块）：${parts.join('，')}`,
    addedCount,
    updatedCount,
    totalFound: rows.length,
    cookies: pub.cookies,
    activeCookieId: pub.activeCookieId,
  };
}

function registerIpc(): void {
  const store = getStore();

  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);

  // App helpers
  ipcMain.handle('app:open-external', async (_e, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('app:copy-text', (_e, text: string) => {
    clipboard.writeText(String(text ?? ''));
  });

  ipcMain.handle('app:get-image-save-dir', () => {
    const defaultDir = getDefaultImageSaveDir();
    const customDir = (store.getSettings().imageSaveDir || '').trim();
    return {
      currentDir: customDir || defaultDir,
      defaultDir,
      isDefault: !customDir,
    };
  });

  ipcMain.handle('app:pick-image-save-dir', async () => {
    if (!mainWindow) return { ok: false, canceled: true, error: '窗口未就绪' };
    const defaultDir = getDefaultImageSaveDir();
    const currentDir = getEffectiveImageSaveDir(store.getSettings().imageSaveDir);
    try {
      if (!fs.existsSync(currentDir)) {
        fs.mkdirSync(currentDir, { recursive: true });
      }
    } catch {
      // ignore mkdir error before picker opens
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择图片保存位置',
      defaultPath: fs.existsSync(currentDir) ? currentDir : app.getPath('pictures'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) {
      return { ok: false, canceled: true };
    }
    const chosen = result.filePaths[0].trim();
    const isSameAsDefault = chosen.toLowerCase() === defaultDir.toLowerCase();
    const settings = store.updateSettings({ imageSaveDir: isSameAsDefault ? '' : chosen });
    return {
      ok: true,
      canceled: false,
      dir: chosen,
      isDefault: isSameAsDefault,
      settings,
    };
  });

  ipcMain.handle('app:open-folder', async (_e, dirPath?: string) => {
    try {
      const target = (dirPath || '').trim() || getEffectiveImageSaveDir(store.getSettings().imageSaveDir);
      const { dir, notice } = prepareImageDirectory(target);
      const errMsg = await shell.openPath(dir);
      return errMsg ? { ok: false, error: `无法打开目录 ${dir}：${errMsg}` } : { ok: true, dir, notice };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('app:save-image', async (_e, url: string, suggestedName?: string) => {
    if (!mainWindow) return { ok: false, error: '窗口未就绪' };
    try {
      const rawName = suggestedName || path.basename(new URL(url).pathname) || 'image.jpg';
      const defaultName = sanitizeFileName(rawName);
      const saveDir = getEffectiveImageSaveDir(store.getSettings().imageSaveDir);
      const { dir, notice } = prepareImageDirectory(saveDir);
      const result = await dialog.showSaveDialog(mainWindow, {
        title: '保存图片',
        defaultPath: path.join(dir, defaultName),
      });
      if (result.canceled || !result.filePath) {
        return { ok: false, canceled: true, notice };
      }
      const buf = await nmbApi.downloadImageBuffer(url);
      fs.writeFileSync(result.filePath, buf);
      return { ok: true, filePath: result.filePath, notice };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('app:copy-image', async (_e, url: string) => {
    try {
      const { buffer, mimeType } = await nmbApi.downloadImageWithMime(url);
      const img = nativeImage.createFromBuffer(buffer);
      if (!img.isEmpty()) {
        clipboard.writeImage(img);
        return { ok: true };
      }
      // Fallback for formats nativeImage.createFromBuffer can't decode directly (e.g. WebP)
      return {
        ok: false,
        needsCanvasConvert: true,
        dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('app:copy-image-dataurl', (_e, dataUrl: string) => {
    try {
      const img = nativeImage.createFromDataURL(String(dataUrl || ''));
      if (img.isEmpty()) {
        return { ok: false, error: '图片解码失败，无法写入剪贴板' };
      }
      clipboard.writeImage(img);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Store & settings
  ipcMain.handle('store:get-settings', () => store.getSettings());
  ipcMain.handle('store:update-settings', async (_e, patch: Partial<AppSettings>) => {
    const updated = store.updateSettings(patch);
    if (patch.theme && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(getThemeBackgroundColor(updated.theme));
    }
    if (patch.feedCheckIntervalMin !== undefined) {
      feedWatcher?.reconfigure();
    }
    if (
      patch.agentBridgeEnabled !== undefined ||
      patch.agentBridgePort !== undefined ||
      patch.agentBridgeAllowScreenshot !== undefined
    ) {
      await agentBridge?.syncWithSettings();
    }
    return updated;
  });
  ipcMain.handle('store:rotate-agent-token', () => store.rotateAgentToken());
  ipcMain.handle('store:get-feed-uuid', () => store.getFeedUuid());
  ipcMain.handle('store:set-feed-uuid', (_e, uuid: string) => {
    const saved = store.setFeedUuid(uuid);
    feedWatcher?.reconfigure();
    return saved;
  });
  ipcMain.handle('store:get-subscribed-ids', () => store.getSubscribedIds());
  ipcMain.handle('store:get-feed-watch', () => store.getFeedWatchMap());
  ipcMain.handle('store:set-feed-watch-mode', (_e, tid: number, mode: FeedWatchMode) =>
    store.setFeedWatchMode(tid, mode),
  );
  ipcMain.handle('store:mark-feed-read', (_e, tid: number, replyCount?: number, latestPoReplyId?: number) =>
    store.markFeedRead(tid, replyCount, latestPoReplyId),
  );
  ipcMain.handle('store:mark-all-feeds-read', () => store.markAllFeedsRead());

  // My Posts
  ipcMain.handle('store:get-my-posts', () => store.getMyPosts());
  ipcMain.handle('store:add-my-thread', (_e, record: MyThreadRecord) => store.addMyThread(record));
  ipcMain.handle('store:update-my-thread-reply-count', (_e, tid: number, replyCount: number) =>
    store.updateMyThreadReplyCount(tid, replyCount),
  );
  ipcMain.handle('store:remove-my-thread', (_e, tid: number) => store.removeMyThread(tid));
  ipcMain.handle('store:add-my-reply', (_e, record: Omit<MyReplyRecord, 'recordId'>) => store.addMyReply(record));
  ipcMain.handle('store:attach-reply-id', (_e, recordId: string, replyId: number, pageHint?: number) =>
    store.attachReplyId(recordId, replyId, pageHint),
  );
  ipcMain.handle('store:remove-my-reply', (_e, recordId: string) => store.removeMyReply(recordId));

  // History
  ipcMain.handle('store:get-history', () => store.getHistory());
  ipcMain.handle('store:push-history', (_e, item: Omit<HistoryItem, 'visitedAt'>) => store.pushHistory(item));
  ipcMain.handle('store:clear-history', () => store.clearHistory());

  // Reading progress (#31)
  ipcMain.handle('readingProgress:getAll', () => store.getReadingProgress());
  ipcMain.handle('readingProgress:save', (_e, position: unknown) => store.saveReadingProgress(position));

  // Drafts (#19)
  ipcMain.handle('drafts:list', () => store.listDrafts());
  ipcMain.handle(
    'drafts:save',
    (
      _e,
      input: {
        title?: string;
        content?: string;
        image?: { name: string; mimeType: string; base64: string; size?: number } | null;
      },
    ) => store.saveDraft(input || {}),
  );
  ipcMain.handle('drafts:load', (_e, id: string) => store.loadDraft(String(id || '')));
  ipcMain.handle('drafts:delete', (_e, id: string) => store.deleteDraft(String(id || '')));

  // Feed watcher
  ipcMain.handle('feed:get-status', () => feedWatcher?.getStatus());
  ipcMain.handle('feed:check-now', (_e, opts?: { manual?: boolean; onlyMissingBaseline?: boolean }) =>
    feedWatcher?.checkNow(opts),
  );

  // Agent bridge
  ipcMain.handle('agent:get-status', () => agentBridge?.getStatus());

  // Cookies
  ipcMain.handle('cookies:list', () => store.getPublicCookies());
  ipcMain.handle('cookies:add', (_e, rawInput: string, customLabel?: string, cookieNameHint?: string) =>
    store.addCookie(rawInput, customLabel, cookieNameHint),
  );
  ipcMain.handle('cookies:rename', (_e, id: string, customLabel: string) => store.renameCookie(id, customLabel));
  ipcMain.handle('cookies:set-short-name', (_e, id: string, cookieName: string) =>
    store.setCookieShortName(id, cookieName),
  );
  ipcMain.handle('cookies:remove', (_e, id: string) => store.removeCookie(id));
  ipcMain.handle('cookies:set-active', (_e, id: string | null) => store.setActiveCookie(id));

  ipcMain.handle('cookies:open-login-window', async () => {
    const webBase = store.getSettings().webBase;
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.focus();
      void scanLoginWindowPage();
      return { opened: true };
    }
    loginWindow = new BrowserWindow({
      width: 560,
      height: 720,
      parent: mainWindow ?? undefined,
      title: 'X岛官方用户系统 — 登录后可一键同步或点「应用」自动捕获',
      autoHideMenuBar: true,
      webPreferences: {
        partition: 'persist:nmb-member',
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    loginWindow.webContents.on('did-finish-load', () => {
      void scanLoginWindowPage();
    });
    loginWindow.webContents.on('did-navigate-in-page', () => {
      void scanLoginWindowPage();
    });
    loginWindow.on('closed', () => {
      loginWindow = null;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('cookies:login-closed');
      }
    });
    await loginWindow.loadURL(`${webBase}/Member`);
    const existing = await readMemberUserHash();
    if (existing) {
      lastDetectedMemberHash = existing;
      notifyLoginDetected();
    }
    return { opened: true };
  });

  ipcMain.handle('cookies:read-login-cookie', async () => {
    await scanLoginWindowPage();
    const hash = (await readMemberUserHash()) || lastDetectedMemberHash;
    if (!hash) return { found: false };
    lastDetectedMemberHash = hash;
    return {
      found: true,
      maskedHash: maskHash(hash),
      cookieName: lastDetectedMemberName || undefined,
    };
  });

  ipcMain.handle('cookies:save-login-cookie', async (_e, customLabel?: string) => {
    const hash = (await readMemberUserHash()) || lastDetectedMemberHash;
    if (!hash) {
      return { ok: false, error: '尚未检测到饼干，请先在官方窗口登录并点击某块饼干的「应用」或「二维码」' };
    }
    const clickedName = lastDetectedMemberName || (await readLastClickedNameFromLoginWindow());
    const res = store.upsertCookie({
      hash,
      cookieName: clickedName,
      customLabel: customLabel?.trim() || undefined,
      makeActive: true,
    });
    return {
      ok: true,
      cookies: res.cookies,
      activeCookieId: res.activeCookieId,
      added: res.added,
      duplicate: res.duplicate,
      nameUpdated: res.nameUpdated,
    };
  });

  ipcMain.handle('cookies:sync-from-login', () => syncAllCookiesFromLoginWindow());

  ipcMain.handle('cookies:close-login-window', () => {
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.close();
    }
  });

  // NMB API
  ipcMain.handle('api:get-cdn', () => nmbApi.getCDNPath(store.getSettings().apiBase));
  ipcMain.handle('api:get-forum-list', () => nmbApi.getForumList(store.getSettings().apiBase));
  ipcMain.handle('api:get-timeline-list', () => nmbApi.getTimelineList(store.getSettings().apiBase));
  ipcMain.handle('api:get-timeline', (_e, id: number, page: number) =>
    nmbApi.getTimeline(store.getSettings().apiBase, id, page, store.getCookiePlain()),
  );
  ipcMain.handle('api:get-forum-threads', (_e, fid: number, page: number) =>
    nmbApi.getForumThreads(store.getSettings().apiBase, fid, page, store.getCookiePlain()),
  );
  ipcMain.handle('api:get-thread', (_e, id: number, page: number) =>
    nmbApi.getThread(store.getSettings().apiBase, id, page, store.getCookiePlain()),
  );
  ipcMain.handle('api:get-thread-po', (_e, id: number, page: number) =>
    nmbApi.getThreadPo(store.getSettings().apiBase, id, page, store.getCookiePlain()),
  );
  ipcMain.handle('api:get-ref', (_e, id: number) =>
    nmbApi.getRef(store.getSettings().apiBase, id, store.getCookiePlain()),
  );
  ipcMain.handle('api:get-feed', async (_e, page: number, uuidOverride?: string) => {
    const uuid = uuidOverride?.trim() || store.getFeedUuid();
    const list = await nmbApi.getFeed(store.getSettings().apiBase, uuid, page);
    if (page === 1 && !uuidOverride) {
      const merged = Array.from(new Set([...list.map((t) => Number(t.id)), ...store.getSubscribedIds()]));
      // Keep server truth if page 1 is clearly the full list (< 10 items)
      const finalIds = list.length < 10 ? list.map((t) => Number(t.id)) : merged;
      store.setSubscribedIds(finalIds);
    }
    return list;
  });
  ipcMain.handle('api:add-feed', async (_e, tid: number, replyCount?: number) => {
    const res = await nmbApi.addFeed(store.getSettings().apiBase, store.getFeedUuid(), tid);
    const subscribedIds = res.ok ? store.markSubscribed(tid, true) : store.getSubscribedIds();
    const watchMap =
      res.ok && typeof replyCount === 'number'
        ? store.markFeedRead(tid, replyCount)
        : store.getFeedWatchMap();
    return { ...res, subscribedIds, watchMap };
  });
  ipcMain.handle('api:del-feed', async (_e, tid: number) => {
    const res = await nmbApi.delFeed(store.getSettings().apiBase, store.getFeedUuid(), tid);
    const subscribedIds = res.ok ? store.markSubscribed(tid, false) : store.getSubscribedIds();
    return { ...res, subscribedIds, watchMap: store.getFeedWatchMap() };
  });
  ipcMain.handle('api:post-thread', async (_e, payload) => {
    const settings = store.getSettings();
    const userhash = store.getCookiePlain(payload.cookieId);
    if (!userhash) {
      return { ok: false, message: '请先添加并选择一块饼干后再发串' };
    }
    return nmbApi.postThread({
      apiBase: settings.apiBase,
      webBase: settings.webBase,
      fid: payload.fid,
      title: payload.title,
      content: payload.content,
      name: payload.name,
      email: payload.email,
      water: Boolean(payload.water),
      image: payload.image,
      userhash,
    });
  });
  ipcMain.handle('api:reply-thread', async (_e, payload) => {
    const settings = store.getSettings();
    const userhash = store.getCookiePlain(payload.cookieId);
    if (!userhash) {
      return { ok: false, message: '请先添加并选择一块饼干后再回复' };
    }
    return nmbApi.replyThread({
      apiBase: settings.apiBase,
      webBase: settings.webBase,
      resto: payload.resto,
      title: payload.title,
      content: payload.content,
      name: payload.name,
      email: payload.email,
      water: Boolean(payload.water),
      image: payload.image,
      userhash,
    });
  });
  ipcMain.handle('api:fetch-live-kaomoji', () => nmbApi.fetchLiveKaomoji(store.getSettings().webBase));
  ipcMain.handle('api:get-report-reasons', () => nmbApi.fetchReportReasons(store.getSettings().webBase));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ['https://image.nmb.best/*', 'https://*.nmb.best/*', 'https://*.nmbxd1.com/*'] },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        if (details.resourceType === 'image') {
          headers.Referer = 'https://www.nmbxd1.com/';
        }
        callback({ requestHeaders: headers });
      },
    );

    feedWatcher = new FeedWatcher((payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('feed:watch-updated', payload);
      }
    });

    agentBridge = new AgentBridgeServer(
      () => mainWindow,
      (status) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('agent:status-changed', status);
        }
      },
    );

    setupMemberCookieWatcher();
    registerIpc();
    registerMacApplicationMenu();
    createMainWindow();
    feedWatcher.start();
    void agentBridge.syncWithSettings();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    getStore().flushReadingProgress();
    feedWatcher?.stop();
    void agentBridge?.stop();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
