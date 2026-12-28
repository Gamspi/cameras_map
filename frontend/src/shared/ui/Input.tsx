import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@shared/lib";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  wrapperClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      leftIcon,
      rightIcon,
      className,
      wrapperClassName,
      id,
      ...rest
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className={cn("va-input-wrap", wrapperClassName)}>
        {label && (
          <label htmlFor={inputId} className="va-input-label">
            {label}
          </label>
        )}
        <div className="va-input-control">
          {leftIcon && <span className="va-input-icon-left">{leftIcon}</span>}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              "va-input",
              Boolean(leftIcon) && "va-input--with-left",
              Boolean(rightIcon) && "va-input--with-right",
              Boolean(error) && "va-input--error",
              className,
            )}
            {...rest}
          />
          {rightIcon && <span className="va-input-icon-right">{rightIcon}</span>}
        </div>
        {error && <span className="va-input-error-text">{error}</span>}
      </div>
    );
  },
);

Input.displayName = "Input";
