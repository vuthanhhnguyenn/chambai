"use client";

import { useCallback, useEffect, useRef } from "react";

const AWAY_IGNORE_MS = 3000;
const AWAY_BEFORE_ANSWER_WINDOW_MS = 10000;
const FILL_CHANGE_GAP_MS = 1500;

type Rec = {
  viewMs: number;
  firstAnswerAtMs?: number;
  lastAnswerAtMs?: number;
  changes: number;
  awayCount: number;
  awayMs: number;
  awayBeforeAnswerMs: number;
  pasted: boolean;
  lastAwayEndAt: number;
  lastAwayMs: number;
};

const newRec = (): Rec => ({
  viewMs: 0,
  changes: 0,
  awayCount: 0,
  awayMs: 0,
  awayBeforeAnswerMs: 0,
  pasted: false,
  lastAwayEndAt: -Infinity,
  lastAwayMs: 0,
});

/**
 * Ghi tín hiệu làm bài cho từng câu. Chỉ dùng để gửi kèm bài nộp, không hiện gì cho học sinh,
 * không lưu localStorage.
 */
export function useAnswerSignals(questionIds: string[]) {
  const recs = useRef<Map<string, Rec>>(new Map());
  const visible = useRef<Set<string>>(new Set());
  const elements = useRef<Map<string, Element>>(new Map());
  const refCallbacks = useRef<Map<string, (el: HTMLElement | null) => void>>(new Map());
  const observer = useRef<IntersectionObserver | null>(null);
  const ioSupported = useRef(true);
  const current = useRef<string | null>(null);
  const startedAt = useRef(0);
  const global = useRef({ awayCount: 0, awayMs: 0 });
  const awayStart = useRef<number | null>(null);
  const lastTick = useRef(0);

  const rec = useCallback((id: string) => {
    let r = recs.current.get(id);
    if (!r) {
      r = newRec();
      recs.current.set(id, r);
    }
    return r;
  }, []);

  const pageActive = () =>
    typeof document !== "undefined" &&
    document.visibilityState === "visible" &&
    document.hasFocus();

  const pickCurrent = useCallback((): string | null => {
    if (current.current) return current.current;
    let best: string | null = null;
    let bestMs = -1;
    for (const id of visible.current) {
      const ms = rec(id).viewMs;
      if (ms > bestMs) {
        best = id;
        bestMs = ms;
      }
    }
    return best;
  }, [rec]);

  const tick = useCallback(() => {
    const now = performance.now();
    const dt = now - lastTick.current;
    lastTick.current = now;
    if (awayStart.current !== null) return;
    for (const id of visible.current) rec(id).viewMs += dt;
  }, [rec]);

  const syncActive = useCallback(() => {
    tick();
    const now = performance.now();
    const active = pageActive();
    if (!active && awayStart.current === null) {
      awayStart.current = now;
    } else if (active && awayStart.current !== null) {
      const d = now - awayStart.current;
      awayStart.current = null;
      if (d >= AWAY_IGNORE_MS) {
        global.current.awayCount += 1;
        global.current.awayMs += d;
        const id = pickCurrent();
        if (id) {
          const r = rec(id);
          r.awayCount += 1;
          r.awayMs += d;
          r.lastAwayEndAt = now;
          r.lastAwayMs = d;
        }
      }
    }
  }, [tick, pickCurrent, rec]);

  useEffect(() => {
    startedAt.current = performance.now();
    lastTick.current = startedAt.current;
    if (!pageActive()) awayStart.current = startedAt.current;

    if (typeof IntersectionObserver === "undefined") {
      ioSupported.current = false;
    } else {
      const thresholds = Array.from({ length: 21 }, (_, i) => i / 20);
      const io = new IntersectionObserver(
        (entries) => {
          tick();
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.signalId;
            if (!id) continue;
            const rootH = e.rootBounds?.height ?? window.innerHeight;
            const on =
              e.isIntersecting &&
              (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= 0.5 * rootH);
            if (on) visible.current.add(id);
            else visible.current.delete(id);
          }
        },
        { threshold: thresholds },
      );
      observer.current = io;
      for (const el of elements.current.values()) io.observe(el);
    }

    const interval = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", syncActive);
    window.addEventListener("blur", syncActive);
    window.addEventListener("focus", syncActive);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", syncActive);
      window.removeEventListener("blur", syncActive);
      window.removeEventListener("focus", syncActive);
      observer.current?.disconnect();
      observer.current = null;
    };
  }, [tick, syncActive]);

  const register = useCallback((id: string) => {
    let cb = refCallbacks.current.get(id);
    if (!cb) {
      cb = (el: HTMLElement | null) => {
        const prev = elements.current.get(id);
        if (prev) {
          observer.current?.unobserve(prev);
          elements.current.delete(id);
          visible.current.delete(id);
        }
        if (el) {
          el.dataset.signalId = id;
          elements.current.set(id, el);
          observer.current?.observe(el);
        }
      };
      refCallbacks.current.set(id, cb);
    }
    return cb;
  }, []);

  const onAnswer = useCallback(
    (id: string, value: string, prev: string, kind: "mcq" | "fill") => {
      tick();
      const r = rec(id);
      current.current = id;
      if (prev.trim() && value !== prev) {
        if (kind === "mcq") r.changes += 1;
        else if (r.lastAnswerAtMs === undefined || r.viewMs - r.lastAnswerAtMs > FILL_CHANGE_GAP_MS) {
          r.changes += 1;
        }
      }
      if (r.firstAnswerAtMs === undefined) r.firstAnswerAtMs = r.viewMs;
      r.lastAnswerAtMs = r.viewMs;
      const now = performance.now();
      r.awayBeforeAnswerMs =
        now - r.lastAwayEndAt <= AWAY_BEFORE_ANSWER_WINDOW_MS ? r.lastAwayMs : 0;
    },
    [tick, rec],
  );

  const onPaste = useCallback(
    (id: string) => {
      rec(id).pasted = true;
      current.current = id;
    },
    [rec],
  );

  const snapshot = useCallback(() => {
    syncActive();
    const questions: Record<string, unknown> = {};
    for (const id of questionIds) {
      const r = recs.current.get(id);
      if (!r) continue;
      questions[id] = {
        viewMs: Math.round(r.viewMs),
        firstAnswerAtMs: r.firstAnswerAtMs === undefined ? undefined : Math.round(r.firstAnswerAtMs),
        lastAnswerAtMs: r.lastAnswerAtMs === undefined ? undefined : Math.round(r.lastAnswerAtMs),
        changes: r.changes,
        awayCount: r.awayCount,
        awayMs: Math.round(r.awayMs),
        awayBeforeAnswerMs: Math.round(r.awayBeforeAnswerMs),
        pasted: r.pasted,
      };
    }
    return {
      questions,
      totalMs: Math.round(performance.now() - startedAt.current),
      awayCount: global.current.awayCount,
      awayMs: Math.round(global.current.awayMs),
      userAgentMobile: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent),
      partial: !ioSupported.current,
    };
  }, [questionIds, syncActive]);

  const reset = useCallback(() => {
    recs.current.clear();
    current.current = null;
    global.current = { awayCount: 0, awayMs: 0 };
    startedAt.current = performance.now();
    lastTick.current = startedAt.current;
  }, []);

  return { register, onAnswer, onPaste, snapshot, reset };
}
