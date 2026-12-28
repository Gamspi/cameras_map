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
              throw new RetriableError("Token refreshed, reconnecting SSE");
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
        onError?.(err);
        if (signal.aborted || err instanceof FatalError) {
          throw err;
        }
        const delay = retryDelayMs;
        retryDelayMs = Math.min(retryDelayMs * 1.5, 15000);
        if (err instanceof RetriableError && err.message.includes("Token refreshed")) {
          // Reconnect immediately with fresh token via a new call
          window.setTimeout(() => connect(), 50);
          throw new FatalError("Reconnect with refreshed token");
        }
        return delay;
      },
    }).catch(() => {
      // Handled inside onerror / abort
    });
  };

  connect();
}
