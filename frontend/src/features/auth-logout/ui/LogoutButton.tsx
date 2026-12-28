import { cn } from "@shared/lib";
import { Button, Icon, Spinner, type ButtonSize } from "@shared/ui";
import { useLogoutMutation } from "../model/useLogoutMutation";

export interface LogoutButtonProps {
  variant?: "icon" | "text";
  label?: string;
  size?: ButtonSize;
  title?: string;
  className?: string;
  onLoggedOut?: () => void;
}

export function LogoutButton({
  variant = "text",
  label = "Выйти",
  size = "sm",
  title,
  className,
  onLoggedOut,
}: LogoutButtonProps) {
  const logoutMutation = useLogoutMutation({ onLoggedOut });
  const tooltip = title ?? label;

  if (variant === "icon") {
    return (
      <button
        type="button"
        className={cn("va-logout-icon-btn", className)}
        title={tooltip}
        aria-label={label}
        disabled={logoutMutation.isPending}
        onClick={() => logoutMutation.mutate()}
      >
        {logoutMutation.isPending ? (
          <Spinner size={14} />
        ) : (
          <Icon name="signOut" size={18} />
        )}
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      title={tooltip}
      className={className}
      disabled={logoutMutation.isPending}
      leftIcon={
        logoutMutation.isPending ? (
          <Spinner size={14} />
        ) : (
          <Icon name="signOut" size={16} />
        )
      }
      onClick={() => logoutMutation.mutate()}
    >
      {label}
    </Button>
  );
}
