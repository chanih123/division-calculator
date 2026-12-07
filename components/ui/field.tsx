import type { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  /** Element id, when the same field name appears in several forms on one page. */
  id?: string;
  error?: string;
};

// Labeled text field, min height 44px, 12px corners.
export function Field({ label, name, id, error, className = "", ...rest }: Props) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`min-h-11 rounded-xl border bg-white px-3.5 text-base text-ink outline-none focus:border-link ${
          error ? "border-danger" : "border-line"
        } ${className}`}
        {...rest}
      />
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
