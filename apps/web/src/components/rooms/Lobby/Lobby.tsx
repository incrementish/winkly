import {
  Flame,
  FlaskConical,
  Heart,
  Mars,
  NonBinary,
  MessageCircle,
  UsersRound,
  Venus,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import { fetchRooms, localizeRoom, type Room } from "../../../api";
import {
  createLobbySocket,
  type CreateLobbySocket,
} from "../../../chat/socket";
import { groupRoomsByCategory, isTestingRoom } from "../../../roomThemes";
import { LoadError, Loading } from "../../ui/LoadState/LoadState";
import {
  RoomListGroups,
  RoomSection,
} from "../../../../components/rooms/RoomSection/RoomSection";
import { RoomListItem } from "../../../../components/rooms/RoomListItem/RoomListItem";
import { RoomsHero } from "../../../../components/rooms/RoomsHero/RoomsHero";
import { RoomsOverview } from "../../../../components/rooms/RoomsOverview/RoomsOverview";
import type { SitePage } from "../../../../components/layout/SiteFooter/SiteFooter";

type RoomsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; rooms: Room[] };

const categoryIcons = {
  admin: FlaskConical,
  casual: UsersRound,
  dating: Heart,
  naughty: Flame,
  men: Mars,
  women: Venus,
  trans: NonBinary,
  other: MessageCircle,
};

export const heroIcons = [
  { id: "casual", theme: "casual", icon: UsersRound },
  { id: "dating", theme: "dating", icon: Heart },
  { id: "naughty", theme: "naughty", icon: Flame },
  { id: "men", theme: "men", icon: Mars },
  { id: "women", theme: "women", icon: Venus },
  { id: "trans", theme: "trans", icon: NonBinary },
];

export function useRooms(
  lobbyOpen = false,
  connect: CreateLobbySocket = createLobbySocket,
) {
  const { i18n } = useTranslation();
  const [fetched, setState] = useState<RoomsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [lobbyConnected, setLobbyConnected] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const wasAway = useRef(false);
  const language = i18n.resolvedLanguage;

  // Names and descriptions in the language shown, which can change without fetching the rooms again.
  const state = useMemo<RoomsState>(
    () =>
      fetched.status === "ready"
        ? {
            status: "ready",
            rooms: fetched.rooms.map((room) => localizeRoom(room, language)),
          }
        : fetched,
    [fetched, language],
  );

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });

    fetchRooms(controller.signal)
      .then((rooms) => {
        setState({ status: "ready", rooms });
        setRefreshFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });

    return () => controller.abort();
  }, [attempt]);

  // Quietly, so a failed refresh keeps the rooms that are shown.
  useEffect(() => {
    if (!lobbyOpen) {
      wasAway.current = true;
      return;
    }

    const controller = new AbortController();
    const refresh = () =>
      fetchRooms(controller.signal)
        .then((rooms) => {
          setState({ status: "ready", rooms });
          setRefreshFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setRefreshFailed(true);
        });

    // Back from a room, where the numbers have moved on.
    if (wasAway.current) {
      wasAway.current = false;
      void refresh();
    }

    return () => {
      controller.abort();
    };
  }, [lobbyOpen]);

  const shouldRefresh = useEffectEvent(
    (change?: { kind?: string }) => lobbyOpen || change?.kind !== "presence",
  );

  useEffect(() => {
    const controller = new AbortController();
    const socket = connect();
    let fetching = false;
    let pending = false;
    const refresh = async () => {
      if (controller.signal.aborted) return;
      if (fetching) {
        pending = true;
        return;
      }
      fetching = true;
      try {
        const rooms = await fetchRooms(controller.signal);
        if (!controller.signal.aborted) {
          setState({ status: "ready", rooms });
          setRefreshFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setRefreshFailed(true);
      } finally {
        fetching = false;
        if (pending) {
          pending = false;
          void refresh();
        }
      }
    };
    socket.on("connect", () => {
      if (controller.signal.aborted) return;
      setLobbyConnected(true);
      void refresh();
    });
    const disconnected = () => {
      if (!controller.signal.aborted) setLobbyConnected(false);
    };
    socket.on("disconnect", disconnected);
    socket.on("connect_error", disconnected);
    socket.on("rooms:changed", (change?: { kind?: string }) => {
      if (shouldRefresh(change)) void refresh();
    });
    return () => {
      controller.abort();
      socket.disconnect();
    };
  }, [connect]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  // Quietly, like the refresh above: for the numbers to be right when they are looked at.
  const refresh = useCallback(() => {
    fetchRooms()
      .then((rooms) => setState({ status: "ready", rooms }))
      .catch(() => undefined);
  }, []);

  return {
    state,
    retry,
    refresh,
    liveUpdates: lobbyConnected && !refreshFailed,
  };
}

interface LobbyProps {
  state: RoomsState;
  notice?: ReactNode;
  onRetry: () => void;
  onSelect: (room: Room) => void;
  onNavigate: (page: SitePage) => void;
}

export function Lobby({
  state,
  notice,
  onRetry,
  onSelect,
  onNavigate,
}: LobbyProps) {
  const { t } = useTranslation();

  return (
    <div className="show-chat flex h-[calc(100dvh-var(--header-height))] min-h-0 min-w-0 bg-surface-canvas">
      <RoomsOverview
        loading={state.status === "loading"}
        hero={
          <RoomsHero
            icons={heroIcons}
            title={t("lobby.heroTagline")}
            description={t("lobby.intro")}
          />
        }
        notice={notice && <div className="mb-4">{notice}</div>}
        onNavigate={onNavigate}
      >
        <RoomDirectory state={state} onRetry={onRetry} onSelect={onSelect} />
      </RoomsOverview>
    </div>
  );
}

export function RoomDirectory({
  state,
  onRetry,
  onSelect,
  currentRoom,
  disabled = false,
}: Pick<LobbyProps, "state" | "onRetry" | "onSelect"> & {
  currentRoom?: string;
  disabled?: boolean;
}) {
  const { t, i18n } = useTranslation();
  if (state.status === "loading")
    return <Loading>{t("lobby.loading")}</Loading>;
  if (state.status === "error")
    return (
      <LoadError
        message={t("lobby.loadError")}
        retryLabel={t("lobby.retry")}
        onRetry={onRetry}
      />
    );
  const rooms = state.rooms.filter((room) => !isTestingRoom(room.slug));
  if (!rooms.length) return <p>{t("lobby.empty")}</p>;

  return groupRoomsByCategory(rooms, i18n.language).map(
    ({ category, rooms }) => {
      const Icon = categoryIcons[category];
      return (
        <RoomSection
          key={category}
          title={t(`lobby.categories.${category}.title`)}
          description={t(`lobby.categories.${category}.description`)}
          theme={
            category === "admin" || category === "other" ? "casual" : category
          }
          headingLevel="h2"
          icon={<Icon aria-hidden="true" size={20} />}
        >
          <RoomListGroups
            rooms={rooms}
            renderRoom={(room) => (
              <RoomListItem
                key={room.id}
                name={room.name}
                fullName={t(
                  room.slug === currentRoom ? "lobby.open" : "lobby.join",
                  { name: room.name },
                )}
                description={room.description ?? ""}
                people={room.memberCount}
                joined={room.slug === currentRoom}
                disabled={disabled && room.slug !== currentRoom}
                countLabel={[
                  typeof room.memberCount === "number"
                    ? t("lobby.inRoom", { count: room.memberCount })
                    : t("liveRoomsCountUnavailable", { ns: "prototype" }),
                  ...(typeof room.maxMembers === "number"
                    ? [t("lobby.capacity", { count: room.maxMembers })]
                    : []),
                ].join(". ")}
                onOpen={() => onSelect(room)}
              />
            )}
          />
        </RoomSection>
      );
    },
  );
}
