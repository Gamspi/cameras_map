import { API_BASE_URL } from "@shared/config";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "./tokenStorage";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;

  constructor(status: number, detail: string, code = "HTTP_ERROR") {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export type QueryParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Array<string | number | boolean | null | undefined>;

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, QueryParamValue>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  skipAuth?: boolean;
}

interface RefreshResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
}

let refreshPromise: Promise<string | null> | null = null;

function buildUrl(path: string, query?: Record<string, QueryParamValue>): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = `${API_BASE_URL}${normalizedPath}`;
  if (!query) return base;

  const params = new URLSearchParams();
  for (const [key, rawValue] of Object.entries(query)) {
    if (rawValue === undefined || rawValue === null || rawValue === "") continue;
    if (Array.isArray(rawValue)) {
      for (const item of rawValue) {
        if (item !== undefined && item !== null && item !== "") {
          params.append(key, String(item));
        }
      }
    } else {
      params.append(key, String(rawValue));
    }
  }

  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function parseErrorPayload(status: number, text: string): ApiError {
  if (!text) {
    return new ApiError(status, `Ошибка запроса (${status})`, "HTTP_ERROR");
  }
  try {
    const parsed = JSON.parse(text) as {
      detail?: string | Array<{ msg?: string }>;
      code?: string;
    };
    if (typeof parsed.detail === "string") {
      return new ApiError(status, parsed.detail, parsed.code ?? "HTTP_ERROR");
    }
    if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
      const msg = parsed.detail
        .map((item) => item.msg)
        .filter(Boolean)
        .join("; ");
      return new ApiError(status, msg || `Ошибка валидации (${status})`, "VALIDATION_ERROR");
    }
  } catch {
    // Plain text fallback
  }
  return new ApiError(status, text, "HTTP_ERROR");
}

/**
 * Single-flight token refresh: concurrent 401 responses share one refresh request
 * so rotated refresh tokens are never replayed.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const currentRefreshToken = getRefreshToken();
    if (!currentRefreshToken) {
      clearTokens();
      return null;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: currentRefreshToken }),
      });

      if (!response.ok) {
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          clearTokens();
        }
        return null;
      }

      const data = (await response.json()) as RefreshResponse;
      setTokens(data.access_token, data.refresh_token);
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function executeFetch(
  url: string,
  options: ApiRequestOptions,
  accessToken: string | null,
): Promise<Response> {
  const headers: Record<string, string> = { ...options.headers };

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
  }

  if (!options.skipAuth && accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }

  const body =
    options.body === undefined
      ? undefined
      : options.body instanceof FormData
        ? options.body
        : JSON.stringify(options.body);

  return fetch(url, {
    method: options.method ?? "GET",
    headers,
    body,
    signal: options.signal,
  });
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const url = buildUrl(path, options.query);
  const token = options.skipAuth ? null : getAccessToken();

  let response = await executeFetch(url, options, token);

  if (response.status === 401 && !options.skipAuth) {
    const latestToken = getAccessToken();
    const nextToken =
      latestToken && latestToken !== token
        ? latestToken
        : await refreshAccessToken();
    if (!nextToken) {
      const text = await response.text();
      throw parseErrorPayload(401, text);
    }
    response = await executeFetch(url, options, nextToken);
  }

  if (!response.ok) {
    const text = await response.text();
    throw parseErrorPayload(response.status, text);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return (await response.json()) as T;
  }
  return (await response.text()) as T;
}

function sendXhrUpload<T>(
  url: string,
  formData: FormData,
  accessToken: string | null,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);

    if (accessToken) {
      xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    }

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          onProgress(percent);
        }
      };
    }

    const handleAbort = () => {
      xhr.abort();
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException("Upload aborted", "AbortError"));
        return;
      }
      signal.addEventListener("abort", handleAbort, { once: true });
    }

    const cleanup = () => {
      if (signal) {
        signal.removeEventListener("abort", handleAbort);
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new ApiError(xhr.status, "Некорректный ответ сервера", "PARSE_ERROR"));
        }
      } else {
        reject(parseErrorPayload(xhr.status, xhr.responseText));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new ApiError(0, "Сетевая ошибка при загрузке файла", "NETWORK_ERROR"));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException("Upload aborted", "AbortError"));
    };

    xhr.send(formData);
  });
}

export async function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  const url = buildUrl(path);
  try {
    return await sendXhrUpload<T>(url, formData, getAccessToken(), onProgress, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const nextToken = await refreshAccessToken();
      if (!nextToken) {
        throw error;
      }
      return sendXhrUpload<T>(url, formData, nextToken, onProgress, signal);
    }
    throw error;
  }
}
