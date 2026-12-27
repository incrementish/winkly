import type { ReactNode } from "react";

export function ProfileDetails({ children }: { children: ReactNode }) {
  return (
    <div className="profile-details @container mt-6 grid gap-5 border-0 border-t border-solid border-border-divider pt-5 text-left">
      {children}
    </div>
  );
}

export function ProfileAbout({
  title,
  children,
  separated = false,
}: {
  title: string;
  children: ReactNode;
  separated?: boolean;
}) {
  return (
    <section
      className={
        separated
          ? "border-0 border-t border-solid border-border-divider pt-5"
          : ""
      }
    >
      <h3 className="text-caption font-bold text-text-muted">{title}</h3>
      <p className="mt-1.5! text-body leading-normal whitespace-pre-wrap wrap-anywhere text-text-primary">
        {children}
      </p>
    </section>
  );
}
