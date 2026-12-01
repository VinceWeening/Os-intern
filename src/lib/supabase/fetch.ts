import budgets from "@/lib/performance/budgets.json";

// Bound provider calls, including authentication before a management action.
// A timeout never proves that a write failed: the UI asks to reload its version.
export function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const timeout = method === "GET" || method === "HEAD"
    ? budgets.providerReadTimeoutMs
    : budgets.providerWriteTimeoutMs;
  const deadline = AbortSignal.timeout(timeout);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, deadline])
    : deadline;
  return fetch(input, { ...init, signal });
}
