import * as nmbApi from './nmbApi';
import { FeedWatchEntry, getStore } from './store';

const REQUEST_GAP_MS = 1600;
const MAX_THREADS_PER_ROUND = 15;
const MANUAL_COOLDOWN_MS = 30_000;
const REPLIES_PER_PAGE = 19;

export interface FeedWatcherStatus {
  checking: boolean;
  lastRunAt: number;
  lastError: string | null;
  backoffMultiplier: number;
  checkedCount: number;
  totalToCheck: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getLatestPoReplyIdFromList(replies?: nmbApi.RawPost[]): number {
  if (!Array.isArray(replies) || replies.length === 0) return 0;
  let maxId = 0;
  for (const r of replies) {
    if (r.id && r.id !== 9999999 && r.id > maxId) {
      maxId = r.id;
    }
  }
  return maxId;
}

/**
 * Low-frequency, strictly serialized subscription update checker.
 * Because /Api/feed omits ReplyCount on api.nmb.best, each subscribed thread
 * (up to MAX_THREADS_PER_ROUND) is queried serially with a >= 1.6s pause.
 * For "po" mode threads, /Api/po is ONLY queried when total ReplyCount grew.
 * Any HTTP 429 / 5xx triggers exponential backoff.
 */
export class FeedWatcher {
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  private running = false;
  private lastRunAt = 0;
  private lastManualAt = 0;
  private lastError: string | null = null;
  private backoffMultiplier = 1;
  private checkedCount = 0;
  private totalToCheck = 0;
  private onUpdate: (payload: {
    watchMap: Record<string, FeedWatchEntry>;
    subscribedIds: number[];
    status: FeedWatcherStatus;
  }) => void;

  constructor(
    onUpdate: (payload: {
      watchMap: Record<string, FeedWatchEntry>;
      subscribedIds: number[];
      status: FeedWatcherStatus;
    }) => void,
  ) {
    this.onUpdate = onUpdate;
  }

  getStatus(): FeedWatcherStatus {
    return {
      checking: this.running,
      lastRunAt: this.lastRunAt,
      lastError: this.lastError,
      backoffMultiplier: this.backoffMultiplier,
      checkedCount: this.checkedCount,
      totalToCheck: this.totalToCheck,
    };
  }

  private emit(): void {
    const store = getStore();
    this.onUpdate({
      watchMap: store.getFeedWatchMap(),
      subscribedIds: store.getSubscribedIds(),
      status: this.getStatus(),
    });
  }

  start(): void {
    this.stopped = false;
    this.scheduleNext(true);
  }

  reconfigure(): void {
    this.backoffMultiplier = 1;
    this.scheduleNext(false);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(isInitial: boolean): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.stopped) return;

    const intervalMin = getStore().getSettings().feedCheckIntervalMin;
    if (!intervalMin || intervalMin <= 0) return;

    const effectiveMin = Math.min(60, intervalMin * this.backoffMultiplier);
    // On startup, wait 20 seconds so initial UI & feed rendering stays snappy
    const delayMs = isInitial ? 20_000 : effectiveMin * 60_000;
    this.timer = setTimeout(() => {
      void this.runCheck({ manual: false, onlyMissingBaseline: false });
    }, delayMs);
  }

  async checkNow(options?: { manual?: boolean; onlyMissingBaseline?: boolean }): Promise<{
    started: boolean;
    message: string;
    status: FeedWatcherStatus;
  }> {
    const manual = Boolean(options?.manual);
    if (this.running) {
      return { started: false, message: '正在检查订阅更新，请稍候…', status: this.getStatus() };
    }
    if (manual) {
      const elapsed = Date.now() - this.lastManualAt;
      if (elapsed < MANUAL_COOLDOWN_MS) {
        const left = Math.ceil((MANUAL_COOLDOWN_MS - elapsed) / 1000);
        return {
          started: false,
          message: `为避免请求过频，请 ${left} 秒后再手动检查`,
          status: this.getStatus(),
        };
      }
      this.lastManualAt = Date.now();
    }
    await this.runCheck({
      manual,
      onlyMissingBaseline: Boolean(options?.onlyMissingBaseline),
    });
    return {
      started: true,
      message: this.lastError ? `检查中止：${this.lastError}` : '订阅更新检查完成',
      status: this.getStatus(),
    };
  }

  private async runCheck(opts: { manual: boolean; onlyMissingBaseline: boolean }): Promise<void> {
    if (this.running || this.stopped) return;
    const store = getStore();
    const settings = store.getSettings();
    const uuid = store.getFeedUuid();
    if (!uuid) return;

    this.running = true;
    this.lastError = null;
    this.checkedCount = 0;
    this.totalToCheck = 0;
    this.emit();

    try {
      const feedList = await nmbApi.getFeed(settings.apiBase, uuid, 1);
      if (this.stopped) return;

      const ids = feedList.map((t) => Number(t.id)).filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) {
        store.setSubscribedIds(ids);
      }
      const watchMap = store.getFeedWatchMap();
      const targets = ids
        .filter((id) => {
          if (!opts.onlyMissingBaseline) return true;
          const entry = watchMap[String(id)];
          return !entry || entry.lastCheckedReplyCount === null;
        })
        .slice(0, MAX_THREADS_PER_ROUND);

      this.totalToCheck = targets.length;
      this.emit();

      const userhash = store.getCookiePlain();
      let consecutiveErrors = 0;

      for (let i = 0; i < targets.length; i++) {
        if (this.stopped) break;
        if (i > 0) await sleep(REQUEST_GAP_MS);
        if (this.stopped) break;

        const tid = targets[i];
        const prev = store.getFeedWatchEntry(tid);

        try {
          const thread = await nmbApi.getThread(settings.apiBase, tid, 1, userhash);
          consecutiveErrors = 0;
          const latestCount = typeof thread.ReplyCount === 'number' ? thread.ReplyCount : 0;

          // First-time baseline: record current count without false-positive unread dot
          if (prev.lastReadReplyCount === null && prev.lastCheckedReplyCount === null) {
            let baselinePoId = 0;
            let baselinePoPage = 1;
            if (prev.mode === 'po' && latestCount > 0) {
              await sleep(REQUEST_GAP_MS);
              if (this.stopped) break;
              const poInfo = await this.fetchLatestPoReplyId(settings.apiBase, tid, 1, userhash);
              baselinePoId = poInfo.latestId;
              baselinePoPage = poInfo.lastPage;
            }
            store.updateFeedWatchEntry(tid, {
              lastReadReplyCount: latestCount,
              lastCheckedReplyCount: latestCount,
              lastReadPoReplyId: baselinePoId,
              lastCheckedPoReplyId: baselinePoId,
              lastKnownPoPage: baselinePoPage,
              hasUnread: false,
              unreadReason: undefined,
              unreadDelta: 0,
              lastCheckedAt: Date.now(),
            });
          } else {
            const readCount = prev.lastReadReplyCount ?? prev.lastCheckedReplyCount ?? latestCount;
            const prevCheckedCount = prev.lastCheckedReplyCount ?? readCount;
            const delta = Math.max(0, latestCount - readCount);

            if (prev.mode === 'all') {
              store.updateFeedWatchEntry(tid, {
                lastCheckedReplyCount: latestCount,
                hasUnread: delta > 0,
                unreadReason: delta > 0 ? 'all' : undefined,
                unreadDelta: delta,
                lastCheckedAt: Date.now(),
              });
            } else {
              // "po" mode: ONLY query /Api/po when total ReplyCount grew (or baseline PO ID missing while delta > 0)
              let latestPoId = prev.lastCheckedPoReplyId;
              let poPage = prev.lastKnownPoPage || 1;
              if (latestCount > prevCheckedCount || (prev.lastReadPoReplyId === 0 && delta > 0)) {
                await sleep(REQUEST_GAP_MS);
                if (this.stopped) break;
                const poInfo = await this.fetchLatestPoReplyId(settings.apiBase, tid, poPage, userhash);
                latestPoId = Math.max(latestPoId, poInfo.latestId);
                poPage = poInfo.lastPage;
              }
              const readPoId = prev.lastReadPoReplyId || latestPoId;
              const poUpdated = prev.lastReadPoReplyId > 0 && latestPoId > prev.lastReadPoReplyId;
              store.updateFeedWatchEntry(tid, {
                lastCheckedReplyCount: latestCount,
                lastReadPoReplyId: readPoId,
                lastCheckedPoReplyId: latestPoId,
                lastKnownPoPage: poPage,
                hasUnread: poUpdated,
                unreadReason: poUpdated ? 'po' : undefined,
                unreadDelta: delta,
                lastCheckedAt: Date.now(),
              });
            }
          }

          // Keep myThreads reply count fresh if this subscribed thread is also authored by user
          store.updateMyThreadReplyCount(tid, latestCount);
        } catch (err) {
          if (err instanceof nmbApi.HttpStatusError && (err.statusCode === 429 || err.statusCode >= 500)) {
            this.backoffMultiplier = Math.min(8, this.backoffMultiplier * 2);
            this.lastError = `服务器返回 HTTP ${err.statusCode}，已自动放慢检查频率`;
            break;
          }
          consecutiveErrors++;
          if (consecutiveErrors >= 2) {
            this.backoffMultiplier = Math.min(4, this.backoffMultiplier * 2);
            this.lastError = err instanceof Error ? err.message : '连续请求失败，已暂停本轮';
            break;
          }
        }

        this.checkedCount = i + 1;
        this.emit();
      }

      if (!this.lastError) {
        this.backoffMultiplier = 1;
      }
      this.lastRunAt = Date.now();
    } catch (err) {
      if (err instanceof nmbApi.HttpStatusError && (err.statusCode === 429 || err.statusCode >= 500)) {
        this.backoffMultiplier = Math.min(8, this.backoffMultiplier * 2);
      }
      this.lastError = err instanceof Error ? err.message : String(err);
    } finally {
      this.running = false;
      this.emit();
      this.scheduleNext(false);
    }
  }

  private async fetchLatestPoReplyId(
    apiBase: string,
    tid: number,
    startPage: number,
    userhash?: string,
  ): Promise<{ latestId: number; lastPage: number }> {
    let page = Math.max(1, startPage);
    let latestId = 0;
    // Cap page walking to 3 requests max per thread per check to stay gentle
    for (let step = 0; step < 3; step++) {
      if (step > 0) await sleep(REQUEST_GAP_MS);
      const po = await nmbApi.getThreadPo(apiBase, tid, page, userhash);
      const list = (po.Replies || []).filter((r) => r.id !== 9999999);
      const maxHere = getLatestPoReplyIdFromList(list);
      if (maxHere > latestId) latestId = maxHere;
      if (list.length < REPLIES_PER_PAGE) {
        return { latestId, lastPage: page };
      }
      page++;
    }
    return { latestId, lastPage: page };
  }
}
