import { Link, useNavigate } from "react-router-dom";
import { Icon } from "@shared/ui";
import { RegisterForm } from "@features/auth-register";

export function RegisterPage() {
  const navigate = useNavigate();

  const handleSuccess = () => {
    navigate("/login", {
      replace: true,
      state: { registered: true },
    });
  };

  return (
    <main className="va-auth-page">
      <section className="va-auth-card" aria-labelledby="register-page-title">
        <div className="va-auth-brand">
          <div className="va-auth-logo" aria-hidden="true">
            <Icon name="video" size={22} />
          </div>
          <div>
            <div className="va-auth-brand-name">Видеоаналитика</div>
            <div className="va-auth-brand-desc">Мониторинг камер и видеопотоков</div>
          </div>
        </div>

        <h1 id="register-page-title" className="va-auth-title">
          Регистрация
        </h1>
        <p className="va-auth-subtitle">
          Создайте учётную запись для загрузки видео и запуска анализов.
        </p>

        <RegisterForm onSuccess={handleSuccess} />

        <p className="va-auth-footer">
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </p>
      </section>
    </main>
  );
}
