import { Fragment, type ReactNode } from "react";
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
      className="rooms-section flex h-room-section flex-col overflow-hidden rounded-room-section border border-solid border-room-section-border border-t-3 border-t-room-accent bg-room-section-surface"
      aria-label={interactive ? title : undefined}
      data-room-theme={theme}
    >
      <div className="shrink-0 border-0 border-b border-solid border-room-border bg-room-section p-5">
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
        className="min-h-0 flex-1 overflow-y-auto"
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

export function RoomListGroups<T extends { isRegion?: boolean | null }>({
  rooms,
  renderRoom,
}: {
  rooms: T[];
  renderRoom: (room: T) => ReactNode;
}) {
  const regular = rooms.filter((room) => !room.isRegion);
  const regions = rooms.filter((room) => room.isRegion);
  return (
    <>
      {[regular, regions].map(
        (group, index) =>
          group.length > 0 && (
            <Fragment key={index}>
              {index === 1 && regular.length > 0 && (
                <hr className="mx-section-inset my-0 border-0 border-t border-solid border-border-list-divider" />
              )}
              <div className="p-1.5">{group.map(renderRoom)}</div>
            </Fragment>
          ),
      )}
    </>
  );
}
