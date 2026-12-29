import type { Session } from "./types";

let accessToken: string | null = null;
let refreshPromise: Promise<Session> | null = null;
const sessionKey = "pathway.session";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export function hasSessionHint() {
  try { return localStorage.getItem(sessionKey) === "1"; } catch { return false; }
}
export function setSession(session: Session | null) {
  accessToken = session?.accessToken ?? null;
  try {
    if (session) localStorage.setItem(sessionKey, "1");
    else localStorage.removeItem(sessionKey);
  } catch { /* Storage may be disabled. */ }
}

async function parseError(response: Response): Promise<never> {
  const body = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
  throw new ApiError(response.status, body?.error?.code ?? "request_failed", body?.error?.message ?? "The request could not be completed.");
}

export async function refreshSession(): Promise<Session> {
  if (!refreshPromise) {
    const rotate = async () => {
      const response = await fetch("/api/v1/auth/refresh", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "x-client-type": "web" }, body: "{}",
      });
      if (!response.ok) return parseError(response);
      const session = await response.json() as Session;
      setSession(session);
      return session;
    };
    // Serialize rotation across tabs where the browser supports Web Locks.
    const pending: Promise<Session> = (async () => {
      if (navigator.locks) return await navigator.locks.request("pathway-refresh", rotate);
      return await rotate();
    })();
    refreshPromise = pending.finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("x-client-type", "web");
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/v1" + path, { ...options, headers, credentials: "same-origin" });
  if (response.status === 401 && retry && accessToken && !path.startsWith("/auth/")) {
    try { await refreshSession(); }
    catch {
      setSession(null);
      window.dispatchEvent(new Event("pathway:session-expired"));
      throw new ApiError(401, "session_expired", "Your session has expired. Please sign in again.");
    }
    return api<T>(path, options, false);
  }
  if (!response.ok) return parseError(response);
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

export async function downloadResume(id: string) {
  async function request() {
    return fetch("/api/v1/applications/" + encodeURIComponent(id) + "/resume", {
      credentials: "same-origin", headers: accessToken ? { Authorization: "Bearer " + accessToken } : {},
    });
  }
  let response = await request();
  if (response.status === 401 && accessToken) {
    try { await refreshSession(); }
    catch {
      setSession(null);
      window.dispatchEvent(new Event("pathway:session-expired"));
      throw new ApiError(401, "session_expired", "Your session has expired. Please sign in again.");
    }
    response = await request();
  }
  if (!response.ok) return parseError(response);
  return response.blob();
}

