import { ChevronRight } from "lucide-react";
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

import { fetchRooms, localizeRoom, type Room } from "../api";
import { createLobbySocket, type CreateLobbySocket } from "../chat/socket";
import { roomVars, sortRooms } from "../roomThemes";
import { LoadError, Loading } from "./LoadState";
import { RoomIcon } from "./RoomIcon";
import { ContentHeading } from "./Typography";

type RoomsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; rooms: Room[] };

function pulseCard(card: HTMLElement) {
  if (
    typeof card.animate !== "function" ||
    typeof window.matchMedia !== "function" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const style = getComputedStyle(card);
  const color = style.getPropertyValue("--room-accent").trim() || style.color;
  card.animate(
    [
      { boxShadow: `0 0 0 0 ${color}` },
      { boxShadow: "0 0 0 12px transparent" },
    ],
    { duration: 300, easing: "ease-out" },
  );
}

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
}

export function Lobby({ state, notice, onRetry, onSelect }: LobbyProps) {
  const { t, i18n } = useTranslation();

  return (
    <section
      aria-labelledby="lobby-heading"
      className="flex flex-1 flex-col gap-12"
    >
      <div className="lobby-hero site-overlay">
        {notice && (
          <div className="relative z-10 mx-auto flex w-full max-w-(--page-container-width) flex-col gap-4 px-(--page-gutter) pt-6">
            {notice}
          </div>
        )}
        <div className="lobby-hero-content">
          <div className="relative z-10 flex min-w-0 flex-col gap-2">
            <h2 className="lobby-hero-title text-white">
              {t("lobby.heroTagline")}
            </h2>
            <p className="max-w-xl text-base leading-7 text-neutral-400 sm:text-xl">
              {t("lobby.intro")}
            </p>
          </div>
          <div
            aria-hidden="true"
            className="relative hidden aspect-square w-full md:block"
          >
            <div
              className="lobby-decor-icon lobby-decor-dating grid size-10 place-items-center"
              style={roomVars("dating")}
            >
              <RoomIcon slug="dating" className="size-5" />
            </div>
            <div
              className="lobby-decor-icon lobby-decor-gaming grid size-10 place-items-center"
              style={roomVars("gaming")}
            >
              <RoomIcon slug="gaming" className="size-5" />
            </div>
            <div
              className="lobby-decor-icon lobby-decor-music grid size-10 place-items-center"
              style={roomVars("music")}
            >
              <RoomIcon slug="music" className="size-5" />
            </div>
            <div
              className="lobby-decor-icon lobby-decor-tech grid size-10 place-items-center"
              style={roomVars("tech-talk")}
            >
              <RoomIcon slug="tech-talk" className="size-5" />
            </div>
            <div
              className="lobby-decor-icon lobby-decor-general grid size-10 place-items-center"
              style={roomVars("general")}
            >
              <RoomIcon slug="general" className="size-5" />
            </div>
            <div
              className="lobby-decor-icon lobby-decor-random grid size-10 place-items-center"
              style={roomVars("random")}
            >
              <RoomIcon slug="random" className="size-5" />
            </div>
            <div className="absolute inset-0 z-10 grid place-items-center">
              <div className="lobby-brand-mark grid size-16 place-items-center">
                <img src="/favicon.svg" alt="" className="size-12" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="lobby-rooms mx-auto flex w-full flex-1 flex-col gap-4">
        <div className="space-y-3">
          <ContentHeading id="lobby-heading">
            {t("lobby.heading")}
          </ContentHeading>
        </div>

        {state.status === "loading" && <Loading>{t("lobby.loading")}</Loading>}

        {state.status === "error" && (
          <LoadError
            message={t("lobby.loadError")}
            retryLabel={t("lobby.retry")}
            onRetry={onRetry}
          />
        )}

        {state.status === "ready" && state.rooms.length === 0 && (
          <p>{t("lobby.empty")}</p>
        )}

        {state.status === "ready" && state.rooms.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {sortRooms(state.rooms, i18n.language).map((room) => {
              return (
                <li
                  key={room.id}
                  style={roomVars(room.slug)}
                  className="lobby-room-card group relative flex items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--room-accent)_40%,var(--color-neutral-700))] bg-(--room-card)/85 p-4 shadow-[0_12px_30px_#00000022] backdrop-blur-xl transition duration-200 focus-within:border-(--room-accent) focus-within:shadow-[0_18px_40px_#00000050] hover:border-(--room-accent) hover:shadow-[0_18px_40px_#00000050]"
                >
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-2 font-medium">
                      <RoomIcon slug={room.slug} />
                      {room.name}
                    </h3>
                    {room.description && (
                      <p className="mt-1 text-sm text-neutral-400">
                        {room.description}
                      </p>
                    )}
                    {(typeof room.memberCount === "number" ||
                      typeof room.maxMembers === "number") && (
                      <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-neutral-500">
                        {typeof room.memberCount === "number" && (
                          <span
                            className={
                              room.memberCount > 0 ? "text-(--room-accent)" : ""
                            }
                          >
                            {t("lobby.inRoom", { count: room.memberCount })}
                          </span>
                        )}
                        {typeof room.maxMembers === "number" && (
                          <span>
                            {t("lobby.capacity", { count: room.maxMembers })}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <span
                    aria-hidden="true"
                    className="grid shrink-0 place-items-center text-neutral-500"
                  >
                    <ChevronRight className="size-8 transition group-hover:text-(--room-accent) group-focus-within:text-(--room-accent) motion-safe:group-hover:translate-x-1 motion-safe:group-focus-within:translate-x-1" />
                  </span>
                  {/* Over the whole card, so that all of it is the way in. */}
                  <button
                    type="button"
                    onClick={(event) => {
                      pulseCard(event.currentTarget);
                      onSelect(room);
                    }}
                    aria-label={t("lobby.join", { name: room.name })}
                    className="absolute inset-0 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-400"
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
