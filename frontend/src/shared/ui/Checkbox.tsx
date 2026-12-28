import { useId, type ChangeEvent, type ReactNode } from "react";
import { cn } from "@shared/lib";

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean, event: ChangeEvent<HTMLInputElement>) => void;
  label?: ReactNode;
  disabled?: boolean;
  className?: string;
  id?: string;
  name?: string;
  ariaLabel?: string;
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  className,
  id,
  name,
  ariaLabel,
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <label
      htmlFor={inputId}
      className={cn("va-checkbox", disabled && "va-checkbox--disabled", className)}
    >
      <input
        id={inputId}
        name={name}
        type="checkbox"
        className="va-checkbox-input"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked, event)}
      />
      <span className="va-checkbox-box" aria-hidden="true">
        {checked && (
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M2.5 6.2L5 8.7L9.5 3.5"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {label !== undefined && <span>{label}</span>}
    </label>
  );
}
