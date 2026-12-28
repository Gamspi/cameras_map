import {
  EventStreamContentType,
  fetchEventSource,
} from "@microsoft/fetch-event-source";
import { API_BASE_URL } from "@shared/config";
import { refreshAccessToken } from "./httpClient";
import { getAccessToken } from "./tokenStorage";

export type SSEEventType =
  | "video.updated"
  | "video.deleted"
  | "camera.updated"
  | "analysis.updated";

export interface SSEMessage<T = Record<string, unknown>> {
  event: SSEEventType;
  data: T;
}

export interface SubscribeSSEOptions {
  signal: AbortSignal;
  onEvent: (message: SSEMessage) => void;
  onOpen?: () => void;
  onError?: (error: unknown) => void;
}

class RetriableError extends Error {}
class ReconnectAfterRefreshError extends Error {}
class FatalError extends Error {}

const KNOWN_EVENTS = new Set<string>([
  "video.updated",
  "video.deleted",
  "camera.updated",
  "analysis.updated",
]);

export function subscribeToEvents({
  signal,
  onEvent,
  onOpen,
  onError,
}: SubscribeSSEOptions): void {
  let retryDelayMs = 1500;
  let consecutive401Refreshes = 0;
  let reconnectTimer: number | null = null;

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  if (signal.aborted) return;

  signal.addEventListener("abort", clearReconnectTimer, { once: true });

  const scheduleReconnect = (delayMs: number) => {
    if (signal.aborted) return;
    clearReconnectTimer();
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delayMs);
  };

  const connect = () => {
    if (signal.aborted) return;

    const token = getAccessToken();
    if (!token) return;

    void fetchEventSource(`${API_BASE_URL}/events/stream`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: EventStreamContentType,
      },
      signal,
      openWhenHidden: true,
      async onopen(response) {
        const contentType = response.headers.get("content-type") ?? "";
        if (response.ok && contentType.startsWith(EventStreamContentType)) {
          retryDelayMs = 1500;
          consecutive401Refreshes = 0;
          onOpen?.();
          return;
        }
        if (response.status === 401) {
          if (consecutive401Refreshes < 1) {
            consecutive401Refreshes += 1;
            const nextToken = await refreshAccessToken();
            if (nextToken) {
              throw new ReconnectAfterRefreshError("Token refreshed, reconnecting SSE");
            }
          }
          throw new FatalError("Unauthorized SSE stream");
        }
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          throw new FatalError(`SSE client error: ${response.status}`);
        }
        throw new RetriableError(`SSE transient error: ${response.status}`);
      },
      onmessage(ev) {
        if (!ev.event || !KNOWN_EVENTS.has(ev.event)) return;
        try {
          const parsed = JSON.parse(ev.data) as Record<string, unknown>;
          onEvent({
            event: ev.event as SSEEventType,
            data: parsed,
          });
        } catch {
          // Ignore malformed JSON payloads
        }
      },
      onclose() {
        if (!signal.aborted) {
          throw new RetriableError("SSE connection closed");
        }
      },
      onerror(err) {
        if (signal.aborted) {
          clearReconnectTimer();
          throw err instanceof FatalError ? err : new FatalError("SSE aborted");
        }
        if (err instanceof ReconnectAfterRefreshError) {
          scheduleReconnect(50);
          throw new FatalError("Reconnect with refreshed token");
        }
        onError?.(err);
        if (err instanceof FatalError) {
          throw err;
        }
        const delay = retryDelayMs;
        retryDelayMs = Math.min(retryDelayMs * 1.5, 15000);
        scheduleReconnect(delay);
        throw new FatalError("Manual SSE reconnect scheduled");
      },
    }).catch(() => {
      // Handled inside onerror / abort
    });
  };

  connect();
}
