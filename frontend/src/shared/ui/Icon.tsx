import type { CSSProperties } from "react";
import { ICONS, type IconName } from "@shared/assets/icons";

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  alt?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 16, className, alt = "", style }: IconProps) {
  return (
    <img
      src={ICONS[name]}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      className={className}
      draggable={false}
      style={{ display: "inline-block", flexShrink: 0, ...style }}
    />
  );
}

export type { IconName };
