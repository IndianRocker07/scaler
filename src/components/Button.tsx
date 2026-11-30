import { forwardRef } from "react";
import styles from "./Button.module.css";

export type ButtonVariant = "default" | "primary" | "mint" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

/**
 * Pill button. default = neumorphic raised, primary = flat mint,
 * mint = success, danger = coral, ghost = text-only. `square` makes it a round icon button.
 */
export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; square?: boolean }
>(function Button({ variant = "default", size = "md", square, className = "", type = "button", children, ...rest }, ref) {
  return (
    <button ref={ref} type={type} data-variant={variant} data-size={size} data-square={square ? 1 : undefined} className={`${styles.btn} ${className}`} {...rest}>
      <span className={styles.label}>{children}</span>
    </button>
  );
});
