import { useState, type FormEvent } from "react";
import { ApiError } from "@shared/api";
import { Button, Input, Spinner } from "@shared/ui";
import { useLoginMutation } from "../model/useLoginMutation";

export interface LoginFormProps {
  onSuccess?: () => void;
  className?: string;
}

function getLoginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return error.detail || "Неверный email или пароль";
    }
    return error.detail || "Ошибка авторизации. Попробуйте ещё раз.";
  }
  return "Не удалось выполнить вход. Проверьте подключение к серверу.";
}

export function LoginForm({ onSuccess, className }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  const loginMutation = useLoginMutation();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedEmail = email.trim();
    const nextErrors: { email?: string; password?: string } = {};

    if (!trimmedEmail) {
      nextErrors.email = "Введите email";
    }
    if (!password) {
      nextErrors.password = "Введите пароль";
    }

    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    loginMutation.mutate(
      { email: trimmedEmail, password },
      {
        onSuccess: () => {
          onSuccess?.();
        },
      },
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={className}
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
    >
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="user@example.com"
        value={email}
        error={fieldErrors.email}
        disabled={loginMutation.isPending}
        onChange={(event) => {
          setEmail(event.target.value);
          if (fieldErrors.email) {
            setFieldErrors((prev) => ({ ...prev, email: undefined }));
          }
          if (loginMutation.isError) {
            loginMutation.reset();
          }
        }}
      />

      <Input
        label="Пароль"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Введите пароль"
        value={password}
        error={fieldErrors.password}
        disabled={loginMutation.isPending}
        onChange={(event) => {
          setPassword(event.target.value);
          if (fieldErrors.password) {
            setFieldErrors((prev) => ({ ...prev, password: undefined }));
          }
          if (loginMutation.isError) {
            loginMutation.reset();
          }
        }}
      />

      {loginMutation.isError && (
        <div
          role="alert"
          style={{
            padding: "10px 12px",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-status-error-border)",
            backgroundColor: "var(--color-status-error-bg)",
            color: "var(--color-status-error-text)",
            fontSize: 13,
          }}
        >
          {getLoginErrorMessage(loginMutation.error)}
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        fullWidth
        disabled={loginMutation.isPending}
        leftIcon={loginMutation.isPending ? <Spinner size={14} /> : undefined}
        style={{ marginTop: 4 }}
      >
        {loginMutation.isPending ? "Вход..." : "Войти"}
      </Button>
    </form>
  );
}
