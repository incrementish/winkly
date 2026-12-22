import type { ReactNode } from "react";
import { SidebarContent } from "../../layout/SidebarContent/SidebarContent";
import { SidebarHeading } from "../../layout/SidebarHeading/SidebarHeading";
import { Sidebar } from "../../layout/Sidebar/Sidebar";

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
      <Sidebar>
        <aside
          id="room-members-sidebar"
          className="room-sidebar"
          aria-label="Room members"
          aria-hidden={!open}
          inert={!open}
        >
          <SidebarHeading room roomTheme={theme}>
            <h2 className="text-sidebar-title tracking-sidebar-title">
              People
            </h2>
            {open && filters}
          </SidebarHeading>
          <SidebarContent>{children}</SidebarContent>
        </aside>
      </Sidebar>
    </div>
  );
}
