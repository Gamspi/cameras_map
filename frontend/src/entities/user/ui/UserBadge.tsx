import { cn } from "@shared/lib";

export interface UserBadgeProps {
  shortName: string;
  fullName?: string;
  email?: string;
  showEmail?: boolean;
  showAvatar?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name
    .replace(/\./g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function UserBadge({
  shortName,
  fullName,
  email,
  showEmail = false,
  showAvatar = true,
  className,
}: UserBadgeProps) {
  const titleText = [fullName ?? shortName, email].filter(Boolean).join(" • ");

  return (
    <span className={cn("va-user-badge", className)} title={titleText}>
      {showAvatar && (
        <span className="va-user-avatar" aria-hidden="true">
          {getInitials(fullName || shortName)}
        </span>
      )}
      <span className="va-user-badge-text">
        <span className="va-user-badge-name">{shortName}</span>
        {showEmail && email && <span className="va-user-badge-email">{email}</span>}
      </span>
    </span>
  );
}
