import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { X } from 'lucide-react';
import { OFFICIAL_KAOMOJI } from './data/kaomoji';
import type {
  AgentBridgeStatus,
  AppSettings,
  DraftItem,
  DraftReplySignal,
  DraftThreadSignal,
  FeedWatchEntry,
  FeedWatcherStatus,
  FeedWatchMode,
  ForumGroup,
  HistoryItem,
  ImageUploadDraft,
  MyReplyRecord,
  MyThreadRecord,
  NavTarget,
  PoFilterMode,
  PostItem,
  PublicCookie,
  ReadingPosition,
  ReadingProgressEntry,
  ResolvedTheme,
  ThemeMode,
  TimelineItem,
  ToastMessage,
} from './types/nmb';
import { getForumDisplayName, isTipsPost, stripHtmlToText, stripTagsInline } from './utils/format';
import { ConfirmDialogConfig, ConfirmModal } from './components/ConfirmModal';
import { CookieModal } from './components/CookieModal';
import { ImageLightbox, LightboxImage } from './components/ImageLightbox';
import { DUTY_ROOM_FID, NewThreadModal } from './components/NewThreadModal';
import { RefPopover, RefPreviewState } from './components/RefPopover';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { REPLIES_PER_PAGE, ThreadDetail } from './components/ThreadDetail';
import type { DetailPosition, PageDirection, PageLoad } from './components/ThreadDetail';
import { ThreadList } from './components/ThreadList';
import { TitleBar } from './components/TitleBar';

const FEED_PAGE_SIZE = 10;

const EMPTY_DETAIL_REPLIES = {
  replies: [] as PostItem[],
  replyPageMap: {} as Record<number, number>,
  minLoadedPage: 1,
  maxLoadedPage: 1,
  poHasNextPage: false,
};

type DetailLoadOptions =
  | {
      direction?: undefined;
      preview?: PostItem;
      position?: DetailPosition;
      recordVisit?: boolean;
    }
  | { direction: PageDirection; beforePrepend?: () => void };

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  fontSize: 'md',
  hideTips: true,
  defaultWatermark: true,
  apiBase: 'https://api.nmb.best',
  webBase: 'https://www.nmbxd1.com',
  blockedCookies: [],
  blockedKeywords: [],
  blockedForums: [],
  imageSaveDir: '',
  recentKaomoji: [],
  sidebarCollapsed: false,
  detailWidth: 560,
  expandedGroups: ['__timeline__', '4'],
  feedCheckIntervalMin: 15,
  feedDefaultWatchMode: 'all',
  agentBridgeEnabled: false,
  agentBridgePort: 17865,
  agentBridgeToken: '',
  agentBridgeAllowScreenshot: false,
};

const DEFAULT_NAV: NavTarget = {
  kind: 'timeline',
  id: 1,
  name: '综合线',
  notice: '不包含部分特殊版块',
  maxPage: 20,
};

function resolveTheme(mode: ThemeMode, systemDark: boolean): ResolvedTheme {
  if (mode === 'system') return systemDark ? 'dark' : 'light';
  return mode;
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );
  const [cdnBase, setCdnBase] = useState('https://image.nmb.best/');
  const [timelines, setTimelines] = useState<TimelineItem[]>([
    { id: 1, name: '综合线', display_name: '综合线', notice: '不包含部分特殊版块', max_page: 20 },
  ]);
  const [forumGroups, setForumGroups] = useState<ForumGroup[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [cookies, setCookies] = useState<PublicCookie[]>([]);
  const [activeCookieId, setActiveCookieId] = useState<string | null>(null);
  const [feedUuid, setFeedUuid] = useState('');
  const [subscribedIds, setSubscribedIds] = useState<number[]>([]);
  const [feedWatchMap, setFeedWatchMap] = useState<Record<string, FeedWatchEntry>>({});
  const [feedWatcherStatus, setFeedWatcherStatus] = useState<FeedWatcherStatus | null>(null);
  const [agentStatus, setAgentStatus] = useState<AgentBridgeStatus | null>(null);
  const [myThreads, setMyThreads] = useState<MyThreadRecord[]>([]);
  const [myReplies, setMyReplies] = useState<MyReplyRecord[]>([]);
  const [myPostsTab, setMyPostsTab] = useState<'threads' | 'replies'>('threads');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [reportReasons, setReportReasons] = useState<string[]>([]);
  const [reportTargetId, setReportTargetId] = useState<number | null>(null);
  const [kaomojiList, setKaomojiList] = useState<string[]>(() => [...OFFICIAL_KAOMOJI]);

  // Center column state
  const [activeNav, setActiveNav] = useState<NavTarget>(DEFAULT_NAV);
  const [threads, setThreads] = useState<PostItem[]>([]);
  const [listPage, setListPage] = useState(1);
  const [listHasMore, setListHasMore] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [listLoadingMore, setListLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [listLoadMoreError, setListLoadMoreError] = useState<string | null>(null);
  const listBusyRef = useRef(false);

  // Right split pane (thread detail) state
  const [selectedThreadId, setSelectedThreadId] = useState<number | null>(null);
  const [detailThread, setDetailThread] = useState<PostItem | null>(null);
  const [detailRange, setDetailRange] = useState(EMPTY_DETAIL_REPLIES);
  const { replies: detailReplies } = detailRange;
  const [detailPage, setDetailPage] = useState(1);
  const [poFilterMode, setPoFilterMode] = useState<PoFilterMode>('all');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailLoadingMore, setDetailLoadingMore] = useState<PageLoad | null>(null);
  const [detailPageErrors, setDetailPageErrors] = useState<Partial<Record<PageDirection, number>>>({});
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailPosition, setDetailPosition] = useState<DetailPosition | null>(null);
  const [quoteSignal, setQuoteSignal] = useState<{ id: number; seq: number } | null>(null);
  const [draftReplySignal, setDraftReplySignal] = useState<DraftReplySignal | null>(null);
  const [draftThreadSignal, setDraftThreadSignal] = useState<DraftThreadSignal | null>(null);
  const [detailWidth, setDetailWidth] = useState(560);

  // Overlays & modals
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [cookieModalOpen, setCookieModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsOpenAdvanced, setSettingsOpenAdvanced] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmDialogConfig | null>(null);
  const [refPreview, setRefPreview] = useState<RefPreviewState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toastSeqRef = useRef(0);
  const quoteSeqRef = useRef(0);
  const draftSeqRef = useRef(0);
  const refHideTimerRef = useRef<number | null>(null);
  const refReqSeqRef = useRef(0);
  const listReqSeqRef = useRef(0);
  const detailReqSeqRef = useRef(0);
  const activeDetailIdRef = useRef<number | null>(null);
  const detailBusyRef = useRef(false);
  const detailRetryRef = useRef<{ page: number; isPoOnly: boolean; options: DetailLoadOptions } | null>(null);
  const readingProgressRef = useRef<Record<string, ReadingProgressEntry> | null>(null);
  const readingProgressLoadRef = useRef<Promise<void> | null>(null);
  const pendingReadingProgressRef = useRef<Record<string, ReadingPosition>>({});
  const resizingRef = useRef(false);
  const pendingReplyMatchRef = useRef<{
    recordId: string;
    threadId: number;
    cookieName: string;
    snippet: string;
  } | null>(null);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (
      type: 'info' | 'success' | 'error',
      text: string,
      action?: { label: string; onClick: () => void },
      durationMs?: number,
    ) => {
      const id = ++toastSeqRef.current;
      setToasts((prev) => [...prev.slice(-3), { id, type, text, action }]);
      const duration = durationMs ?? (action ? 5000 : type === 'error' ? 7000 : 2800);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    },
    [],
  );

  const loadReadingProgress = useCallback(() => {
    readingProgressLoadRef.current ??= window.fukongdao.readingProgress.getAll()
      .then((entries) => { readingProgressRef.current = entries; })
      .catch((err) => {
        console.error('Failed to load reading progress:', err);
        readingProgressRef.current = {};
      });
    return readingProgressLoadRef.current;
  }, []);

  const saveReadingProgress = useCallback((position: ReadingPosition) => {
    const { threadId, page, floorId } = position;
    const pending = pendingReadingProgressRef.current;
    const latest = pending[threadId] ?? readingProgressRef.current?.[threadId];
    if (latest?.page === page && latest.floorId === floorId) return;
    pending[threadId] = position;
    window.fukongdao.readingProgress.save(position)
      .then(({ entry, evictedThreadId }) => {
        const entries = readingProgressRef.current ??= {};
        entries[threadId] = entry;
        if (evictedThreadId !== undefined) delete entries[evictedThreadId];
      })
      .catch((err) => console.error('Failed to save reading progress:', err))
      .finally(() => {
        if (pending[threadId] === position) delete pending[threadId];
      });
  }, []);

  const handleReadingRestored = useCallback(() => {
    notify('info', '已跳转至上次阅读位置', undefined, 5000);
  }, [notify]);

  // Watch system dark mode
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme = resolveTheme(settings.theme, systemDark);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    window.fukongdao?.store
      .updateSettings(patch)
      .then((saved) => setSettings(saved))
      .catch(() => {});
  }, []);

  const forumNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of forumGroups) {
      for (const f of g.forums || []) {
        const id = Number(f.id);
        if (id > 0) map.set(id, getForumDisplayName(f.name, f.showName));
      }
    }
    return map;
  }, [forumGroups]);

  const subscribedSet = useMemo(() => new Set(subscribedIds), [subscribedIds]);

  const unreadFeedCount = useMemo(() => {
    let count = 0;
    for (const id of subscribedIds) {
      if (feedWatchMap[String(id)]?.hasUnread) count++;
    }
    return count;
  }, [subscribedIds, feedWatchMap]);

  // Initial bootstrap + subscribe to background watcher & agent status events
  useEffect(() => {
    let cancelled = false;
    void loadReadingProgress();
    async function init() {
      try {
        const [savedSettings, cookieState, uuid, subIds, watchMap, fStatus, aStatus, myPosts, hist, savedDrafts] =
          await Promise.all([
            window.fukongdao.store.getSettings(),
            window.fukongdao.cookies.list(),
            window.fukongdao.store.getFeedUuid(),
            window.fukongdao.store.getSubscribedIds(),
            window.fukongdao.store.getFeedWatchMap(),
            window.fukongdao.feedWatcher.getStatus(),
            window.fukongdao.agent.getStatus(),
            window.fukongdao.store.getMyPosts(),
            window.fukongdao.store.getHistory(),
            window.fukongdao.drafts.list(),
          ]);
        if (cancelled) return;
        setSettings(savedSettings);
        setDetailWidth(savedSettings.detailWidth || 560);
        setCookies(cookieState.cookies);
        setActiveCookieId(cookieState.activeCookieId);
        setFeedUuid(uuid);
        setSubscribedIds(subIds);
        setFeedWatchMap(watchMap);
        setFeedWatcherStatus(fStatus);
        setAgentStatus(aStatus);
        setMyThreads(myPosts.threads);
        setMyReplies(myPosts.replies);
        setHistory(hist);
        setDrafts(savedDrafts);
      } catch (err) {
        console.error('Init store error:', err);
      }

      setLoadingMeta(true);
      try {
        const [cdn, tlList, fGroups] = await Promise.all([
          window.fukongdao.api.getCDNPath(),
          window.fukongdao.api.getTimelineList(),
          window.fukongdao.api.getForumList(),
        ]);
        if (cancelled) return;
        setCdnBase(cdn);
        if (Array.isArray(tlList) && tlList.length > 0) {
          setTimelines(tlList);
        }
        if (Array.isArray(fGroups)) {
          setForumGroups(fGroups);
        }
        // Lazily fetch official report reasons in background (#21)
        window.fukongdao.api
          .getReportReasons()
          .then((res) => {
            if (!cancelled && Array.isArray(res.reasons) && res.reasons.length > 0) {
              setReportReasons(res.reasons);
            }
          })
          .catch(() => {});
      } catch (err) {
        if (!cancelled) {
          notify('error', `拉取板块列表失败：${err instanceof Error ? err.message : String(err)}`);
        }
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    }
    void init();

    const offWatch = window.fukongdao.feedWatcher.onUpdated((payload) => {
      setFeedWatchMap(payload.watchMap);
      setSubscribedIds(payload.subscribedIds);
      setFeedWatcherStatus(payload.status);
    });
    const offAgent = window.fukongdao.agent.onStatusChanged((status) => {
      setAgentStatus(status);
    });

    return () => {
      cancelled = true;
      offWatch();
      offAgent();
    };
  }, [loadReadingProgress, notify]);

  // Fetch center thread list
  const fetchList = useCallback(async (nav: NavTarget, targetPage: number, append: boolean) => {
    if (nav.kind === 'history' || nav.kind === 'myposts') return;
    if (append && listBusyRef.current) return;
    const reqId = ++listReqSeqRef.current;
    listBusyRef.current = true;
    if (append) {
      setListLoadingMore(true);
      setListLoadMoreError(null);
    } else {
      setListLoading(true);
      setListError(null);
      setListLoadMoreError(null);
    }

    try {
      let items: PostItem[] = [];
      if (nav.kind === 'timeline') {
        items = await window.fukongdao.api.getTimeline(nav.id, targetPage);
      } else if (nav.kind === 'forum') {
        items = await window.fukongdao.api.getForumThreads(nav.id, targetPage);
      } else if (nav.kind === 'feed') {
        items = await window.fukongdao.api.getFeed(targetPage);
        if (targetPage === 1) {
          const [updatedIds, latestWatch] = await Promise.all([
            window.fukongdao.store.getSubscribedIds(),
            window.fukongdao.store.getFeedWatchMap(),
          ]);
          if (reqId === listReqSeqRef.current) {
            setSubscribedIds(updatedIds);
            setFeedWatchMap(latestWatch);
            // Gently fill missing ReplyCount baselines for newly visible subscriptions (#15)
            const hasMissing = items.some((it) => {
              const e = latestWatch[String(it.id)];
              return typeof it.ReplyCount !== 'number' && (!e || e.lastCheckedReplyCount === null);
            });
            if (hasMissing) {
              void window.fukongdao.feedWatcher.checkNow({ manual: false, onlyMissingBaseline: true });
            }
          }
        }
      }
      if (reqId !== listReqSeqRef.current) return;

      setListPage(targetPage);
      const reachedMax = nav.kind === 'timeline' && nav.maxPage ? targetPage >= nav.maxPage : false;
      // Fix #15: do not show "加载第 2 页" when "我的订阅" returns fewer than a full page
      const maybeMore =
        nav.kind === 'feed' ? items.length >= FEED_PAGE_SIZE : !reachedMax && items.length > 0;
      setListHasMore(maybeMore);

      if (append) {
        setThreads((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const fresh = items.filter((it) => !seen.has(it.id));
          if (fresh.length === 0) setListHasMore(false);
          return [...prev, ...fresh];
        });
      } else {
        setThreads(items);
      }
    } catch (err) {
      if (reqId !== listReqSeqRef.current) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (append) setListLoadMoreError(msg);
      else setListError(msg);
    } finally {
      if (reqId === listReqSeqRef.current) {
        listBusyRef.current = false;
        setListLoading(false);
        setListLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    if (activeNav.kind === 'history' || activeNav.kind === 'myposts') return;
    listBusyRef.current = false;
    setThreads([]);
    setListPage(1);
    setListHasMore(false);
    setListLoadMoreError(null);
    void fetchList(activeNav, 1, false);
  }, [activeNav, fetchList]);

  // Fetch right split pane thread detail
  const fetchDetail = useCallback(
    async (
      tid: number,
      targetPage: number,
      isPoOnly: boolean,
      options: DetailLoadOptions = {},
    ) => {
      const { direction } = options;
      if (tid !== activeDetailIdRef.current || (direction && detailBusyRef.current)) return;
      const reqId = ++detailReqSeqRef.current;
      detailBusyRef.current = true;
      if (direction) {
        setDetailLoadingMore({ direction, page: targetPage });
        setDetailPageErrors((prev) => ({ ...prev, [direction]: undefined }));
      } else {
        setDetailLoading(true);
        setDetailLoadingMore(null);
        setDetailError(null);
        detailRetryRef.current = null;
      }

      try {
        const data = isPoOnly
          ? await window.fukongdao.api.getThreadPo(tid, targetPage)
          : await window.fukongdao.api.getThread(tid, targetPage);
        if (reqId !== detailReqSeqRef.current) return;

        const incoming = Array.isArray(data.Replies) ? data.Replies : [];
        const poHasNextPage = isPoOnly &&
          incoming.filter((reply) => !isTipsPost(reply.id, reply.user_hash)).length >= REPLIES_PER_PAGE;
        const updateRange = () => {
          setDetailThread(data);
          setDetailRange((prev) => {
            const replyPageMap = direction ? { ...prev.replyPageMap } : {};
            const added = incoming.filter((reply) => {
              if (replyPageMap[reply.id] !== undefined) return false;
              replyPageMap[reply.id] = targetPage;
              return true;
            });
            return {
              replyPageMap,
              replies: direction === 'next'
                ? [...prev.replies, ...added]
                : direction === 'previous' ? [...added, ...prev.replies] : added,
              minLoadedPage: direction === 'next' ? prev.minLoadedPage : targetPage,
              maxLoadedPage: direction === 'previous' ? prev.maxLoadedPage : targetPage,
              poHasNextPage,
            };
          });
        };

        if (direction === 'previous') {
          // Measure just before the commit so a scroll during the request is also preserved.
          flushSync(() => {
            options.beforePrepend?.();
            updateRange();
          });
        } else {
          updateRange();
        }
        if (!direction) {
          setDetailPage(targetPage);
          setDetailPageErrors({});
          setDetailPosition(options.position ?? { atReplies: targetPage > 1 });
        }

        // Sync fresh ReplyCount back into center list, myThreads, and mark subscribed thread as read (#10 & #15)
        if (typeof data.ReplyCount === 'number') {
          const freshCount = data.ReplyCount;
          setThreads((prev) =>
            prev.some((t) => t.id === tid && t.ReplyCount !== freshCount)
              ? prev.map((t) => (t.id === tid ? { ...t, ReplyCount: freshCount } : t))
              : prev,
          );
          window.fukongdao.store
            .updateMyThreadReplyCount(tid, freshCount)
            .then((updated) => {
              if (updated) setMyThreads(updated);
            })
            .catch(() => {});

          let latestPoId = 0;
          for (const r of incoming) {
            if (r.id && r.id !== 9999999 && r.user_hash === data.user_hash && r.id > latestPoId) {
              latestPoId = r.id;
            }
          }
          window.fukongdao.store
            .markFeedRead(tid, freshCount, latestPoId || undefined)
            .then(setFeedWatchMap)
            .catch(() => {});
        }

        // Backfill replyId for the reply user just submitted (#9)
        const pendingMatch = pendingReplyMatchRef.current;
        if (pendingMatch && pendingMatch.threadId === tid && incoming.length > 0) {
          const cleanNeedle = pendingMatch.snippet.trim().slice(0, 24);
          const matched = [...incoming].reverse().find((r) => {
            if (r.id === 9999999) return false;
            const hashOk = !pendingMatch.cookieName || r.user_hash === pendingMatch.cookieName;
            if (!hashOk) return false;
            if (!cleanNeedle) return true;
            return stripTagsInline(r.content).includes(cleanNeedle);
          });
          if (matched?.id) {
            pendingReplyMatchRef.current = null;
            window.fukongdao.store
              .attachReplyId(pendingMatch.recordId, matched.id, targetPage)
              .then(setMyReplies)
              .catch(() => {});
          }
        }

        if (!direction && (options.recordVisit || targetPage === 1) && data.id) {
          const fid = Number(data.fid || options.preview?.fid || 0);
          const fName = forumNameMap.get(fid) || (fid ? `版块 #${fid}` : '');
          window.fukongdao.store
            .pushHistory({
              id: data.id,
              fid,
              forumName: fName,
              user_hash: data.user_hash || '',
              title: data.title || '',
              snippet: stripTagsInline(data.content).slice(0, 160),
              img: data.img || '',
              ext: data.ext || '',
              now: data.now || '',
              replyCount: data.ReplyCount ?? 0,
            })
            .then(setHistory)
            .catch(() => {});
        }
      } catch (err) {
        if (reqId !== detailReqSeqRef.current) return;
        if (direction) {
          setDetailPageErrors((prev) => ({ ...prev, [direction]: targetPage }));
        } else {
          detailRetryRef.current = { page: targetPage, isPoOnly, options };
          setDetailError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (reqId === detailReqSeqRef.current) {
          detailBusyRef.current = false;
          setDetailLoading(false);
          setDetailLoadingMore(null);
        }
      }
    },
    [forumNameMap],
  );

  const handleSelectThread = useCallback(
    (tid: number, preview?: PostItem, opts?: { page?: number; highlightId?: number }) => {
      const selection = ++detailReqSeqRef.current;
      activeDetailIdRef.current = tid;
      detailBusyRef.current = true;
      setSelectedThreadId(tid);
      setPoFilterMode('all');
      setDetailThread(preview ?? null);
      setDetailRange(EMPTY_DETAIL_REPLIES);
      setDetailPosition(null);
      setDetailPage(1);
      setDetailPageErrors({});
      setDetailLoading(true);
      setDetailLoadingMore(null);
      setDetailError(null);
      detailRetryRef.current = null;
      setRefPreview(null);

      const allowRestore = opts?.page === undefined && opts?.highlightId === undefined;
      const open = () => {
        if (selection !== detailReqSeqRef.current) return;
        const saved = allowRestore
          ? pendingReadingProgressRef.current[tid] ?? readingProgressRef.current?.[tid]
          : undefined;
        const restored = Boolean(saved && (saved.page > 1 || saved.floorId !== tid));
        const targetPage = restored && saved ? saved.page : Math.max(1, opts?.page || 1);
        setDetailPage(targetPage);
        void fetchDetail(tid, targetPage, false, {
          preview,
          recordVisit: true,
          position: {
            floorId: restored ? saved?.floorId : opts?.highlightId,
            atReplies: restored || targetPage > 1 || opts?.highlightId !== undefined,
            restored,
          },
        });
      };
      if (allowRestore && !readingProgressRef.current) {
        void loadReadingProgress().then(open);
      } else {
        open();
      }
    },
    [fetchDetail, loadReadingProgress],
  );

  const handleCloseThread = useCallback(() => {
    ++detailReqSeqRef.current;
    activeDetailIdRef.current = null;
    detailBusyRef.current = false;
    detailRetryRef.current = null;
    setSelectedThreadId(null);
    setRefPreview(null);
  }, []);

  const handleRefreshDetail = useCallback(() => {
    if (selectedThreadId === null || detailLoading) return;
    const retry = detailRetryRef.current;
    void fetchDetail(
      selectedThreadId,
      retry?.page ?? detailPage,
      retry?.isPoOnly ?? (poFilterMode === 'po-only'),
      retry?.options,
    );
  }, [selectedThreadId, detailLoading, detailPage, poFilterMode, fetchDetail]);

  const handleLoadAdjacentPage = useCallback((direction: PageDirection, beforePrepend?: () => void) => {
    if (selectedThreadId === null) return;
    const page = direction === 'previous' ? detailRange.minLoadedPage - 1 : detailRange.maxLoadedPage + 1;
    void fetchDetail(selectedThreadId, page, poFilterMode === 'po-only', { direction, beforePrepend });
  }, [selectedThreadId, detailRange.minLoadedPage, detailRange.maxLoadedPage, poFilterMode, fetchDetail]);

  const refreshView = useCallback(() => {
    if (activeNav.kind !== 'history' && activeNav.kind !== 'myposts') {
      void fetchList(activeNav, 1, false);
    }
    handleRefreshDetail();
  }, [activeNav, fetchList, handleRefreshDetail]);

  useEffect(() => window.fukongdao?.app.onRefreshView(refreshView), [refreshView]);

  // Global keyboard shortcuts (Esc closes detail split pane ONLY when no modal/lightbox open; modals close ONLY via × #3)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        if (lightboxImage || newThreadOpen || cookieModalOpen || settingsModalOpen || confirmConfig) return;
        if (selectedThreadId !== null) {
          handleCloseThread();
        }
      } else if (e.key === 'F5') {
        e.preventDefault();
        refreshView();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    lightboxImage,
    newThreadOpen,
    cookieModalOpen,
    settingsModalOpen,
    confirmConfig,
    selectedThreadId,
    handleCloseThread,
    refreshView,
  ]);

  // Agent Bridge renderer RPC listener (#11 — read / navigate / draft-only, NEVER auto-submits)
  const latestStateRef = useRef({
    activeNav,
    myPostsTab,
    settings,
    selectedThreadId,
    detailThread,
    detailReplies,
    detailPage,
    poFilterMode,
    threads,
    timelines,
    forumGroups,
  });
  latestStateRef.current = {
    activeNav,
    myPostsTab,
    settings,
    selectedThreadId,
    detailThread,
    detailReplies,
    detailPage,
    poFilterMode,
    threads,
    timelines,
    forumGroups,
  };

  useEffect(() => {
    const off = window.fukongdao.agent.onRpcRequest((req) => {
      const replyOk = (data?: unknown) =>
        window.fukongdao.agent.sendRpcReply({ reqId: req.reqId, ok: true, data });
      const replyErr = (error: string) =>
        window.fukongdao.agent.sendRpcReply({ reqId: req.reqId, ok: false, error });

      try {
        const s = latestStateRef.current;
        const p = (req.payload || {}) as Record<string, unknown>;

        switch (req.action) {
          case 'get-state':
            replyOk({
              activeNav: s.activeNav,
              myPostsTab: s.activeNav.kind === 'myposts' ? s.myPostsTab : undefined,
              theme: s.settings.theme,
              fontSize: s.settings.fontSize,
              selectedThreadId: s.selectedThreadId,
              detailPage: s.selectedThreadId ? s.detailPage : null,
              onlyPo: s.selectedThreadId ? s.poFilterMode === 'po-only' : false,
              poFilterMode: s.selectedThreadId ? s.poFilterMode : 'all',
              loadedThreadCount: s.threads.length,
              loadedReplyCount: s.detailReplies.length,
            });
            return;

          case 'get-view-threads':
            replyOk(
              s.threads.map((t) => ({
                id: t.id,
                fid: t.fid,
                replyCount: t.ReplyCount,
                user_hash: t.user_hash,
                now: t.now,
                title: t.title && t.title !== '无标题' ? t.title : '',
                plainText: stripHtmlToText(t.content),
                hasImage: Boolean(t.img && t.ext),
              })),
            );
            return;

          case 'get-view-detail':
            if (!s.detailThread) {
              replyOk(null);
              return;
            }
            replyOk({
              page: s.detailPage,
              onlyPo: s.poFilterMode === 'po-only',
              poFilterMode: s.poFilterMode,
              thread: {
                id: s.detailThread.id,
                fid: s.detailThread.fid,
                replyCount: s.detailThread.ReplyCount,
                user_hash: s.detailThread.user_hash,
                now: s.detailThread.now,
                title: s.detailThread.title && s.detailThread.title !== '无标题' ? s.detailThread.title : '',
                plainText: stripHtmlToText(s.detailThread.content),
                hasImage: Boolean(s.detailThread.img && s.detailThread.ext),
              },
              replies: s.detailReplies
                .filter((r) => !(s.settings.hideTips && r.id === 9999999))
                .map((r) => ({
                  id: r.id,
                  user_hash: r.user_hash,
                  now: r.now,
                  title: r.title && r.title !== '无标题' ? r.title : '',
                  plainText: stripHtmlToText(r.content),
                  hasImage: Boolean(r.img && r.ext),
                })),
            });
            return;

          case 'navigate': {
            const kind = String(p.kind || '');
            if (kind === 'feed') {
              setActiveNav({ kind: 'feed', name: '我的订阅' });
              replyOk({ kind: 'feed' });
              return;
            }
            if (kind === 'history') {
              setActiveNav({ kind: 'history', name: '浏览历史' });
              replyOk({ kind: 'history' });
              return;
            }
            if (kind === 'myposts') {
              if (p.tab === 'threads' || p.tab === 'replies') setMyPostsTab(p.tab);
              setActiveNav({ kind: 'myposts', name: '我的发言' });
              replyOk({ kind: 'myposts', tab: p.tab || s.myPostsTab });
              return;
            }
            if (kind === 'timeline') {
              const id = Number(p.id || 1);
              const found = s.timelines.find((t) => t.id === id);
              const nav: NavTarget = {
                kind: 'timeline',
                id,
                name: found?.display_name || found?.name || `时间线 #${id}`,
                notice: found?.notice,
                maxPage: found?.max_page,
              };
              setActiveNav(nav);
              replyOk(nav);
              return;
            }
            if (kind === 'forum') {
              const id = Number(p.id || 4);
              let label = `版块 #${id}`;
              let msg: string | undefined;
              for (const g of s.forumGroups) {
                const f = (g.forums || []).find((it) => Number(it.id) === id);
                if (f) {
                  label = getForumDisplayName(f.name, f.showName);
                  msg = f.msg;
                  break;
                }
              }
              const nav: NavTarget = { kind: 'forum', id, name: label, msg };
              setActiveNav(nav);
              replyOk(nav);
              return;
            }
            replyErr('Invalid kind. Use timeline|forum|feed|myposts|history');
            return;
          }

          case 'open-thread': {
            const id = Number(p.id);
            const page = p.page ? Math.max(1, Number(p.page)) : 1;
            const highlightId = p.highlightId ? Number(p.highlightId) : undefined;
            handleSelectThread(id, undefined, { page, highlightId });
            replyOk({ id, page, highlightId });
            return;
          }

          case 'close-thread':
            handleCloseThread();
            replyOk({ closed: true });
            return;

          case 'jump-page':
            if (!s.selectedThreadId) {
              replyErr('No thread is currently open');
              return;
            }
            void fetchDetail(s.selectedThreadId, Math.max(1, Number(p.page || 1)), s.poFilterMode === 'po-only', {
              position: { atReplies: true },
            });
            replyOk({ id: s.selectedThreadId, page: Math.max(1, Number(p.page || 1)) });
            return;

          case 'set-only-po': {
            if (!s.selectedThreadId) {
              replyErr('No thread is currently open');
              return;
            }
            const nextMode: PoFilterMode =
              p.mode === 'all' || p.mode === 'po-only' || p.mode === 'exclude-po'
                ? p.mode
                : Boolean(p.onlyPo)
                  ? 'po-only'
                  : 'all';
            setPoFilterMode(nextMode);
            void fetchDetail(s.selectedThreadId, 1, nextMode === 'po-only');
            replyOk({ id: s.selectedThreadId, onlyPo: nextMode === 'po-only', poFilterMode: nextMode });
            return;
          }

          case 'set-theme':
            updateSettings({ theme: p.theme as ThemeMode });
            replyOk({ theme: p.theme });
            return;

          case 'draft-reply': {
            const targetTid = p.threadId ? Number(p.threadId) : s.selectedThreadId;
            if (!targetTid) {
              replyErr('No thread open; pass threadId or open a thread first');
              return;
            }
            if (targetTid !== s.selectedThreadId) {
              handleSelectThread(targetTid);
            }
            setDraftReplySignal({
              seq: ++draftSeqRef.current,
              content: String(p.content || ''),
              title: typeof p.title === 'string' ? p.title : undefined,
              append: Boolean(p.append),
            });
            replyOk({ threadId: targetTid, filled: true });
            return;
          }

          case 'draft-thread':
            setNewThreadOpen(true);
            setDraftThreadSignal({
              seq: ++draftSeqRef.current,
              fid: p.fid ? Number(p.fid) : undefined,
              title: String(p.title || ''),
              content: String(p.content || ''),
            });
            replyOk({ modalOpened: true, filled: true });
            return;

          default:
            replyErr(`Unknown action: ${req.action}`);
        }
      } catch (err) {
        replyErr(err instanceof Error ? err.message : String(err));
      }
    });
    return () => off();
  }, [fetchDetail, handleCloseThread, handleSelectThread, updateSettings]);

  // Right split pane drag-to-resize
  const handleStartResize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      resizingRef.current = true;
      const startX = e.clientX;
      const startWidth = detailWidth;
      document.body.style.cursor = 'col-resize';

      const onMove = (ev: MouseEvent) => {
        if (!resizingRef.current) return;
        const delta = startX - ev.clientX;
        const maxAllowed = Math.max(420, Math.floor(window.innerWidth * 0.72));
        setDetailWidth(Math.min(maxAllowed, Math.max(380, startWidth + delta)));
      };

      const onUp = (ev: MouseEvent) => {
        if (!resizingRef.current) return;
        resizingRef.current = false;
        document.body.style.cursor = '';
        const delta = startX - ev.clientX;
        const maxAllowed = Math.max(420, Math.floor(window.innerWidth * 0.72));
        const finalWidth = Math.min(maxAllowed, Math.max(380, startWidth + delta));
        updateSettings({ detailWidth: finalWidth });
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [detailWidth, updateSettings],
  );

  // Hover >>No.xxxx preview popover
  const handleRefEnter = useCallback(
    (refId: number, rect: DOMRect) => {
      if (refHideTimerRef.current) {
        window.clearTimeout(refHideTimerRef.current);
        refHideTimerRef.current = null;
      }

      const localMatch =
        (detailThread?.id === refId ? detailThread : undefined) ||
        detailReplies.find((r) => r.id === refId) ||
        threads.find((t) => t.id === refId);

      if (localMatch) {
        setRefPreview({ refId, rect, loading: false, post: localMatch });
        return;
      }

      const seq = ++refReqSeqRef.current;
      setRefPreview({ refId, rect, loading: true });
      window.fukongdao.api
        .getRef(refId)
        .then((post) => {
          if (seq !== refReqSeqRef.current) return;
          setRefPreview({ refId, rect, loading: false, post });
        })
        .catch((err) => {
          if (seq !== refReqSeqRef.current) return;
          setRefPreview({
            refId,
            rect,
            loading: false,
            error: err instanceof Error ? err.message : String(err),
          });
        });
    },
    [detailThread, detailReplies, threads],
  );

  const handleRefLeave = useCallback(() => {
    if (refHideTimerRef.current) window.clearTimeout(refHideTimerRef.current);
    refHideTimerRef.current = window.setTimeout(() => {
      setRefPreview(null);
    }, 180);
  }, []);

  const handleRefClick = useCallback(
    (refId: number) => {
      setRefPreview(null);
      const inCurrent = detailThread?.id === refId || detailReplies.some((r) => r.id === refId);
      if (inCurrent) {
        setDetailPosition({ floorId: refId });
        return;
      }
      handleSelectThread(refId);
    },
    [detailThread, detailReplies, handleSelectThread],
  );

  const handleToggleGroup = useCallback(
    (groupId: string) => {
      const exists = settings.expandedGroups.includes(groupId);
      const next = exists
        ? settings.expandedGroups.filter((id) => id !== groupId)
        : [...settings.expandedGroups, groupId];
      updateSettings({ expandedGroups: next });
    },
    [settings.expandedGroups, updateSettings],
  );

  // Store up to 20 most recently used kaomoji (#5)
  const handlePickKaomojiRecord = useCallback(
    (em: string) => {
      const next = [em, ...settings.recentKaomoji.filter((x) => x !== em)].slice(0, 20);
      updateSettings({ recentKaomoji: next });
    },
    [settings.recentKaomoji, updateSettings],
  );

  const handleSyncKaomoji = useCallback(async () => {
    try {
      const live = await window.fukongdao.api.fetchLiveKaomoji();
      if (live.length > 0) {
        setKaomojiList(live);
        notify('success', `已同步官方颜文字（共 ${live.length} 个）`);
      }
    } catch (err) {
      notify('error', `同步颜文字失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [notify]);

  const handleSelectCookie = useCallback(async (id: string) => {
    const res = await window.fukongdao.cookies.setActive(id);
    setCookies(res.cookies);
    setActiveCookieId(res.activeCookieId);
  }, []);

  const handleToggleSubscribe = useCallback(async () => {
    if (!selectedThreadId) return;
    const isSub = subscribedSet.has(selectedThreadId);
    try {
      const res = isSub
        ? await window.fukongdao.api.delFeed(selectedThreadId)
        : await window.fukongdao.api.addFeed(selectedThreadId, detailThread?.ReplyCount);
      setSubscribedIds(res.subscribedIds);
      if (res.watchMap) setFeedWatchMap(res.watchMap);
      notify(res.ok ? 'success' : 'error', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '操作失败');
    }
  }, [selectedThreadId, subscribedSet, detailThread?.ReplyCount, notify]);

  const handleCheckFeedUpdates = useCallback(async () => {
    try {
      const res = await window.fukongdao.feedWatcher.checkNow({ manual: true });
      notify(res.started ? 'info' : 'info', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '检查更新失败');
    }
  }, [notify]);

  const handleMarkAllFeedsRead = useCallback(async () => {
    const updated = await window.fukongdao.store.markAllFeedsRead();
    setFeedWatchMap(updated);
    notify('success', '已将全部订阅标为已读');
  }, [notify]);

  const handleChangeFeedWatchMode = useCallback(
    async (tid: number, mode: FeedWatchMode) => {
      const updated = await window.fukongdao.store.setFeedWatchMode(tid, mode);
      setFeedWatchMap(updated);
      notify('info', mode === 'po' ? `No.${tid} 已切换为「只看 PO 发言更新」` : `No.${tid} 已切换为「关注所有人更新」`);
    },
    [notify],
  );

  // Share thread ID as >>No.xxxxxxx (#16)
  const handleShareThreadNo = useCallback(
    (tid: number) => {
      const text = `>>No.${tid}`;
      void window.fukongdao.app.copyText(text);
      notify('success', `已复制 ${text}`);
    },
    [notify],
  );

  const handleSubmitReply = useCallback(
    async (payload: {
      content: string;
      title: string;
      water: boolean;
      image: ImageUploadDraft | null;
      cookieId: string | null;
    }): Promise<{ ok: boolean; message: string }> => {
      if (!selectedThreadId) return { ok: false, message: '未选中任何串' };
      try {
        const res = await window.fukongdao.api.replyThread({
          resto: selectedThreadId,
          content: payload.content,
          title: payload.title,
          water: payload.water,
          cookieId: payload.cookieId,
          image: payload.image
            ? {
                name: payload.image.name,
                mimeType: payload.image.mimeType,
                base64: payload.image.base64,
              }
            : null,
        });
        notify(res.ok ? 'success' : 'error', res.message);
        if (res.ok) {
          const usedCookie = cookies.find((c) => c.id === (payload.cookieId || activeCookieId));
          const nextCount = (detailThread?.ReplyCount ?? 0) + 1;
          const lastPage = Math.max(1, Math.ceil(nextCount / REPLIES_PER_PAGE));
          const fid = Number(detailThread?.fid || 0);
          const fName = fid > 0 ? forumNameMap.get(fid) || `版块 #${fid}` : '';

          // Record in "我的发言 → 我的评论" (#9)
          const saved = await window.fukongdao.store.addMyReply({
            threadId: selectedThreadId,
            pageHint: lastPage,
            fid,
            forumName: fName,
            threadTitle: detailThread?.title || '',
            threadSnippet: stripTagsInline(detailThread?.content || '').slice(0, 80),
            cookieId: usedCookie?.id || '',
            cookieName: usedCookie?.cookieName || '',
            cookieLabel: usedCookie?.customLabel || usedCookie?.label || '',
            title: payload.title.trim(),
            content: payload.content.trim(),
            hasImage: Boolean(payload.image),
            createdAt: Date.now(),
          });
          setMyReplies(saved.replies);
          pendingReplyMatchRef.current = {
            recordId: saved.record.recordId,
            threadId: selectedThreadId,
            cookieName: usedCookie?.cookieName || '',
            snippet: payload.content.trim(),
          };

          void fetchDetail(selectedThreadId, lastPage, poFilterMode === 'po-only');
        }
        return res;
      } catch (err) {
        const message = `发送失败：${err instanceof Error ? err.message : String(err)}`;
        notify('error', message);
        return { ok: false, message };
      }
    },
    [selectedThreadId, cookies, activeCookieId, detailThread, forumNameMap, poFilterMode, fetchDetail, notify],
  );

  const handleSubmitNewThread = useCallback(
    async (payload: {
      fid: number;
      title: string;
      content: string;
      name: string;
      email: string;
      water: boolean;
      image: ImageUploadDraft | null;
      cookieId: string | null;
    }): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await window.fukongdao.api.postThread({
          fid: payload.fid,
          title: payload.title,
          content: payload.content,
          name: payload.name,
          email: payload.email,
          water: payload.water,
          cookieId: payload.cookieId,
          image: payload.image
            ? {
                name: payload.image.name,
                mimeType: payload.image.mimeType,
                base64: payload.image.base64,
              }
            : null,
        });
        notify(res.ok ? 'success' : 'error', res.message);
        if (res.ok) {
          const usedCookie = cookies.find((c) => c.id === (payload.cookieId || activeCookieId));
          const fName = forumNameMap.get(payload.fid) || `版块 #${payload.fid}`;
          let resolvedTid = res.threadId;

          // Fallback: if server redirect did not carry /t/<id>, look up page 1 of target forum
          if (!resolvedTid) {
            try {
              const latest = await window.fukongdao.api.getForumThreads(payload.fid, 1);
              const needle = payload.content.trim().slice(0, 20);
              const match = latest.find((t) => {
                const hashOk = !usedCookie?.cookieName || t.user_hash === usedCookie.cookieName;
                if (!hashOk) return false;
                if (payload.title.trim() && t.title === payload.title.trim()) return true;
                return needle ? stripTagsInline(t.content).includes(needle) : false;
              });
              if (match?.id) resolvedTid = match.id;
            } catch {
              // ignore lookup fallback failure
            }
          }

          // Record in "我的发言 → 我发的串" (#9)
          if (resolvedTid) {
            const updated = await window.fukongdao.store.addMyThread({
              id: resolvedTid,
              fid: payload.fid,
              forumName: fName,
              cookieId: usedCookie?.id || '',
              cookieName: usedCookie?.cookieName || '',
              cookieLabel: usedCookie?.customLabel || usedCookie?.label || '',
              title: payload.title.trim(),
              snippet: payload.content.trim().slice(0, 220),
              hasImage: Boolean(payload.image),
              replyCount: 0,
              createdAt: Date.now(),
            });
            setMyThreads(updated);
          }

          if (activeNav.kind !== 'history' && activeNav.kind !== 'myposts') {
            void fetchList(activeNav, 1, false);
          }
          if (resolvedTid) {
            handleSelectThread(resolvedTid);
          }
        }
        return res;
      } catch (err) {
        const message = `发串失败：${err instanceof Error ? err.message : String(err)}`;
        notify('error', message);
        return { ok: false, message };
      }
    },
    [cookies, activeCookieId, forumNameMap, activeNav, fetchList, handleSelectThread, notify],
  );

  // Manual backfill an existing thread into "我发的串" (#9)
  const handleImportMyThread = useCallback(
    async (tid: number): Promise<boolean> => {
      try {
        const data = await window.fukongdao.api.getThread(tid, 1);
        const fid = Number(data.fid || 0);
        const fName = fid > 0 ? forumNameMap.get(fid) || `版块 #${fid}` : '';
        const matchedCookie = cookies.find((c) => c.cookieName && c.cookieName === data.user_hash);
        const updated = await window.fukongdao.store.addMyThread({
          id: data.id,
          fid,
          forumName: fName,
          cookieId: matchedCookie?.id || '',
          cookieName: data.user_hash || matchedCookie?.cookieName || '',
          cookieLabel: matchedCookie?.customLabel || '',
          title: data.title && data.title !== '无标题' ? data.title : '',
          snippet: stripTagsInline(data.content).slice(0, 220),
          hasImage: Boolean(data.img && data.ext),
          replyCount: typeof data.ReplyCount === 'number' ? data.ReplyCount : undefined,
          createdAt: Date.now(),
        });
        setMyThreads(updated);
        notify('success', `已收录 No.${data.id} 到「我发的串」`);
        return true;
      } catch (err) {
        notify('error', `补录失败：${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    },
    [cookies, forumNameMap, notify],
  );

  // Block forum via right-click context menu with 5-second Undo toast (#17)
  const handleBlockForum = useCallback(
    (fid: number, label: string) => {
      if (fid === DUTY_ROOM_FID) return;
      const prev = latestStateRef.current.settings.blockedForums || [];
      if (prev.includes(fid)) return;
      const next = Array.from(new Set([...prev, fid]));
      updateSettings({ blockedForums: next });
      if (activeNav.kind === 'forum' && activeNav.id === fid) {
        setActiveNav(DEFAULT_NAV);
      }
      notify(
        'info',
        `「${label}」已屏蔽`,
        {
          label: '撤销',
          onClick: () => {
            const reverted = (latestStateRef.current.settings.blockedForums || []).filter((x) => x !== fid);
            updateSettings({ blockedForums: reverted });
            notify('success', `已取消屏蔽「${label}」`);
          },
        },
        5000,
      );
    },
    [activeNav, updateSettings, notify],
  );

  // Open report dialog targeting 值班室 (fid=18) for a thread or single reply (#21)
  const handleOpenReport = useCallback(
    (postId: number) => {
      setReportTargetId(postId);
      setDraftThreadSignal({
        seq: ++draftSeqRef.current,
        fid: DUTY_ROOM_FID,
        title: '',
        content: `>>No.${postId}\n`,
        reportTargetId: postId,
      });
      setNewThreadOpen(true);
      if (reportReasons.length === 0) {
        window.fukongdao?.api
          .getReportReasons()
          .then((res) => {
            if (Array.isArray(res.reasons) && res.reasons.length > 0) {
              setReportReasons(res.reasons);
            }
          })
          .catch(() => {});
      }
    },
    [reportReasons.length],
  );

  // Block cookie WITH mandatory secondary confirmation + Undo toast action (#14, #22)
  const handleRequestBlockCookie = useCallback(
    (hash: string) => {
      if (settings.blockedCookies.includes(hash)) return;
      const isOwnCookie = cookies.some(
        (c) => c.cookieName && c.cookieName.trim().toLowerCase() === hash.trim().toLowerCase(),
      );
      setConfirmConfig({
        title: '确认屏蔽该饼干',
        highlight: hash,
        description: isOwnCookie
          ? '注意：该饼干是你本地已保存的自用饼干。屏蔽后将在本机隐藏该饼干发布的所有串与回复，随时可在「外观与设置 → 本地屏蔽过滤」中解除。'
          : '屏蔽后将在本机隐藏该饼干发布的所有串与回复。随时可在「外观与设置 → 本地屏蔽过滤」中解除屏蔽。',
        confirmLabel: '确认屏蔽',
        danger: true,
        onConfirm: () => {
          const next = Array.from(new Set([...latestStateRef.current.settings.blockedCookies, hash]));
          updateSettings({ blockedCookies: next });
          notify(
            'info',
            `已本地屏蔽饼干 ${hash}`,
            {
              label: '撤销',
              onClick: () => {
                const reverted = latestStateRef.current.settings.blockedCookies.filter((x) => x !== hash);
                updateSettings({ blockedCookies: reverted });
                notify('success', `已解除屏蔽 ${hash}`);
              },
            },
            5000,
          );
        },
      });
    },
    [settings.blockedCookies, cookies, updateSettings, notify],
  );

  const handleRequestClearHistory = useCallback(() => {
    setConfirmConfig({
      title: '确认清空浏览历史',
      description: `将清除本机保存的 ${history.length} 条浏览记录，此操作无法撤销。`,
      confirmLabel: '确认清空',
      danger: true,
      onConfirm: () => {
        void window.fukongdao.store.clearHistory().then((res) => {
          setHistory(res);
          notify('info', '已清空浏览历史');
        });
      },
    });
  }, [history.length, notify]);

  const detailForumName = useMemo(() => {
    const fid = Number(detailThread?.fid || 0);
    return fid > 0 ? forumNameMap.get(fid) || `版块 #${fid}` : undefined;
  }, [detailThread?.fid, forumNameMap]);

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-rail)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Custom frameless title bar */}
      <TitleBar
        theme={settings.theme}
        onChangeTheme={(theme) => updateSettings({ theme })}
        sidebarCollapsed={settings.sidebarCollapsed}
        onToggleSidebar={() => updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}
        activeTitle={
          selectedThreadId ? `${activeNav.name} · No.${selectedThreadId}` : activeNav.name
        }
        agentStatus={agentStatus}
        onClickAgentBadge={() => {
          setSettingsOpenAdvanced(true);
          setSettingsModalOpen(true);
        }}
      />

      {/* Three-pane Antigravity workspace (framed rounded-top panels #24) */}
      <main
        className={`flex-1 min-h-0 flex gap-1.5 pr-1.5 overflow-hidden ${settings.sidebarCollapsed ? 'pl-1.5' : ''}`}
      >
        {/* Left narrow forum rail */}
        <Sidebar
          collapsed={settings.sidebarCollapsed}
          timelines={timelines}
          forumGroups={forumGroups}
          blockedForums={settings.blockedForums || []}
          onBlockForum={handleBlockForum}
          expandedGroups={settings.expandedGroups}
          onToggleGroup={handleToggleGroup}
          activeNav={activeNav}
          onSelectNav={(nav) => setActiveNav(nav)}
          unreadFeedCount={unreadFeedCount}
          onOpenCookies={() => setCookieModalOpen(true)}
          onOpenSettings={() => {
            setSettingsOpenAdvanced(false);
            setSettingsModalOpen(true);
          }}
          loadingMeta={loadingMeta}
        />

        {/* Center main list */}
        <ThreadList
          activeNav={activeNav}
          myPostsTab={myPostsTab}
          onChangeMyPostsTab={setMyPostsTab}
          threads={threads}
          myThreads={myThreads}
          myReplies={myReplies}
          history={history}
          cookies={cookies}
          loading={listLoading}
          loadingMore={listLoadingMore}
          error={listError}
          loadMoreError={listLoadMoreError}
          page={listPage}
          hasMore={listHasMore}
          selectedThreadId={selectedThreadId}
          subscribedSet={subscribedSet}
          feedWatchMap={feedWatchMap}
          feedWatcherStatus={feedWatcherStatus}
          unreadFeedCount={unreadFeedCount}
          forumNameMap={forumNameMap}
          cdnBase={cdnBase}
          fontSize={settings.fontSize}
          feedUuid={feedUuid}
          blockedCookies={settings.blockedCookies}
          blockedKeywords={settings.blockedKeywords}
          blockedForums={settings.blockedForums || []}
          onRefresh={() => void fetchList(activeNav, 1, false)}
          onLoadMore={() => void fetchList(activeNav, listPage + 1, true)}
          onCheckFeedUpdates={() => void handleCheckFeedUpdates()}
          onMarkAllFeedsRead={() => void handleMarkAllFeedsRead()}
          onChangeFeedWatchMode={(tid, mode) => void handleChangeFeedWatchMode(tid, mode)}
          onSelectThread={handleSelectThread}
          onOpenNewThread={() => {
            setReportTargetId(null);
            setNewThreadOpen(true);
          }}
          onImportMyThread={handleImportMyThread}
          onRemoveMyThread={(tid) => {
            void window.fukongdao.store.removeMyThread(tid).then(setMyThreads);
            notify('info', `已从本地列表移除 No.${tid}`);
          }}
          onRemoveMyReply={(recordId) => {
            void window.fukongdao.store.removeMyReply(recordId).then(setMyReplies);
            notify('info', '已从本地列表移除该条评论记录');
          }}
          onOpenImage={(fullUrl, thumbUrl, name) => setLightboxImage({ fullUrl, thumbUrl, name })}
          onRefClick={handleRefClick}
          onRefEnter={handleRefEnter}
          onRefLeave={handleRefLeave}
          onClearHistory={handleRequestClearHistory}
          onOpenSettings={() => {
            setSettingsOpenAdvanced(false);
            setSettingsModalOpen(true);
          }}
        />

        {/* Right split thread detail pane */}
        {selectedThreadId !== null && (
          <ThreadDetail
            threadId={selectedThreadId}
            width={detailWidth}
            onStartResize={handleStartResize}
            thread={detailThread}
            {...detailRange}
            page={detailPage}
            poFilterMode={poFilterMode}
            loading={detailLoading}
            loadingMore={detailLoadingMore}
            pageErrors={detailPageErrors}
            error={detailError}
            position={detailPosition}
            isSubscribed={subscribedSet.has(selectedThreadId)}
            forumName={detailForumName}
            cdnBase={cdnBase}
            fontSize={settings.fontSize}
            hideTips={settings.hideTips}
            blockedCookies={settings.blockedCookies}
            blockedKeywords={settings.blockedKeywords}
            cookies={cookies}
            activeCookieId={activeCookieId}
            kaomojiList={kaomojiList}
            recentKaomoji={settings.recentKaomoji}
            defaultWatermark={settings.defaultWatermark}
            quoteSignal={quoteSignal}
            draftSignal={draftReplySignal}
            drafts={drafts}
            onDraftsChange={setDrafts}
            onNotify={notify}
            onSelectCookie={(id) => void handleSelectCookie(id)}
            onOpenCookieModal={() => setCookieModalOpen(true)}
            onPickKaomojiRecord={handlePickKaomojiRecord}
            onSyncKaomoji={handleSyncKaomoji}
            onCyclePoFilter={() => {
              const next: PoFilterMode =
                poFilterMode === 'all' ? 'po-only' : poFilterMode === 'po-only' ? 'exclude-po' : 'all';
              const prevWasPoOnly = poFilterMode === 'po-only';
              const nextIsPoOnly = next === 'po-only';
              setPoFilterMode(next);
              if (prevWasPoOnly !== nextIsPoOnly) {
                void fetchDetail(selectedThreadId, 1, nextIsPoOnly);
              }
            }}
            onToggleSubscribe={() => void handleToggleSubscribe()}
            onShareThreadNo={handleShareThreadNo}
            onReportPost={handleOpenReport}
            onRefresh={handleRefreshDetail}
            onJumpPage={(p) => void fetchDetail(selectedThreadId, p, false, { position: { atReplies: true } })}
            onLoadPage={handleLoadAdjacentPage}
            onReadingPageChange={setDetailPage}
            onSaveReadingProgress={saveReadingProgress}
            onReadingRestored={handleReadingRestored}
            onQuoteNo={(no) => {
              setQuoteSignal({ id: no, seq: ++quoteSeqRef.current });
            }}
            onSubmitReply={handleSubmitReply}
            onOpenImage={(fullUrl, thumbUrl, name) => setLightboxImage({ fullUrl, thumbUrl, name })}
            onRefClick={handleRefClick}
            onRefEnter={handleRefEnter}
            onRefLeave={handleRefLeave}
            onOpenThread={(tid) => handleSelectThread(tid)}
            onBlockCookie={handleRequestBlockCookie}
            onClose={handleCloseThread}
          />
        )}
      </main>

      {/* Quote hover preview popover */}
      <RefPopover
        preview={refPreview}
        poHash={detailThread?.user_hash}
        ownCookieHashes={
          new Set(cookies.map((c) => c.cookieName?.trim() || '').filter(Boolean))
        }
        cdnBase={cdnBase}
        onMouseEnter={() => {
          if (refHideTimerRef.current) {
            window.clearTimeout(refHideTimerRef.current);
            refHideTimerRef.current = null;
          }
        }}
        onMouseLeave={handleRefLeave}
        onOpenImage={(fullUrl, thumbUrl, name) => setLightboxImage({ fullUrl, thumbUrl, name })}
        onJumpOrOpen={handleRefClick}
      />

      {/* Modals (all strictly close ONLY via top-right × button, #3) */}
      <NewThreadModal
        open={newThreadOpen}
        defaultFid={activeNav.kind === 'forum' ? activeNav.id : 4}
        forumGroups={forumGroups}
        cookies={cookies}
        activeCookieId={activeCookieId}
        kaomojiList={kaomojiList}
        recentKaomoji={settings.recentKaomoji}
        defaultWatermark={settings.defaultWatermark}
        draftSignal={draftThreadSignal}
        drafts={drafts}
        reportReasons={reportReasons}
        reportTargetId={reportTargetId}
        onDraftsChange={setDrafts}
        onNotify={notify}
        onSelectCookie={(id) => void handleSelectCookie(id)}
        onOpenCookieModal={() => setCookieModalOpen(true)}
        onPickKaomojiRecord={handlePickKaomojiRecord}
        onSyncKaomoji={handleSyncKaomoji}
        onClose={() => {
          setNewThreadOpen(false);
          if (reportTargetId !== null) {
            setReportTargetId(null);
            setDraftThreadSignal({
              seq: ++draftSeqRef.current,
              title: '',
              content: '',
            });
          }
        }}
        onSubmit={handleSubmitNewThread}
      />

      <CookieModal
        open={cookieModalOpen}
        cookies={cookies}
        activeCookieId={activeCookieId}
        onCookiesUpdated={(list, active) => {
          setCookies(list);
          setActiveCookieId(active);
        }}
        onRequestConfirm={setConfirmConfig}
        onNotify={notify}
        onClose={() => setCookieModalOpen(false)}
      />

      <SettingsModal
        open={settingsModalOpen}
        defaultOpenAdvanced={settingsOpenAdvanced}
        settings={settings}
        forumGroups={forumGroups}
        feedUuid={feedUuid}
        agentStatus={agentStatus}
        onUpdateSettings={(patch) => {
          updateSettings(patch);
          if (
            patch.blockedForums &&
            activeNav.kind === 'forum' &&
            patch.blockedForums.includes(activeNav.id)
          ) {
            setActiveNav(DEFAULT_NAV);
          }
        }}
        onRotateAgentToken={async () => {
          const updated = await window.fukongdao.store.rotateAgentToken();
          setSettings(updated);
          notify('success', '已重新生成 Agent Token');
        }}
        onUpdateFeedUuid={async (uuid) => {
          const saved = await window.fukongdao.store.setFeedUuid(uuid);
          setFeedUuid(saved);
          if (activeNav.kind === 'feed') {
            void fetchList(activeNav, 1, false);
          }
        }}
        onNotify={notify}
        onClose={() => setSettingsModalOpen(false)}
      />

      <ConfirmModal config={confirmConfig} onClose={() => setConfirmConfig(null)} />

      <ImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
        onNotify={notify}
      />

      {/* Dismissible Toast notifications with optional action button (e.g. Undo block, #6 & #14) */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] flex flex-col items-center gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              data-testid="toast-item"
              className="animate-pop-in pointer-events-auto pl-3.5 pr-2 py-2 rounded-xl border text-[12.5px] font-medium max-w-[520px] flex items-center gap-2"
              style={{
                backgroundColor:
                  t.type === 'error'
                    ? 'var(--danger)'
                    : t.type === 'success'
                      ? 'var(--success)'
                      : 'var(--bg-elevated)',
                borderColor: t.type === 'info' ? 'var(--border-strong)' : 'transparent',
                color: t.type === 'info' ? 'var(--text-primary)' : '#ffffff',
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <span className="truncate">{t.text}</span>
              {t.action && (
                <button
                  type="button"
                  data-testid="toast-action"
                  onClick={() => {
                    dismissToast(t.id);
                    t.action?.onClick();
                  }}
                  className="px-2 py-0.5 rounded-lg text-[11.5px] font-semibold cursor-pointer shrink-0 transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: t.type === 'info' ? 'var(--accent-soft)' : 'rgba(255,255,255,0.22)',
                    color: t.type === 'info' ? 'var(--accent-text)' : '#ffffff',
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="关闭通知"
                className="w-5 h-5 rounded-md flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
