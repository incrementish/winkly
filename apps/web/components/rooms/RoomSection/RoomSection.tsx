import type { ReactNode } from "react";
import { useGridNavigation } from "../../../legacy/gridNavigation";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export function RoomSection({
  title,
  description,
  theme,
  icon,
  children,
  interactive = true,
  headingLevel: Heading = "h2",
}: {
  title: string;
  description: string;
  theme: string;
  icon: ReactNode;
  children: ReactNode;
  interactive?: boolean;
  headingLevel?: "h2" | "h3";
}) {
  const { ref, onFocus, onKeyDown } = useGridNavigation();

  return (
    <section
      className="rooms-section overflow-hidden rounded-room-section border border-solid border-room-section-border border-t-3 border-t-room-accent bg-room-section-surface"
      aria-label={interactive ? title : undefined}
      data-room-theme={theme}
    >
      <div className="border-0 border-b border-solid border-room-border bg-room-section p-5">
        <Heading className="flex items-center gap-inline text-section-title tracking-brand text-white [&>svg]:shrink-0 [&>svg]:text-room-accent">
          {icon}
          {title}
        </Heading>
        <p className="mt-inline-compact! text-body leading-room-description text-text-primary">
          {description}
        </p>
      </div>
      <ScrollArea
        ref={ref}
        className="max-h-room-list-max overflow-y-auto has-[hr]:max-h-room-list-grouped-max"
        role={interactive ? "toolbar" : undefined}
        aria-label={title}
        aria-orientation={interactive ? "vertical" : undefined}
        onFocus={onFocus}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
            return;
          onKeyDown(event);
        }}
      >
        {children}
      </ScrollArea>
    </section>
  );
}
