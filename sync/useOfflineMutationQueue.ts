import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { executeFirestoreMutation } from './mutationExecutor';
import {
  applyMutationResult,
  enqueueMutation,
  extractErrorInfo,
  getDueMutations,
  getNextRetryDelayMs,
  markMutationProcessing,
  resetFailedMutations,
  summarizeQueue,
} from './queueCore';
import { loadMutationQueue, saveMutationQueue } from './queueStorage';
import { QueuedMutation, QueuedMutationPayload, SyncStatusSnapshot } from './types';

function createMutationId(): string {
  return `mut_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useOfflineMutationQueue(uid: string | null) {
  const [queue, setQueue] = useState<QueuedMutation[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const queueRef = useRef<QueuedMutation[]>([]);
  const inFlightRef = useRef(false);
  const persistChainRef = useRef<Promise<void>>(Promise.resolve());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uidRef = useRef<string | null>(uid);
  uidRef.current = uid;

  const commitQueue = useCallback((next: QueuedMutation[]) => {
    queueRef.current = next;
    setQueue(next);
    // Serialize AsyncStorage writes so rapid consecutive enqueues never race.
    persistChainRef.current = persistChainRef.current.then(() => saveMutationQueue(next));
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const flushRef = useRef<() => Promise<void>>(async () => {});

  const scheduleNextFlush = useCallback(
    (activeUid: string | null) => {
      clearTimer();
      if (!activeUid) return;
      const delay = getNextRetryDelayMs(queueRef.current, activeUid, Date.now());
      if (delay === null) return;
      timerRef.current = setTimeout(() => {
        void flushRef.current();
      }, delay);
    },
    [clearTimer]
  );

  const flushNow = useCallback(async () => {
    const activeUid = uidRef.current;
    if (!activeUid || inFlightRef.current) return;

    inFlightRef.current = true;
    setIsFlushing(true);
    clearTimer();

    try {
      let progressed = true;
      while (progressed && uidRef.current === activeUid) {
        const due = getDueMutations(queueRef.current, activeUid, Date.now());
        if (due.length === 0) {
          progressed = false;
          break;
        }

        const next = due[0];
        commitQueue(markMutationProcessing(queueRef.current, next.id));

        try {
          await executeFirestoreMutation(next);
          commitQueue(applyMutationResult(queueRef.current, next.id, { ok: true }, Date.now()));
          setLastSyncedAt(Date.now());
        } catch (error) {
          const { errorMessage, permanent } = extractErrorInfo(error);
          commitQueue(
            applyMutationResult(
              queueRef.current,
              next.id,
              { ok: false, errorMessage, permanent },
              Date.now(),
              Math.random()
            )
          );
          if (!permanent) {
            // Stop immediately on transient failure so we don't hammer Firestore offline.
            progressed = false;
          }
        }
      }
    } finally {
      inFlightRef.current = false;
      setIsFlushing(false);
      scheduleNextFlush(uidRef.current);
    }
  }, [clearTimer, commitQueue, scheduleNextFlush]);

  flushRef.current = flushNow;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadMutationQueue(Date.now());
      if (cancelled) return;
      queueRef.current = loaded;
      setQueue(loaded);
      setHydrated(true);
    })();

    return () => {
      cancelled = true;
      clearTimer();
    };
  }, [clearTimer]);

  // Flush when hydrated or whenever the signed-in user changes.
  useEffect(() => {
    if (!hydrated || !uid) {
      clearTimer();
      return;
    }
    void flushNow();
  }, [hydrated, uid, flushNow, clearTimer]);

  // Automatically attempt queued writes when returning to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active' && uidRef.current) {
        void flushRef.current();
      }
    });
    return () => subscription.remove();
  }, []);

  const enqueue = useCallback(
    (payload: QueuedMutationPayload) => {
      const activeUid = uidRef.current;
      if (!activeUid) return;
      const next = enqueueMutation(queueRef.current, {
        id: createMutationId(),
        uid: activeUid,
        payload,
        now: Date.now(),
      });
      commitQueue(next);
      void flushRef.current();
    },
    [commitQueue]
  );

  const retryFailed = useCallback(() => {
    const activeUid = uidRef.current;
    if (!activeUid) return;
    commitQueue(resetFailedMutations(queueRef.current, activeUid, Date.now()));
    void flushRef.current();
  }, [commitQueue]);

  const syncStatus = useMemo<SyncStatusSnapshot>(
    () => summarizeQueue(queue, uid, { isFlushing, lastSyncedAt }),
    [queue, uid, isFlushing, lastSyncedAt]
  );

  return {
    queue,
    syncStatus,
    enqueue,
    flushNow,
    retryFailed,
  };
}
