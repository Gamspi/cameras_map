import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "@shared/ui";
import { LoginForm } from "@features/auth-login";

export interface LoginPageProps {
  onLoggedIn?: () => void;
}

interface LoginLocationState {
  registered?: boolean;
  from?: { pathname?: string; search?: string };
}

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const state = (location.state as LoginLocationState | null) ?? null;
  const redirectTo =
    state?.from?.pathname && state.from.pathname !== "/login"
      ? `${state.from.pathname}${state.from.search ?? ""}`
      : "/";

  const handleSuccess = () => {
    navigate(redirectTo, { replace: true });
    onLoggedIn?.();
  };

  return (
    <main className="va-auth-page">
      <section className="va-auth-card" aria-labelledby="login-page-title">
        <div className="va-auth-brand">
          <div className="va-auth-logo" aria-hidden="true">
            <Icon name="video" size={22} />
          </div>
          <div>
            <div className="va-auth-brand-name">Видеоаналитика</div>
            <div className="va-auth-brand-desc">Мониторинг камер и видеопотоков</div>
          </div>
        </div>

        <h1 id="login-page-title" className="va-auth-title">
          Вход в систему
        </h1>
        <p className="va-auth-subtitle">
          Введите email и пароль для доступа к карте камер и видеоархиву.
        </p>

        {state?.registered && (
          <div className="va-auth-notice" role="status">
            Аккаунт успешно создан. Войдите с указанными email и паролем.
          </div>
        )}

        <LoginForm onSuccess={handleSuccess} />

        <p className="va-auth-footer">
          Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
        </p>
      </section>
    </main>
  );
}
