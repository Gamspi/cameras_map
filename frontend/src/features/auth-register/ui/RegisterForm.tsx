import { useState, type FormEvent } from "react";
import { ApiError } from "@shared/api";
import { Button, Input, Spinner } from "@shared/ui";
import type { UserResponse } from "@entities/user";
import { useRegisterMutation } from "../model/useRegisterMutation";

export interface RegisterFormProps {
  onSuccess?: (
    user: UserResponse,
    credentials: { email: string; password: string },
  ) => void;
  className?: string;
}

interface FieldErrors {
  full_name?: string;
  email?: string;
  password?: string;
}

const MIN_PASSWORD_LENGTH = 8;

function getRegisterErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return error.detail || "Пользователь с таким email уже зарегистрирован";
    }
    if (error.status === 422) {
      return error.detail || "Проверьте корректность введённых данных";
    }
    return error.detail || "Ошибка регистрации. Попробуйте ещё раз.";
  }
  return "Не удалось завершить регистрацию. Проверьте подключение к серверу.";
}

export function RegisterForm({ onSuccess, className }: RegisterFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const registerMutation = useRegisterMutation();

  const clearError = (field: keyof FieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (registerMutation.isError) {
      registerMutation.reset();
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedOrg = organization.trim();

    const nextErrors: FieldErrors = {};

    if (!trimmedName) {
      nextErrors.full_name = "Введите ФИО";
    }
    if (!trimmedEmail) {
      nextErrors.email = "Введите email";
    } else if (!trimmedEmail.includes("@")) {
      nextErrors.email = "Введите корректный email";
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Пароль должен содержать не менее ${MIN_PASSWORD_LENGTH} символов`;
    }

    if (nextErrors.full_name || nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    registerMutation.mutate(
      {
        email: trimmedEmail,
        full_name: trimmedName,
        password,
        organization: trimmedOrg || null,
      },
      {
        onSuccess: (user) => {
          onSuccess?.(user, { email: trimmedEmail, password });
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
        label="ФИО"
        name="full_name"
        type="text"
        autoComplete="name"
        placeholder="Иванов Иван Иванович"
        value={fullName}
        error={fieldErrors.full_name}
        disabled={registerMutation.isPending}
        onChange={(event) => {
          setFullName(event.target.value);
          clearError("full_name");
        }}
      />

      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="user@example.com"
        value={email}
        error={fieldErrors.email}
        disabled={registerMutation.isPending}
        onChange={(event) => {
          setEmail(event.target.value);
          clearError("email");
        }}
      />

      <Input
        label="Организация (необязательно)"
        name="organization"
        type="text"
        autoComplete="organization"
        placeholder="Название организации"
        value={organization}
        disabled={registerMutation.isPending}
        onChange={(event) => {
          setOrganization(event.target.value);
          if (registerMutation.isError) {
            registerMutation.reset();
          }
        }}
      />

      <Input
        label="Пароль"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Минимум 8 символов"
        value={password}
        error={fieldErrors.password}
        disabled={registerMutation.isPending}
        onChange={(event) => {
          setPassword(event.target.value);
          clearError("password");
        }}
      />

      {registerMutation.isError && (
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
          {getRegisterErrorMessage(registerMutation.error)}
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        fullWidth
        disabled={registerMutation.isPending}
        leftIcon={registerMutation.isPending ? <Spinner size={14} /> : undefined}
        style={{ marginTop: 4 }}
      >
        {registerMutation.isPending ? "Регистрация..." : "Зарегистрироваться"}
      </Button>
    </form>
  );
}
