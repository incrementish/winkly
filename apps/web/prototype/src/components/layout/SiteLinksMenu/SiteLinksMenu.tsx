import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { FileText, ShieldCheck } from "lucide-react";
import { ScrollArea } from "../ScrollArea/ScrollArea";
import { menuPanelClassName } from "../../ui/ActionMenu/ActionMenu";

export function SiteLinksMenu({
  onNavigate,
  titles,
}: {
  onNavigate: (page: "terms" | "privacy") => void;
  titles: { terms: string; privacy: string };
}) {
  return (
    <Menu>
      <MenuButton className="header-control" aria-label="Site links">
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          {[5, 12, 19].flatMap((cx) =>
            [5, 12, 19].map((cy) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.3" />
            )),
          )}
        </svg>
      </MenuButton>
      <MenuItems
        as={ScrollArea}
        anchor="bottom end"
        className={`${menuPanelClassName} profile-menu`}
      >
        {(
          [
            { page: "terms", Icon: FileText },
            { page: "privacy", Icon: ShieldCheck },
          ] as const
        ).map(({ page, Icon }) => (
          <MenuItem key={page}>
            {({ close }) => (
              <a
                href={`/${page}`}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  event.preventDefault();
                  close();
                  onNavigate(page);
                }}
              >
                <Icon size={18} aria-hidden="true" />
                {titles[page]}
              </a>
            )}
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
