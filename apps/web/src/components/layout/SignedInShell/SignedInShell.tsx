import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";

import type { DirectApi } from "../../../chat/useChat";
import {
  conversationFocusTarget,
  focusAfterNavigation,
  roomsFocusTarget,
} from "../../../focusNavigation";
import { Sidebar } from "../../../../components/layout/Sidebar/Sidebar";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { useMemberFeatures } from "../../people/MemberFeatures/MemberFeatures";
import { RoomPanel, type SidebarRoom } from "../../rooms/RoomPanel/RoomPanel";
import { ViewTransition } from "../ViewTransition/ViewTransition";

export function SignedInShell({
  children,
  page,
  sidebarOpen,
  mobile,
  onSidebarChange,
  focusSidebar,
  homeAction,
  onHome,
  rooms,
  roomHistoryError,
  direct,
  selfGuestId,
}: {
  children: ReactNode;
  page: "terms" | "privacy" | "about" | null;
  sidebarOpen: boolean;
  mobile: boolean;
  onSidebarChange: (open: boolean) => void;
  focusSidebar: boolean;
  homeAction: RefObject<(() => void) | null>;
  onHome: () => void;
  rooms: SidebarRoom[];
  roomHistoryError?: string | null;
  direct: DirectApi;
  selfGuestId: string;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const sidebar = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const showRooms = (focusPage = false) => {
    direct.close();
    features?.closeConversation();
    if (mobile) onSidebarChange(false);
    onHome();
    if (focusPage && content.current)
      focusAfterNavigation(content.current, () => {
        const page =
          content.current?.querySelector<HTMLElement>(".rooms-overview");
        return page ? roomsFocusTarget(page) : null;
      });
  };
  useLayoutEffect(() => {
    const open = () => showRooms();
    homeAction.current = open;
    return () => {
      if (homeAction.current === open) homeAction.current = null;
    };
  });
  useLayoutEffect(() => {
    if (sidebarOpen && focusSidebar) {
      sidebar.current
        ?.querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
    }
  }, [sidebarOpen, focusSidebar]);
  const openConversation = (target: string) => {
    if (!features) {
      setError("unavailable");
      return;
    }
    setError(null);
    direct.close();
    features.openConversation(target);
    if (mobile) onSidebarChange(false);
    if (
      content.current &&
      document.documentElement.dataset.pointer !== "touch"
    ) {
      const conversationTarget =
        features.simulation?.targetFor(target) ?? target;
      focusAfterNavigation(content.current, () =>
        content.current
          ? conversationFocusTarget(content.current, conversationTarget)
          : null,
      );
    }
  };
  const conversation = features?.conversation;
  const pageOpen = Boolean(page);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden chat-mobile:grid chat-mobile:grid-cols-1 chat-mobile:grid-rows-1">
      <Sidebar>
        <aside
          ref={sidebar}
          id="account-chat-sidebar"
          aria-label={t("room.chats")}
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
          className={`panel border-r border-solid border-border-shell ${sidebarOpen ? "" : "hidden"}`}
        >
          <RoomPanel
            mode="chats"
            roomsSelected={!pageOpen && !conversation}
            selectedPerson={features?.conversationTarget}
            onBrowseRooms={() => showRooms(true)}
            roomHistory={rooms.map((room) => ({
              ...room,
              onOpen: async () => {
                try {
                  await room.onOpen();
                } finally {
                  if (mobile) onSidebarChange(false);
                }
              },
            }))}
            roomHistoryError={roomHistoryError}
            members={[]}
            selfGuestId={selfGuestId}
            threads={direct.threads}
            onOpen={(person) => openConversation(person.guestId)}
            onOpenFavorite={openConversation}
            onSetMuted={direct.setMuted}
            onSetBlocked={direct.setBlocked}
            onRemoveChat={direct.hideChat}
            blockedIds={direct.blockedIds}
            blockedPeople={direct.blockedPeople}
            blockedByIds={direct.blockedByIds}
          />
        </aside>
      </Sidebar>
      <div
        ref={content}
        data-chat-view=""
        className={`account-content-pane flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden chat-mobile:col-start-1 chat-mobile:row-start-1 ${mobile && sidebarOpen ? "chat-mobile:hidden" : ""}`}
      >
        {error && <ErrorAlert code={error} onDismiss={() => setError(null)} />}
        <ViewTransition
          viewKey={page ?? "lobby"}
          depth={page ? 1 : 0}
          resetScroll={false}
          mode="wait"
        >
          {conversation ? (
            <div
              data-conversation-target={
                features?.conversationTarget ?? undefined
              }
              className="m-2.5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-event border border-solid border-border-shell bg-surface-raised px-(--page-gutter) chat-mobile:m-0 chat-mobile:rounded-none chat-mobile:border-0"
            >
              {conversation}
            </div>
          ) : pageOpen ? (
            <ScrollArea className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-(--page-container-width) px-(--page-gutter) py-4">
                {children}
              </div>
            </ScrollArea>
          ) : (
            children
          )}
        </ViewTransition>
      </div>
    </div>
  );
}
