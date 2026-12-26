import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";

type CheckboxProps = Omit<ComponentProps<"input">, "type">;

export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      className={clsx("size-4 shrink-0 accent-indigo-500", className)}
    />
  );
}

export function CheckboxField({
  label,
  ...props
}: CheckboxProps & { label: ReactNode }) {
  return (
    <label className="flex items-center gap-2 py-1 text-sm">
      <Checkbox {...props} />
      {label}
    </label>
  );
}
