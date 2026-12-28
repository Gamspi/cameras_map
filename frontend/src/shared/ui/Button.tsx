import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@shared/lib";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "link"
  | "link-neutral";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "secondary",
      size = "md",
      leftIcon,
      rightIcon,
      fullWidth = false,
      className,
      children,
      type = "button",
      style,
      ...rest
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "va-btn",
          `va-btn--${variant}`,
          `va-btn--${size}`,
          className,
        )}
        style={fullWidth ? { width: "100%", ...style } : style}
        {...rest}
      >
        {leftIcon}
        {children}
        {rightIcon}
      </button>
    );
  },
);

Button.displayName = "Button";
