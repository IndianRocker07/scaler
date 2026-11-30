"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { prefersReducedMotion } from "./reveal";

/**
 * Spring-follow auto-scroll. While "pinned", the scroller eases toward the bottom
 * whenever content grows (exponential approach, frame-rate independent). Any
 * user-initiated scroll away from the bottom pauses following; scrolling back
 * to the bottom (or calling `jump`) resumes it.
 */
export function useFollowScroll(
  scrollerRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  onScrollFrame?: () => void,
) {
  const [paused, setPaused] = useState(false);
  const pinned = useRef(true);
  const raf = useRef(0);
  const last = useRef(0);
  const intentAt = useRef(0);
  const touching = useRef(false);
  const rate = useRef(9);
  const onFrame = useRef(onScrollFrame);
  useEffect(() => {
    onFrame.current = onScrollFrame;
  });

  const setPinned = useCallback((v: boolean) => {
    if (pinned.current === v) return;
    pinned.current = v;
    setPaused(!v);
  }, []);

  const step = useCallback((now: number) => {
    raf.current = 0;
    const el = scrollerRef.current;
    if (!el || !pinned.current) return;
    const dt = last.current ? Math.min(0.05, (now - last.current) / 1000) : 1 / 60;
    last.current = now;
    const target = el.scrollHeight - el.clientHeight;
    const cur = el.scrollTop;
    const diff = target - cur;
    if (Math.abs(diff) < 1 || prefersReducedMotion()) {
      el.scrollTop = target;
      last.current = 0;
      rate.current = 9;
      return;
    }
    const k = 1 - Math.exp(-dt * rate.current);
    // never move less than ~0.6px or fractional scrollTop rounding can stall the approach
    const move = Math.sign(diff) * Math.max(Math.min(Math.abs(diff), 0.6), Math.abs(diff) * k);
    el.scrollTop = cur + move;
    raf.current = requestAnimationFrame(step);
  }, [scrollerRef]);

  const follow = useCallback(() => {
    if (!pinned.current || raf.current) return;
    last.current = 0;
    raf.current = requestAnimationFrame(step);
  }, [step]);

  const jump = useCallback(() => {
    setPinned(true);
    const el = scrollerRef.current;
    // long distances: approach a bit faster so the trip stays under ~0.8s
    if (el) rate.current = el.scrollHeight - el.clientHeight - el.scrollTop > 1200 ? 6.5 : 8;
    follow();
  }, [follow, scrollerRef, setPinned]);

  // snap to bottom on mount (no animation, no dust)
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [scrollerRef]);

  useEffect(() => {
    const el = scrollerRef.current;
    const content = contentRef.current;
    if (!el || !content) return;

    const ro = new ResizeObserver(() => {
      follow();
      onFrame.current?.();
    });
    ro.observe(content);
    ro.observe(el);

    const mark = () => { intentAt.current = performance.now(); };
    const onWheel = (e: WheelEvent) => {
      mark();
      if (e.deltaY < 0 && el.scrollHeight - el.clientHeight > 4) {
        setPinned(false);
        cancelAnimationFrame(raf.current);
        raf.current = 0;
      } else if (e.deltaY > 0 && !pinned.current && el.scrollHeight - el.clientHeight - el.scrollTop < 4) {
        setPinned(true);
      }
    };
    const onTouchStart = () => { touching.current = true; mark(); };
    const onTouchEnd = () => { touching.current = false; mark(); };
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) mark();
    };
    const onScroll = () => {
      onFrame.current?.();
      const dist = el.scrollHeight - el.clientHeight - el.scrollTop;
      const user = touching.current || performance.now() - intentAt.current < 300;
      if (pinned.current && user && dist > 24) {
        setPinned(false);
        cancelAnimationFrame(raf.current);
        raf.current = 0;
      } else if (!pinned.current && dist < 4) {
        setPinned(true);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("pointerdown", mark, { passive: true });
    el.addEventListener("keydown", onKey);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("pointerdown", mark);
      el.removeEventListener("keydown", onKey);
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [scrollerRef, contentRef, follow, setPinned]);

  return { paused, jump, follow };
}
