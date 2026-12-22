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
      className="rooms-section overflow-hidden rounded-[14px] border border-solid border-[color-mix(in_srgb,var(--room-accent)_55%,#414245)] border-t-[3px] border-t-[var(--room-accent)] bg-[color-mix(in_srgb,var(--room-accent)_6%,#38393b)]"
      aria-label={title}
      data-room-theme={theme}
    >
      <div className="border-0 border-b border-solid border-[var(--room-border)] bg-[linear-gradient(135deg,color-mix(in_srgb,var(--room-accent)_24%,#252628),color-mix(in_srgb,var(--room-accent)_14%,#252628))] p-5">
        <h2 className="flex items-center gap-[9px] text-[18px] tracking-[-0.02em] text-white [&>svg]:shrink-0 [&>svg]:text-[var(--room-accent)]">
          {icon}
          {title}
        </h2>
        <p className="mt-[7px]! text-[14px] leading-[1.6] text-[#f3f3f4]">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}
