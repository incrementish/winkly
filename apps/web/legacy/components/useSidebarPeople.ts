import { useEffect, useState } from "react";

import type {
  MemberProfile,
  MemberReply,
} from "../../../../shared/memberProtocol.mjs";
import type { MemberRequest } from "../memberApi";
import type { Member } from "../chat/useChat";

export function hasStaffReportTarget(
  people: Pick<Member, "guestId" | "role">[],
  selfGuestId: string,
  isSimulated?: (guestId: string) => boolean,
) {
  return people.some(
    (person) =>
      person.guestId !== selfGuestId &&
      person.role !== "moderator" &&
      /^(m-[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(
        person.guestId,
      ) &&
      !isSimulated?.(person.guestId),
  );
}

type Chat = Extract<MemberReply, { kind: "private-chats" }>["chats"][number];
type BlockedPerson = Extract<
  MemberReply,
  { kind: "blocked" }
>["people"][number];
type PersonReport = Extract<
  MemberReply,
  { kind: "person-reports" }
>["reports"][number];
type Lists = {
  "private-chats": Chat[];
  favorites: MemberProfile[];
  blocked: BlockedPerson[];
  "person-reports": PersonReport[];
};
type Kind = keyof Lists;

export function usePagedList<K extends Kind>(
  request: MemberRequest | undefined,
  kind: K,
  revision: string,
) {
  const [state, setState] = useState<{
    request: MemberRequest | undefined;
    values: Lists[K];
    error: string | null;
    loading: boolean;
    clockOffset: number;
  }>({
    request,
    values: [] as Lists[K],
    error: null,
    loading: !!request,
    clockOffset: 0,
  });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!request) {
      setState({
        request,
        values: [] as Lists[K],
        error: null,
        loading: false,
        clockOffset: 0,
      });
      return;
    }
    const controller = new AbortController();
    let busy = false;
    setState((previous) =>
      previous.request === request
        ? previous
        : {
            request,
            values: [] as Lists[K],
            error: null,
            loading: true,
            clockOffset: 0,
          },
    );
    const refresh = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const values: (Chat | MemberProfile | BlockedPerson | PersonReport)[] =
          [];
        let page = 1;
        let more = true;
        let clockOffset = 0;
        while (more) {
          const result = await request(
            kind === "private-chats"
              ? {
                  action: kind,
                  page,
                  cappedUnread: true,
                  pauseSaturatedPreviews: true,
                }
              : { action: kind, page },
            controller.signal,
          );
          clockOffset = result.now - Date.now();
          if (result.kind === "private-chats" && kind === "private-chats")
            values.push(...result.chats);
          else if (result.kind === "favorites" && kind === "favorites")
            values.push(...result.people);
          else if (result.kind === "blocked" && kind === "blocked")
            values.push(...result.people);
          else if (
            result.kind === "person-reports" &&
            kind === "person-reports"
          )
            values.push(...result.reports);
          else throw new Error("unavailable");
          more = result.nextPage;
          page += 1;
        }
        if (!controller.signal.aborted)
          setState({
            request,
            values: values as Lists[K],
            error: null,
            loading: false,
            clockOffset,
          });
      } catch (failure) {
        if (!controller.signal.aborted)
          setState((previous) => ({
            request,
            values:
              previous.request === request ? previous.values : ([] as Lists[K]),
            error: failure instanceof Error ? failure.message : "unavailable",
            loading: false,
            clockOffset:
              previous.request === request ? previous.clockOffset : 0,
          }));
      } finally {
        busy = false;
      }
    };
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
  }, [request, kind, revision, retry]);

  return {
    values: state.request === request ? state.values : ([] as Lists[K]),
    error: state.request === request ? state.error : null,
    loading: state.request === request ? state.loading : !!request,
    clockOffset: state.request === request ? state.clockOffset : 0,
    retry: () => setRetry((value) => value + 1),
  };
}

export function useSidebarPeople(
  request: MemberRequest | undefined,
  favoritesOnly: boolean,
  revision: number,
  chatsRevision: number,
  favoritesRevision: number,
  staffReportRequest?: MemberRequest,
  staffReportRevision = 0,
) {
  const chats = usePagedList(
    favoritesOnly ? undefined : request,
    "private-chats",
    `${revision}:${chatsRevision}`,
  );
  const favorites = usePagedList(
    request,
    "favorites",
    `${revision}:${favoritesRevision}`,
  );
  const blocked = usePagedList(
    favoritesOnly ? undefined : request,
    "blocked",
    `${revision}:${chatsRevision}`,
  );
  const reports = usePagedList(
    request,
    "person-reports",
    `${revision}:${chatsRevision}:${staffReportRevision}`,
  );
  const staffReports = usePagedList(
    staffReportRequest,
    "person-reports",
    `${staffReportRevision}`,
  );
  return { chats, favorites, blocked, reports, staffReports };
}
