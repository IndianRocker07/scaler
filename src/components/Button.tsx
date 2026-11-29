import { forwardRef } from "react";

export type ButtonVariant = "default" | "primary" | "mint" | "danger" | "ghost";

export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; square?: boolean }>(
  function Button({ variant = "default", square, className = "", type = "button", ...rest }, ref) {
    return <button ref={ref} type={type} data-variant={variant} className={`btn ${square ? "square" : ""} ${className}`} {...rest} />;
  },
);
