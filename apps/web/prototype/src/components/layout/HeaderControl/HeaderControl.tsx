import { cloneElement, type ReactElement } from "react";

export function HeaderControl({
  children,
  variant = "icon",
}: {
  children: ReactElement<{ className?: string }>;
  variant?: "icon" | "profile" | "auth" | "signup";
}) {
  return cloneElement(children, {
    className: `h-10 border-0 hover:bg-surface-active data-open:bg-surface-active ${
      variant === "auth" || variant === "signup"
        ? "inline-flex w-auto items-center justify-center gap-inline-compact rounded-filter px-3 py-0 text-body! font-semibold! whitespace-nowrap compact-header:gap-1.5 compact-header:px-2 compact-header:text-label! compact-header:[&_svg]:size-section-inset"
        : "grid w-10 place-items-center rounded-full"
    } ${
      variant === "profile"
        ? "bg-surface-header-profile font-avatar! text-white"
        : variant === "signup"
          ? "bg-surface-tab-selected text-text-primary"
          : "bg-transparent text-text-primary"
    } ${children.props.className ?? ""}`,
  });
}
