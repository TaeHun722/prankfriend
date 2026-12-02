import type { ButtonHTMLAttributes } from "react";

const variants = {
  primary: "bg-amber-500 text-black hover:bg-amber-400 disabled:bg-neutral-700 disabled:text-neutral-400",
  secondary: "bg-neutral-800 text-neutral-100 hover:bg-neutral-700 border border-neutral-700 disabled:opacity-50",
  ghost: "text-neutral-300 hover:text-white disabled:opacity-50",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return (
    <button
      {...props}
      className={`min-h-12 rounded-xl px-4 py-3 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    />
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-950/60 px-3 py-2 text-sm text-red-200">
      {children}
    </p>
  );
}
