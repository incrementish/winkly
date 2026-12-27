import type { ReactNode, Ref } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SidebarContent } from "../../layout/SidebarContent/SidebarContent";
import { SidebarHeading } from "../../layout/SidebarHeading/SidebarHeading";
import { Sidebar } from "../../layout/Sidebar/Sidebar";
import { IconButton } from "../../ui/IconButton/IconButton";

export function RoomMembersSidebar({
  ref,
  open,
  theme,
  filters,
  onClose,
  children,
}: {
  ref?: Ref<HTMLElement>;
  open: boolean;
  theme?: string;
  filters?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  return (
    <div
      className={`room-sidebar-frame min-w-0 flex-none overflow-hidden transition-sidebar duration-240 ease-sidebar motion-reduce:transition-none chat-mobile:contents ${open ? "basis-sidebar" : "basis-0"}`}
    >
      <Sidebar>
        <aside
          ref={ref}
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
            {open && onClose && (
              <IconButton>
                <button
                  type="button"
                  className="members-close-mobile absolute top-inset-top right-3.5 z-1 hidden chat-mobile:grid"
                  onClick={onClose}
                  aria-label={t("collapseMembers")}
                  aria-controls="room-members-sidebar"
                  aria-expanded="true"
                >
                  <X size={21} aria-hidden="true" />
                </button>
              </IconButton>
            )}
          </SidebarHeading>
          <SidebarContent>{children}</SidebarContent>
        </aside>
      </Sidebar>
    </div>
  );
}
