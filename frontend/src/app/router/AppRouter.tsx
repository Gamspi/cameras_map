import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@app/providers";
import { CameraPage } from "@pages/camera";
import { LoginPage } from "@pages/login";
import { MapPage } from "@pages/map";
import { ProfilePage } from "@pages/profile";
import { RegisterPage } from "@pages/register";
import { VideosPage } from "@pages/videos";

function AuthGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <>{children}</>;
}

interface PublicOnlyLocationState {
  from?: { pathname?: string; search?: string };
}

function PublicOnlyGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    const state = (location.state as PublicOnlyLocationState | null) ?? null;
    const redirectTo =
      state?.from?.pathname && state.from.pathname !== "/login"
        ? `${state.from.pathname}${state.from.search ?? ""}`
        : "/";
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}

function LoginRoute() {
  const { refreshAuthState } = useAuth();
  return <LoginPage onLoggedIn={refreshAuthState} />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyGuard>
              <LoginRoute />
            </PublicOnlyGuard>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyGuard>
              <RegisterPage />
            </PublicOnlyGuard>
          }
        />
        <Route
          path="/"
          element={
            <AuthGuard>
              <MapPage />
            </AuthGuard>
          }
        />
        <Route
          path="/videos"
          element={
            <AuthGuard>
              <VideosPage />
            </AuthGuard>
          }
        />
        <Route
          path="/cameras/:id"
          element={
            <AuthGuard>
              <CameraPage />
            </AuthGuard>
          }
        />
        <Route
          path="/profile"
          element={
            <AuthGuard>
              <ProfilePage />
            </AuthGuard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
