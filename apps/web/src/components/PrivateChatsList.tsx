import { MessageSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MemberReply } from "../../../../shared/memberProtocol.mjs";
import { parseAvatar } from "../chat/avatar";
import { isStatus, type DirectThread, type Partner } from "../chat/direct";
import { ActionMenu, ActionMenuItem } from "./ActionMenu";
import { PersonListRow } from "./DirectLists";
import { ErrorAlert } from "./ErrorAlert";
import { useIdentityNames } from "./Identity";
import { useMemberFeatures } from "./MemberFeatures";
import { ThreadActions } from "./ThreadActions";

type MemberChat = Extract<
  MemberReply,
  { kind: "private-chats" }
>["chats"][number];

export function PrivateChatsList({
  threads,
  needle,
  blockedIds,
  onOpen,
  onOpenMember,
  onSetMuted,
  onSetBlocked,
  onRemoveChat,
}: {
  threads: DirectThread[];
  needle: string;
  blockedIds: string[];
  onOpen: (partner: Partner) => void;
  onOpenMember: (target: string) => void;
  onSetMuted: (target: string, muted: boolean) => void;
  onSetBlocked: (target: string, blocked: boolean) => void;
  onRemoveChat?: (target: string) => void;
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const features = useMemberFeatures();
  const request = features?.simulationFavoritesOnly
    ? undefined
    : features?.request;
  const [chats, setChats] = useState<MemberChat[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(request));
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setChats([]);
    setError(null);
    if (!request) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const all: MemberChat[] = [];
        let page = 1;
        let more = true;
        while (more) {
          const result = await request(
            { action: "private-chats", page },
            controller.signal,
          );
          if (result.kind !== "private-chats") throw new Error("unavailable");
          all.push(...result.chats);
          more = result.nextPage;
          page += 1;
        }
        if (!controller.signal.aborted) {
          setChats(all);
          setError(null);
        }
      } catch (failure) {
        if (!controller.signal.aborted)
          setError(failure instanceof Error ? failure.message : "unavailable");
      } finally {
        busy = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    setLoading(true);
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [request, features?.revision, features?.chatsRevision, retry]);

  const remove = async (target: string) => {
    if (!request) return;
    try {
      const result = await request({ action: "hide-chat", target });
      if (result.kind !== "ok") throw new Error("unavailable");
      setChats((previous) =>
        previous.filter((chat) => chat.profile.id !== target),
      );
      setError(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "unavailable");
    }
  };
  const rows = [
    ...threads
      .filter(
        (thread) =>
          !thread.hidden && thread.nickname.toLowerCase().includes(needle),
      )
      .map((thread) => ({
        kind: "live" as const,
        thread,
        at:
          [...thread.entries].reverse().find((entry) => !isStatus(entry))
            ?.sentAt ?? "",
      })),
    ...chats
      .filter((chat) => chat.profile.nickname.toLowerCase().includes(needle))
      .map((chat) => ({ kind: "member" as const, chat, at: chat.activityAt })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="panel-list">
      <ErrorAlert code={error} />
      {error && (
        <button
          type="button"
          className="text-sm underline"
          onClick={() => setRetry((value) => value + 1)}
        >
          {t("dm.retry")}
        </button>
      )}
      {!rows.length && !loading && !error && (
        <p className="text-sm text-neutral-500">
          {t(needle ? "dm.noMatches" : "dm.none")}
        </p>
      )}
      {!!rows.length && (
        <ul aria-label={t("dm.list")} className="space-y-1 text-sm">
          {rows.map((row) => {
            if (row.kind === "live") {
              const { thread } = row;
              const name = names.label(thread);
              return (
                <li key={`live:${thread.guestId}`}>
                  <PersonListRow
                    person={thread}
                    unread={thread.unread}
                    blocked={blockedIds.includes(thread.guestId)}
                    blockedBy={thread.blockedBy}
                    actions={
                      <>
                        <button
                          type="button"
                          data-testid="person-message"
                          onClick={() => onOpen(thread)}
                          aria-label={t("person.message", { name })}
                          className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                        >
                          <MessageSquare
                            aria-hidden="true"
                            className="size-4"
                          />
                        </button>
                        <ThreadActions
                          thread={thread}
                          name={name}
                          blocked={blockedIds.includes(thread.guestId)}
                          onSetMuted={onSetMuted}
                          onSetBlocked={onSetBlocked}
                          onRemove={onRemoveChat}
                        />
                      </>
                    }
                  />
                </li>
              );
            }
            const { profile } = row.chat;
            const person: Partner = {
              guestId: profile.id,
              nickname: profile.nickname,
              role: profile.favoritable ? "member" : "guest",
              avatar: parseAvatar(profile.avatar),
              picture: profile.picture ?? undefined,
              age: profile.age ?? undefined,
            };
            const name = names.label(person);
            const status =
              profile.contact === "incoming"
                ? t("dm.request")
                : profile.pendingIntroduction !== null
                  ? t("dm.waiting")
                  : null;
            return (
              <li key={`member:${profile.id}`}>
                <PersonListRow
                  person={person}
                  actions={
                    <>
                      <button
                        type="button"
                        data-testid="person-message"
                        onClick={() => onOpenMember(profile.id)}
                        aria-label={t("person.message", { name })}
                        className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                      >
                        <MessageSquare aria-hidden="true" className="size-4" />
                      </button>
                      <ActionMenu label={t("person.actions", { name })}>
                        <ActionMenuItem onClick={() => void remove(profile.id)}>
                          <X aria-hidden="true" className="size-4 shrink-0" />
                          {t("dm.removeFromList")}
                        </ActionMenuItem>
                      </ActionMenu>
                    </>
                  }
                />
                {status && (
                  <p className="pl-2 text-xs text-neutral-400">{status}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
