import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@shared/lib";
import { Icon } from "./Icon";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  closeOnBackdrop?: boolean;
  className?: string;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  closeOnBackdrop = true,
  className,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="va-modal-backdrop"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "va-modal",
          size === "sm" && "va-modal--sm",
          size === "lg" && "va-modal--lg",
          className,
        )}
      >
        {(title !== undefined) && (
          <div className="va-modal-header">
            <h2 className="va-modal-title">{title}</h2>
            <button
              type="button"
              className="va-icon-btn"
              onClick={onClose}
              aria-label="Закрыть"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        )}
        <div className="va-modal-body">{children}</div>
        {footer !== undefined && <div className="va-modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
