import { useLayoutEffect, useRef, type ReactNode } from "react";

import { SiteHeaderLayout } from "../../prototype/src/components/layout/SiteHeader/SiteHeader";
import { roomVars } from "../roomThemes";

// The bar across the top of every page: across the whole window, with the room's colours under its border when there is
// one. What is in it (a title or a way back, the menu) is the page's own.
export function HeaderFrame({
  roomSlug,
  wide = false,
  lobby = false,
  children,
}: {
  roomSlug?: string;
  // As wide as the window, for a room's page: the people on the left edge and the chat in what is left.
  wide?: boolean;
  lobby?: boolean;
  children: ReactNode;
}) {
  const header = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = document.documentElement;
    const previous = page.style.getPropertyValue("--header-height");
    const previousOffset = page.style.getPropertyValue(
      "--header-inline-offset",
    );
    const measure = () => {
      const height = header.current?.getBoundingClientRect().height;
      if (height) page.style.setProperty("--header-height", `${height}px`);
      const left = content.current?.getBoundingClientRect().left;
      if (left !== undefined)
        page.style.setProperty(
          "--header-inline-offset",
          `${Math.max(0, left)}px`,
        );
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (header.current) observer.observe(header.current);
    if (content.current) observer.observe(content.current);
    return () => {
      observer.disconnect();
      if (previous) page.style.setProperty("--header-height", previous);
      else page.style.removeProperty("--header-height");
      if (previousOffset)
        page.style.setProperty("--header-inline-offset", previousOffset);
      else page.style.removeProperty("--header-inline-offset");
    };
  }, []);
  if (roomSlug || lobby || wide) {
    return (
      <div
        ref={header}
        style={roomVars(roomSlug)}
        className="sticky top-0 z-30 flex flex-col"
      >
        <SiteHeaderLayout
          fullWidth={wide || Boolean(roomSlug)}
          roomHeader={Boolean(roomSlug)}
          contentRef={(element) => {
            content.current = element;
          }}
        >
          {children}
        </SiteHeaderLayout>
      </div>
    );
  }
  return (
    <div ref={header} style={roomVars(roomSlug)} className="sticky top-0 z-30">
      <div className="site-header-surface border-b border-[var(--room-border,var(--color-neutral-800))]">
        <header
          ref={content}
          className={`relative mx-auto flex min-h-14 items-center justify-between gap-2 px-(--page-gutter) sm:gap-3 ${wide ? "max-w-none" : "max-w-(--page-container-width)"}`}
        >
          {children}
        </header>
      </div>
    </div>
  );
}
