import { contextBridge, ipcRenderer } from 'electron';
import type { ReadingProgressEntry } from './store';

const bridge = {
  platform: process.platform,
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizedChange: (cb: (maximized: boolean) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
      ipcRenderer.on('window:maximized-changed', listener);
      return () => ipcRenderer.removeListener('window:maximized-changed', listener);
    },
  },
  app: {
    onRefreshView: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on('app:refresh-view', listener);
      return () => ipcRenderer.removeListener('app:refresh-view', listener);
    },
    openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),
    getImageSaveDir: () => ipcRenderer.invoke('app:get-image-save-dir'),
    pickImageSaveDir: () => ipcRenderer.invoke('app:pick-image-save-dir'),
    openFolder: (dirPath?: string) => ipcRenderer.invoke('app:open-folder', dirPath),
    saveImage: (url: string, suggestedName?: string) => ipcRenderer.invoke('app:save-image', url, suggestedName),
    copyImage: (url: string) => ipcRenderer.invoke('app:copy-image', url),
    copyImageDataUrl: (dataUrl: string) => ipcRenderer.invoke('app:copy-image-dataurl', dataUrl),
    copyText: (text: string) => ipcRenderer.invoke('app:copy-text', text),
  },
  drafts: {
    list: () => ipcRenderer.invoke('drafts:list'),
    save: (input: {
      title?: string;
      content?: string;
      image?: { name: string; mimeType: string; base64: string; size?: number } | null;
    }) => ipcRenderer.invoke('drafts:save', input),
    load: (id: string) => ipcRenderer.invoke('drafts:load', id),
    delete: (id: string) => ipcRenderer.invoke('drafts:delete', id),
  },
  readingProgress: {
    getAll: () => ipcRenderer.invoke('readingProgress:getAll'),
    save: (position: Omit<ReadingProgressEntry, 'updatedAt'>) =>
      ipcRenderer.invoke('readingProgress:save', position),
  },
  store: {
    getSettings: () => ipcRenderer.invoke('store:get-settings'),
    updateSettings: (patch: Record<string, unknown>) => ipcRenderer.invoke('store:update-settings', patch),
    rotateAgentToken: () => ipcRenderer.invoke('store:rotate-agent-token'),
    getFeedUuid: () => ipcRenderer.invoke('store:get-feed-uuid'),
    setFeedUuid: (uuid: string) => ipcRenderer.invoke('store:set-feed-uuid', uuid),
    getSubscribedIds: () => ipcRenderer.invoke('store:get-subscribed-ids'),
    getFeedWatchMap: () => ipcRenderer.invoke('store:get-feed-watch'),
    setFeedWatchMode: (tid: number, mode: 'all' | 'po') => ipcRenderer.invoke('store:set-feed-watch-mode', tid, mode),
    markFeedRead: (tid: number, replyCount?: number, latestPoReplyId?: number) =>
      ipcRenderer.invoke('store:mark-feed-read', tid, replyCount, latestPoReplyId),
    markAllFeedsRead: () => ipcRenderer.invoke('store:mark-all-feeds-read'),
    getMyPosts: () => ipcRenderer.invoke('store:get-my-posts'),
    addMyThread: (record: Record<string, unknown>) => ipcRenderer.invoke('store:add-my-thread', record),
    updateMyThreadReplyCount: (tid: number, replyCount: number) =>
      ipcRenderer.invoke('store:update-my-thread-reply-count', tid, replyCount),
    removeMyThread: (tid: number) => ipcRenderer.invoke('store:remove-my-thread', tid),
    addMyReply: (record: Record<string, unknown>) => ipcRenderer.invoke('store:add-my-reply', record),
    attachReplyId: (recordId: string, replyId: number, pageHint?: number) =>
      ipcRenderer.invoke('store:attach-reply-id', recordId, replyId, pageHint),
    removeMyReply: (recordId: string) => ipcRenderer.invoke('store:remove-my-reply', recordId),
    getHistory: () => ipcRenderer.invoke('store:get-history'),
    pushHistory: (item: Record<string, unknown>) => ipcRenderer.invoke('store:push-history', item),
    clearHistory: () => ipcRenderer.invoke('store:clear-history'),
  },
  cookies: {
    list: () => ipcRenderer.invoke('cookies:list'),
    add: (rawInput: string, customLabel?: string, cookieNameHint?: string) =>
      ipcRenderer.invoke('cookies:add', rawInput, customLabel, cookieNameHint),
    rename: (id: string, customLabel: string) => ipcRenderer.invoke('cookies:rename', id, customLabel),
    setShortName: (id: string, cookieName: string) => ipcRenderer.invoke('cookies:set-short-name', id, cookieName),
    remove: (id: string) => ipcRenderer.invoke('cookies:remove', id),
    setActive: (id: string | null) => ipcRenderer.invoke('cookies:set-active', id),
    openLoginWindow: () => ipcRenderer.invoke('cookies:open-login-window'),
    readLoginWindowCookie: () => ipcRenderer.invoke('cookies:read-login-cookie'),
    saveLoginWindowCookie: (customLabel?: string) => ipcRenderer.invoke('cookies:save-login-cookie', customLabel),
    syncFromLoginWindow: () => ipcRenderer.invoke('cookies:sync-from-login'),
    closeLoginWindow: () => ipcRenderer.invoke('cookies:close-login-window'),
    onLoginCookieDetected: (cb: (info: { maskedHash: string; cookieName?: string }) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, info: { maskedHash: string; cookieName?: string }) => cb(info);
      ipcRenderer.on('cookies:login-detected', listener);
      return () => ipcRenderer.removeListener('cookies:login-detected', listener);
    },
    onLoginWindowClosed: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on('cookies:login-closed', listener);
      return () => ipcRenderer.removeListener('cookies:login-closed', listener);
    },
  },
  feedWatcher: {
    getStatus: () => ipcRenderer.invoke('feed:get-status'),
    checkNow: (opts?: { manual?: boolean; onlyMissingBaseline?: boolean }) =>
      ipcRenderer.invoke('feed:check-now', opts),
    onUpdated: (cb: (payload: unknown) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, payload: unknown) => cb(payload);
      ipcRenderer.on('feed:watch-updated', listener);
      return () => ipcRenderer.removeListener('feed:watch-updated', listener);
    },
  },
  agent: {
    getStatus: () => ipcRenderer.invoke('agent:get-status'),
    onStatusChanged: (cb: (status: unknown) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, status: unknown) => cb(status);
      ipcRenderer.on('agent:status-changed', listener);
      return () => ipcRenderer.removeListener('agent:status-changed', listener);
    },
    onRpcRequest: (cb: (req: { reqId: string; action: string; payload?: unknown }) => void) => {
      const listener = (
        _e: Electron.IpcRendererEvent,
        req: { reqId: string; action: string; payload?: unknown },
      ) => cb(req);
      ipcRenderer.on('agent:rpc-request', listener);
      return () => ipcRenderer.removeListener('agent:rpc-request', listener);
    },
    sendRpcReply: (msg: { reqId: string; ok: boolean; data?: unknown; error?: string }) => {
      ipcRenderer.send('agent:rpc-reply', msg);
    },
  },
  api: {
    getCDNPath: () => ipcRenderer.invoke('api:get-cdn'),
    getForumList: () => ipcRenderer.invoke('api:get-forum-list'),
    getTimelineList: () => ipcRenderer.invoke('api:get-timeline-list'),
    getTimeline: (id: number, page: number) => ipcRenderer.invoke('api:get-timeline', id, page),
    getForumThreads: (fid: number, page: number) => ipcRenderer.invoke('api:get-forum-threads', fid, page),
    getThread: (id: number, page: number) => ipcRenderer.invoke('api:get-thread', id, page),
    getThreadPo: (id: number, page: number) => ipcRenderer.invoke('api:get-thread-po', id, page),
    getRef: (id: number) => ipcRenderer.invoke('api:get-ref', id),
    getFeed: (page: number, uuidOverride?: string) => ipcRenderer.invoke('api:get-feed', page, uuidOverride),
    addFeed: (tid: number, replyCount?: number) => ipcRenderer.invoke('api:add-feed', tid, replyCount),
    delFeed: (tid: number) => ipcRenderer.invoke('api:del-feed', tid),
    postThread: (payload: {
      fid: number;
      title?: string;
      content: string;
      name?: string;
      email?: string;
      water: boolean;
      cookieId?: string | null;
      image?: { name: string; mimeType: string; base64: string } | null;
    }) => ipcRenderer.invoke('api:post-thread', payload),
    replyThread: (payload: {
      resto: number;
      title?: string;
      content: string;
      name?: string;
      email?: string;
      water: boolean;
      cookieId?: string | null;
      image?: { name: string; mimeType: string; base64: string } | null;
    }) => ipcRenderer.invoke('api:reply-thread', payload),
    fetchLiveKaomoji: () => ipcRenderer.invoke('api:fetch-live-kaomoji'),
    getReportReasons: () => ipcRenderer.invoke('api:get-report-reasons'),
  },
};

contextBridge.exposeInMainWorld('fukongdao', bridge);
