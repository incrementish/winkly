import { cloneElement, type ReactElement, type ReactNode } from "react";

export function AppLayout({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `app flex min-h-0 flex-1 overflow-hidden chat-mobile:relative chat-mobile:grid chat-mobile:grid-cols-1 chat-mobile:grid-rows-1 chat-mobile:p-0 ${children.props.className ?? ""}`,
  });
}

export function AppShell({
  signedIn,
  children,
}: {
  signedIn: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`app-shell flex h-dvh flex-col overflow-hidden ${signedIn ? "" : "signed-out"}`}
    >
      {children}
    </div>
  );
}
