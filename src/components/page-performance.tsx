"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import budgets from "@/lib/performance/budgets.json";

// Local, bounded timings for diagnosing navigation. No user data or remote telemetry.
export function PagePerformance() {
  const output = useRef<HTMLOutputElement>(null);
  const progress = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const samples: { kind: string; route: string; ms: number; budgetMs: number; pass: boolean }[] = [];
    const record = (kind: string, url: string, ms: number, budgetMs: number) => {
      const path = new URL(url, location.origin).pathname;
      const route = path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "[id]");
      const sample = { kind, route, ms: Math.round(ms), budgetMs, pass: ms <= budgetMs };
      samples.push(sample);
      if (samples.length > 20) samples.shift();
      if (output.current) output.current.textContent = JSON.stringify(samples);
      if (!sample.pass) console.warn("[OS performance]", sample);
    };
    let pending: { url: string; started: number } | null = null;
    let feedbackFrame = 0;
    const start = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href, location.origin);
      if (url.origin !== location.origin || url.protocol !== location.protocol) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      pending = { url: url.href, started: performance.now() };
      if (progress.current) progress.current.hidden = false;
      cancelAnimationFrame(feedbackFrame);
      feedbackFrame = requestAnimationFrame(() => {
        if (pending) record("feedback", pending.url, performance.now() - pending.started, budgets.interactionMs);
      });
    };
    const ready = () => {
      if (!pending) return;
      if (new URL(pending.url).pathname === location.pathname) {
        record("navigation", pending.url, performance.now() - pending.started, budgets.warmPageMs);
      }
      pending = null;
      if (progress.current) progress.current.hidden = true;
    };
    document.addEventListener("click", start, true);
    window.addEventListener("os:page-ready", ready);

    const loaded = () => {
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (navigation) record("document", location.href, navigation.responseEnd - navigation.startTime, budgets.coldPageMs);
    };
    if (document.readyState === "complete") loaded();
    else window.addEventListener("load", loaded, { once: true });

    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
        const url = new URL(entry.name);
        if (url.origin === location.origin && url.searchParams.has("_rsc")) {
          record("route-request", entry.name, entry.duration, budgets.warmPageMs);
        }
      }
    });
    observer.observe({ type: "resource", buffered: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(feedbackFrame);
      document.removeEventListener("click", start, true);
      window.removeEventListener("os:page-ready", ready);
      window.removeEventListener("load", loaded);
    };
  }, []);

  return (
    <>
      <div ref={progress} className="navigation-progress" role="progressbar" aria-label="Scherm laden" hidden />
      <output ref={output} hidden aria-hidden="true" data-os-performance />
    </>
  );
}

// Mounted inside the page's loading boundary, after its data has arrived.
export function PageReady() {
  const pathname = usePathname();
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      window.dispatchEvent(new Event("os:page-ready"));
    });
    return () => cancelAnimationFrame(frame);
  });
  return <span hidden data-page-ready={pathname} />;
}
