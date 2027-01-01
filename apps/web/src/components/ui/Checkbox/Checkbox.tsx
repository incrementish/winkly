import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  appearance?: "default" | "form";
};

export function Checkbox({
  className,
  appearance = "default",
  ...props
}: CheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      className={clsx(
        "size-4 shrink-0",
        appearance === "form"
          ? "accent-surface-notification"
          : "accent-indigo-500",
        className,
      )}
    />
  );
}

export function CheckboxField({
  label,
  appearance,
  ...props
}: CheckboxProps & { label: ReactNode }) {
  return (
    <label
      className={clsx(
        "flex items-center gap-2 py-1",
        appearance === "form" ? "text-body text-text-primary" : "text-sm",
      )}
    >
      <Checkbox {...props} appearance={appearance} />
      {label}
    </label>
  );
}
