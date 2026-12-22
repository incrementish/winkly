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
    <div className="room-sidebar-frame min-w-0 flex-[0_0_0] overflow-hidden transition-[flex-basis] duration-[240ms] ease-[ease]">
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
