export type ThemeMode = 'light' | 'dark' | 'system' | 'green' | 'sepia';
export type ResolvedTheme = 'light' | 'dark' | 'green' | 'sepia';
export type FontSizeMode = 'sm' | 'md' | 'lg';
export type FeedWatchMode = 'all' | 'po';
export type PoFilterMode = 'all' | 'po-only' | 'exclude-po';

export interface ForumItem {
  id: string;
  fgroup?: string;
  sort?: string;
  name: string;
  showName?: string;
  msg?: string;
  interval?: string;
  safe_mode?: string;
  auto_delete?: string;
  thread_count?: string;
  permission_level?: string;
  forum_fuse_id?: string;
  createdAt?: string;
  updateAt?: string;
  status?: string;
}

export interface ForumGroup {
  id: string;
  sort?: string;
  name: string;
  status?: string;
  forums: ForumItem[];
}

export interface TimelineItem {
  id: number;
  name: string;
  display_name?: string;
  notice?: string;
  max_page?: number;
}

export interface PostItem {
  id: number;
  fid?: number;
  ReplyCount?: number;
  img?: string;
  ext?: string;
  now: string;
  user_hash: string;
  name?: string;
  title?: string;
  content: string;
  sage?: number;
  admin?: number;
  Hide?: number;
  status?: string;
  Replies?: PostItem[];
  RemainReplies?: number;
}

export interface PublicCookie {
  id: string;
  label: string;
  /** Official 7-char short cookie name from Xdao /Member (e.g. AbCd123) */
  cookieName: string;
  /** Optional custom special name assigned by user; empty => render "🍪" + cookieName */
  customLabel: string;
  maskedHash: string;
  addedAt: number;
}

export interface MyThreadRecord {
  id: number;
  fid: number;
  forumName: string;
  cookieId: string;
  cookieName: string;
  cookieLabel: string;
  title: string;
  snippet: string;
  hasImage: boolean;
  replyCount?: number;
  createdAt: number;
}

export interface MyReplyRecord {
  recordId: string;
  threadId: number;
  replyId?: number;
  pageHint: number;
  fid: number;
  forumName: string;
  threadTitle: string;
  threadSnippet: string;
  cookieId: string;
  cookieName: string;
  cookieLabel: string;
  title: string;
  content: string;
  hasImage: boolean;
  createdAt: number;
}

export interface FeedWatchEntry {
  mode: FeedWatchMode;
  lastReadReplyCount: number | null;
  lastCheckedReplyCount: number | null;
  lastReadPoReplyId: number;
  lastCheckedPoReplyId: number;
  lastKnownPoPage: number;
  hasUnread: boolean;
  unreadReason?: FeedWatchMode;
  unreadDelta: number;
  lastCheckedAt: number;
}

export interface FeedWatcherStatus {
  checking: boolean;
  lastRunAt: number;
  lastError: string | null;
  backoffMultiplier: number;
  checkedCount: number;
  totalToCheck: number;
}

export interface AgentBridgeStatus {
  enabled: boolean;
  running: boolean;
  host: string;
  port: number;
  allowScreenshot: boolean;
  error: string | null;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: FontSizeMode;
  hideTips: boolean;
  defaultWatermark: boolean;
  apiBase: string;
  webBase: string;
  blockedCookies: string[];
  blockedKeywords: string[];
  blockedForums: number[];
  imageSaveDir: string;
  recentKaomoji: string[];
  sidebarCollapsed: boolean;
  detailWidth: number;
  expandedGroups: string[];
  feedCheckIntervalMin: number;
  feedDefaultWatchMode: FeedWatchMode;
  agentBridgeEnabled: boolean;
  agentBridgePort: number;
  agentBridgeToken: string;
  agentBridgeAllowScreenshot: boolean;
}

export interface HistoryItem {
  id: number;
  fid: number;
  forumName: string;
  user_hash: string;
  title: string;
  snippet: string;
  img: string;
  ext: string;
  now: string;
  replyCount: number;
  visitedAt: number;
}

export interface ReadingPosition {
  threadId: number;
  page: number;
  floorId: number;
}

export interface ReadingProgressEntry extends ReadingPosition {
  updatedAt: number;
}

export interface DraftImageMeta {
  fileName: string;
  origName: string;
  mimeType: string;
  size: number;
}

export interface DraftItem {
  id: string;
  title: string;
  content: string;
  image: DraftImageMeta | null;
  thumbDataUrl?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ImageUploadDraft {
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string;
  size: number;
}

export type NavTarget =
  | { kind: 'timeline'; id: number; name: string; notice?: string; maxPage?: number }
  | { kind: 'forum'; id: number; name: string; msg?: string }
  | { kind: 'feed'; name: string }
  | { kind: 'myposts'; name: string }
  | { kind: 'history'; name: string };

export interface ToastMessage {
  id: number;
  type: 'info' | 'success' | 'error';
  text: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface DraftReplySignal {
  seq: number;
  content: string;
  title?: string;
  append?: boolean;
}

export interface DraftThreadSignal {
  seq: number;
  fid?: number;
  title: string;
  content: string;
  reportTargetId?: number;
}

export interface FukongdaoBridge {
  platform: string;
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  };
  app: {
    onRefreshView: (cb: () => void) => () => void;
    openExternal: (url: string) => Promise<void>;
    getImageSaveDir: () => Promise<{ currentDir: string; defaultDir: string; isDefault: boolean }>;
    pickImageSaveDir: () => Promise<{
      ok: boolean;
      canceled?: boolean;
      dir?: string;
      isDefault?: boolean;
      settings?: AppSettings;
      error?: string;
    }>;
    openFolder: (dirPath?: string) => Promise<{ ok: boolean; dir?: string; notice?: string; error?: string }>;
    saveImage: (url: string, suggestedName?: string) => Promise<{
      ok: boolean;
      filePath?: string;
      canceled?: boolean;
      notice?: string;
      error?: string;
    }>;
    copyImage: (url: string) => Promise<{
      ok: boolean;
      needsCanvasConvert?: boolean;
      dataUrl?: string;
      error?: string;
    }>;
    copyImageDataUrl: (dataUrl: string) => Promise<{ ok: boolean; error?: string }>;
    copyText: (text: string) => Promise<void>;
  };
  drafts: {
    list: () => Promise<DraftItem[]>;
    save: (input: {
      title?: string;
      content?: string;
      image?: { name: string; mimeType: string; base64: string; size?: number } | null;
    }) => Promise<{ ok: boolean; draft?: DraftItem; drafts: DraftItem[]; error?: string }>;
    load: (id: string) => Promise<{
      ok: boolean;
      draft?: DraftItem;
      image?: ImageUploadDraft | null;
      imageMissing?: boolean;
      error?: string;
    }>;
    delete: (id: string) => Promise<DraftItem[]>;
  };
  readingProgress: {
    getAll: () => Promise<Record<string, ReadingProgressEntry>>;
    save: (position: ReadingPosition) => Promise<{ entry: ReadingProgressEntry; evictedThreadId?: number }>;
  };
  store: {
    getSettings: () => Promise<AppSettings>;
    updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
    rotateAgentToken: () => Promise<AppSettings>;
    getFeedUuid: () => Promise<string>;
    setFeedUuid: (uuid: string) => Promise<string>;
    getSubscribedIds: () => Promise<number[]>;
    getFeedWatchMap: () => Promise<Record<string, FeedWatchEntry>>;
    setFeedWatchMode: (tid: number, mode: FeedWatchMode) => Promise<Record<string, FeedWatchEntry>>;
    markFeedRead: (tid: number, replyCount?: number, latestPoReplyId?: number) => Promise<Record<string, FeedWatchEntry>>;
    markAllFeedsRead: () => Promise<Record<string, FeedWatchEntry>>;
    getMyPosts: () => Promise<{ threads: MyThreadRecord[]; replies: MyReplyRecord[] }>;
    addMyThread: (record: MyThreadRecord) => Promise<MyThreadRecord[]>;
    updateMyThreadReplyCount: (tid: number, replyCount: number) => Promise<MyThreadRecord[] | null>;
    removeMyThread: (tid: number) => Promise<MyThreadRecord[]>;
    addMyReply: (record: Omit<MyReplyRecord, 'recordId'>) => Promise<{ record: MyReplyRecord; replies: MyReplyRecord[] }>;
    attachReplyId: (recordId: string, replyId: number, pageHint?: number) => Promise<MyReplyRecord[]>;
    removeMyReply: (recordId: string) => Promise<MyReplyRecord[]>;
    getHistory: () => Promise<HistoryItem[]>;
    pushHistory: (item: Omit<HistoryItem, 'visitedAt'>) => Promise<HistoryItem[]>;
    clearHistory: () => Promise<HistoryItem[]>;
  };
  cookies: {
    list: () => Promise<{ cookies: PublicCookie[]; activeCookieId: string | null }>;
    add: (
      rawInput: string,
      customLabel?: string,
      cookieNameHint?: string,
    ) => Promise<{ cookies: PublicCookie[]; activeCookieId: string | null; added: PublicCookie; duplicate: boolean; nameUpdated: boolean }>;
    rename: (id: string, customLabel: string) => Promise<{ cookies: PublicCookie[]; activeCookieId: string | null }>;
    setShortName: (id: string, cookieName: string) => Promise<{ cookies: PublicCookie[]; activeCookieId: string | null }>;
    remove: (id: string) => Promise<{ cookies: PublicCookie[]; activeCookieId: string | null }>;
    setActive: (id: string | null) => Promise<{ cookies: PublicCookie[]; activeCookieId: string | null }>;
    openLoginWindow: () => Promise<{ opened: boolean }>;
    readLoginWindowCookie: () => Promise<{ found: boolean; maskedHash?: string; cookieName?: string }>;
    saveLoginWindowCookie: (customLabel?: string) => Promise<{
      ok: boolean;
      error?: string;
      cookies?: PublicCookie[];
      activeCookieId?: string | null;
      added?: PublicCookie;
      duplicate?: boolean;
      nameUpdated?: boolean;
    }>;
    syncFromLoginWindow: () => Promise<{
      ok: boolean;
      message: string;
      addedCount?: number;
      updatedCount?: number;
      totalFound?: number;
      cookies?: PublicCookie[];
      activeCookieId?: string | null;
    }>;
    closeLoginWindow: () => Promise<void>;
    onLoginCookieDetected: (cb: (info: { maskedHash: string; cookieName?: string }) => void) => () => void;
    onLoginWindowClosed: (cb: () => void) => () => void;
  };
  feedWatcher: {
    getStatus: () => Promise<FeedWatcherStatus>;
    checkNow: (opts?: { manual?: boolean; onlyMissingBaseline?: boolean }) => Promise<{
      started: boolean;
      message: string;
      status: FeedWatcherStatus;
    }>;
    onUpdated: (
      cb: (payload: {
        watchMap: Record<string, FeedWatchEntry>;
        subscribedIds: number[];
        status: FeedWatcherStatus;
      }) => void,
    ) => () => void;
  };
  agent: {
    getStatus: () => Promise<AgentBridgeStatus>;
    onStatusChanged: (cb: (status: AgentBridgeStatus) => void) => () => void;
    onRpcRequest: (cb: (req: { reqId: string; action: string; payload?: unknown }) => void) => () => void;
    sendRpcReply: (msg: { reqId: string; ok: boolean; data?: unknown; error?: string }) => void;
  };
  api: {
    getCDNPath: () => Promise<string>;
    getForumList: () => Promise<ForumGroup[]>;
    getTimelineList: () => Promise<TimelineItem[]>;
    getTimeline: (id: number, page: number) => Promise<PostItem[]>;
    getForumThreads: (fid: number, page: number) => Promise<PostItem[]>;
    getThread: (id: number, page: number) => Promise<PostItem>;
    getThreadPo: (id: number, page: number) => Promise<PostItem>;
    getRef: (id: number) => Promise<PostItem>;
    getFeed: (page: number, uuidOverride?: string) => Promise<PostItem[]>;
    addFeed: (
      tid: number,
      replyCount?: number,
    ) => Promise<{ ok: boolean; message: string; subscribedIds: number[]; watchMap: Record<string, FeedWatchEntry> }>;
    delFeed: (
      tid: number,
    ) => Promise<{ ok: boolean; message: string; subscribedIds: number[]; watchMap: Record<string, FeedWatchEntry> }>;
    postThread: (payload: {
      fid: number;
      title?: string;
      content: string;
      name?: string;
      email?: string;
      water: boolean;
      cookieId?: string | null;
      image?: { name: string; mimeType: string; base64: string } | null;
    }) => Promise<{ ok: boolean; message: string; threadId?: number }>;
    replyThread: (payload: {
      resto: number;
      title?: string;
      content: string;
      name?: string;
      email?: string;
      water: boolean;
      cookieId?: string | null;
      image?: { name: string; mimeType: string; base64: string } | null;
    }) => Promise<{ ok: boolean; message: string }>;
    fetchLiveKaomoji: () => Promise<string[]>;
    getReportReasons: () => Promise<{ reasons: string[]; source: 'live' | 'cache' | 'fallback' }>;
  };
}

declare global {
  interface Window {
    fukongdao: FukongdaoBridge;
  }
}
