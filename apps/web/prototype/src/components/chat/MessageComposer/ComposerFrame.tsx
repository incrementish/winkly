import { cloneElement, type ComponentProps, type ReactElement } from "react";

export function ComposerFrame({
  children,
  border = true,
  inset = true,
}: {
  children: ReactElement<ComponentProps<"form">>;
  border?: boolean;
  inset?: boolean;
}) {
  return cloneElement(children, {
    className: `composer flex items-center gap-2 border-0 ${border ? "border-t" : ""} border-solid border-border-divider ${inset ? "min-h-conversation-footer px-4 py-2.5 chat-mobile:px-3 chat-mobile:pt-2 chat-mobile:pb-safe-area-mobile" : ""} ${children.props.className ?? ""}`,
  });
}
