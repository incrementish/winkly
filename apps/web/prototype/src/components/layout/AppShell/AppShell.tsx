import type { ReactNode } from "react";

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
