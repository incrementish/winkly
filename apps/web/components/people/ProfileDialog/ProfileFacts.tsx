import type { ReactNode } from "react";

export function ProfileFacts({ children }: { children: ReactNode }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-4 @[480px]:grid-cols-4 [&_dt]:text-caption [&_dt]:font-bold [&_dt]:text-text-muted [&_dd]:m-0 [&_dd]:mt-1.5 [&_dd]:text-body [&_dd]:leading-dialog-fact">
      {children}
    </dl>
  );
}
