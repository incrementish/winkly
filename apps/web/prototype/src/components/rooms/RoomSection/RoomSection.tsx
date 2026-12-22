import type { ReactNode } from "react";

export function RoomSection({
  title,
  description,
  theme,
  icon,
  children,
}: {
  title: string;
  description: string;
  theme: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className="rooms-section overflow-hidden rounded-room-section border border-solid border-room-section-border border-t-3 border-t-room-accent bg-room-section-surface"
      aria-label={title}
      data-room-theme={theme}
    >
      <div className="border-0 border-b border-solid border-room-border bg-room-section p-5">
        <h2 className="flex items-center gap-inline text-section-title tracking-brand text-white [&>svg]:shrink-0 [&>svg]:text-room-accent">
          {icon}
          {title}
        </h2>
        <p className="mt-inline-compact! text-body leading-room-description text-text-primary">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}
