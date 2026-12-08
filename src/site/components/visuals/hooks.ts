"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

/**
 * `inView`: the element is (partly) on screen; timers only run then. `seen`: it has been on screen once; entrance
 * animations start then and are allowed to finish, so a visual is never left half-built after a fast scroll.
 */
export function useInView<T extends Element>(margin = "0px 0px -10% 0px"): [RefObject<T | null>, boolean, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => {
        const on = Boolean(e?.isIntersecting);
        setInView(on);
        if (on) setSeen(true);
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return [ref, inView, seen];
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * A counter that steps 0..n-1 every `ms` while `active`. With reduced motion it does not advance on its own
 * (the visual then shows its final, fully explained state, and visitors can still step through by hand).
 */
export function useStepper(n: number, ms: number, active: boolean, start = 0) {
  const reduced = useReducedMotion();
  const [i, setI] = useState(start);
  const [paused, setPaused] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `i` re-arms the timer after every step.
  useEffect(() => {
    if (!active || paused || reduced) return;
    const t = setTimeout(() => setI((v) => (v + 1) % n), ms);
    return () => clearTimeout(t);
  }, [i, n, ms, active, paused, reduced]);
  return { i, set: setI, paused, setPaused, reduced };
}
