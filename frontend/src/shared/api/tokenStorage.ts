const ACCESS_TOKEN_KEY = "va_access_token";
const REFRESH_TOKEN_KEY = "va_refresh_token";

type AuthClearedListener = () => void;

const listeners = new Set<AuthClearedListener>();

export function getAccessToken(): string | null {
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setTokens(accessToken: string, refreshToken: string): void {
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function clearTokens(): void {
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
  listeners.forEach((listener) => listener());
}

export function onAuthCleared(listener: AuthClearedListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
