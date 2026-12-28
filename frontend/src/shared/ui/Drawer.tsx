import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@shared/lib";
import { Icon } from "./Icon";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  showBackdrop?: boolean;
  inline?: boolean;
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  showBackdrop = true,
  inline = false,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const panel = (
    <aside
      className={cn("va-drawer", inline && "va-drawer--inline", className)}
      role="complementary"
      aria-label={typeof title === "string" ? title : "Детали"}
    >
      <div className="va-drawer-header">
        <h2 className="va-drawer-title">{title}</h2>
        <button
          type="button"
          className="va-icon-btn"
          onClick={onClose}
          aria-label="Закрыть панель"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="va-drawer-body">{children}</div>
      {footer !== undefined && <div className="va-drawer-footer">{footer}</div>}
    </aside>
  );

  if (inline) {
    return panel;
  }

  return createPortal(
    <>
      {showBackdrop && (
        <div
          className="va-drawer-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      {panel}
    </>,
    document.body,
  );
}
