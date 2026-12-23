import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("prototype");
  return (
    <div
      className={`room-sidebar-frame min-w-0 flex-none overflow-hidden transition-sidebar duration-240 ease-sidebar motion-reduce:transition-none chat-mobile:contents ${open ? "basis-sidebar" : "basis-0"}`}
    >
      <Sidebar>
        <aside
          id="room-members-sidebar"
          className={`room-sidebar h-full transition-transform duration-240 ease-sidebar motion-reduce:transition-none chat-mobile:hidden chat-mobile:translate-x-0 chat-mobile:transition-none chat-mobile:[.show-chat.show-room-members_&]:flex ${open ? "translate-x-0" : "translate-x-full"}`}
          aria-label={t("roomMembers")}
          aria-hidden={!open}
          inert={!open}
        >
          <SidebarHeading room roomTheme={theme}>
            <h2 className="text-sidebar-title tracking-sidebar-title">
              {t("people")}
            </h2>
            {open && filters}
          </SidebarHeading>
          <SidebarContent>{children}</SidebarContent>
        </aside>
      </Sidebar>
    </div>
  );
}
