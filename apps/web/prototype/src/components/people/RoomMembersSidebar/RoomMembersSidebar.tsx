import type { ReactNode } from "react";
import { SidebarContent } from "../../layout/SidebarContent/SidebarContent";

export function RoomMembersSidebar({
  open,
  theme,
  filters,
  children,
}: {
  open: boolean;
  theme?: string;
  filters?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="room-sidebar-frame min-w-0 flex-none basis-0 overflow-hidden transition-sidebar duration-240 ease-sidebar">
      <aside
        id="room-members-sidebar"
        className="sidebar room-sidebar"
        aria-label="Room members"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="sidebar-heading" data-room-theme={theme}>
          <h2>People</h2>
          {open && filters}
        </div>
        <SidebarContent>{children}</SidebarContent>
      </aside>
    </div>
  );
}
