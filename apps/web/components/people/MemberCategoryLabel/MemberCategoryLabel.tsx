import type { ReactNode } from "react";

export function MemberCategoryLabel({ children }: { children: ReactNode }) {
  return (
    <span className="member-category-label inline-flex items-center gap-inline-tight [&_svg]:shrink-0 [&_svg]:text-accent">
      {children}
    </span>
  );
}
