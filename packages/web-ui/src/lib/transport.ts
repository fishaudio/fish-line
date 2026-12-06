import { isDemoMode } from "./demo-mode";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function normalizeApiBase(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/\/+$/, "");
}

/**
 * Combines a configured endpoint (`VITE_FISH_LINE_ENDPOINT_URL` or `VITE_API_BASE_URL`)
 * with an API path (such as `/api/v1/calls`) without doubling `/api` when the endpoint
 * itself ends with an `/api` path segment (e.g. `https://example.com/api`).
 */
export function buildApiUrl(base: string, path: string): string {
  const cleanBase = normalizeApiBase(base);
  if (!cleanBase) return path;
  let hasApiPath = false;
  try {
    hasApiPath = new URL(cleanBase).pathname.replace(/\/+$/, "").endsWith("/api");
  } catch {
    hasApiPath = cleanBase === "/api" || cleanBase.endsWith("/api");
  }
  const normalizedPath = hasApiPath && path.startsWith("/api/") ? path.slice(4) : path;
  return `${cleanBase}${normalizedPath}`;
}

export const API_BASE_URL = normalizeApiBase(
  (import.meta.env.VITE_FISH_LINE_ENDPOINT_URL as string | undefined) ||
    (import.meta.env.VITE_API_BASE_URL as string | undefined),
);

/**
 * Dispatched on `window` when a request other than sign-in itself is refused
 * with 401: the session has expired or was ended in another tab. The app
 * listens for it and returns to the sign-in screen.
 */
export const SESSION_ENDED_EVENT = "fish-line:session-ended";

function announceSessionEnded(path: string, error: unknown): void {
  if (!(error instanceof ApiError) || error.status !== 401) return;
  // `/me` is how the app learns it is signed out; announcing it again would loop.
  if (path.startsWith("/api/v1/auth/") || path.startsWith("/api/v1/me")) return;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
}

/** A server-sent event subscription. */
export interface EventStream {
  close(): void;
}

type DemoBackend = typeof import("../demo/backend");
let demoBackend: Promise<DemoBackend> | null = null;

/** The demo backend is a separate chunk: production sessions never download it. */
function loadDemoBackend(): Promise<DemoBackend> {
  if (!demoBackend) demoBackend = import("../demo/backend");
  return demoBackend;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await send<T>(path, init);
  } catch (error) {
    announceSessionEnded(path, error);
    throw error;
  }
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  if (isDemoMode()) {
    const backend = await loadDemoBackend();
    return backend.handleDemoRequest<T>(path, init);
  }

  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let res: Response;
  try {
    res = await fetch(buildApiUrl(API_BASE_URL, path), {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    // The browser's own text ("Failed to fetch") helps nobody; an empty message
    // lets each screen say what could not be done.
    throw new ApiError(0, "network_error", "");
  }

  if (!res.ok) {
    let code = "http_error";
    let message = "";
    try {
      const data = (await res.json()) as { code?: string; message?: string };
      if (data.code) code = data.code;
      if (data.message) message = data.message;
    } catch {
      // Non-JSON error response; the screen's own wording is used.
    }
    // Server-side failures carry internals (an upstream response body, a parser
    // message), not something to show a person.
    if (res.status >= 500 || code === "upstream_error") message = "";
    throw new ApiError(res.status, code, message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function openEventStream<T>(
  path: string,
  onEvent: (event: T) => void,
  onError?: () => void,
): EventStream {
  if (isDemoMode()) {
    let closed = false;
    let inner: EventStream | null = null;
    void loadDemoBackend().then((backend) => {
      if (closed) return;
      inner = backend.openDemoEventStream(path, (event: unknown) => onEvent(event as T));
    });
    return {
      close() {
        closed = true;
        inner?.close();
      },
    };
  }

  if (typeof EventSource === "undefined") {
    return { close() {} };
  }
  const source = new EventSource(buildApiUrl(API_BASE_URL, path), { withCredentials: true });
  source.onmessage = (msg) => {
    try {
      onEvent(JSON.parse(msg.data) as T);
    } catch {
      // Ignore keepalive or malformed frames.
    }
  };
  source.onerror = () => {
    onError?.();
  };
  return source;
}
