import type { ReactNode } from "react";

export function ProfileInterestList({
  title,
  items,
  empty,
  renderItem = (item) => item,
}: {
  title: string;
  items: string[];
  empty?: ReactNode;
  renderItem?: (item: string) => ReactNode;
}) {
  return (
    <section>
      <h3 className="text-caption font-bold text-text-muted">{title}</h3>
      {items.length ? (
        <ul className="mt-2 flex list-none flex-wrap gap-1.5 p-0">
          {items.map((item) => (
            <li
              key={item}
              className="rounded-full bg-surface-tab-selected px-2.5 py-1.5 text-label text-text-tab-selected"
            >
              {renderItem(item)}
            </li>
          ))}
        </ul>
      ) : empty ? (
        <p className="mt-1.5! text-body text-text-primary">{empty}</p>
      ) : null}
    </section>
  );
}
