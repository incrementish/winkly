import { useCallback, useEffect, useRef, useState } from "react";

import { loadSession, rememberConnection } from "../../../legacy/session";
import type { ConnectOptions, Session } from "../../../legacy/chat/types";
import { useRoomActivity } from "../../../legacy/chat/useRoomActivity";
import { MultiRoomClient, type MultiRoomState } from "./multiRoomClient";

type ConnectionResult =
  | { ok: true; session: Session; client: MultiRoomClient }
  | { ok: false; error: string };

export function useLiveChat(persistSession: boolean) {
  const clientRef = useRef<MultiRoomClient | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const cancelConnectRef = useRef<(() => void) | null>(null);
  const [state, setState] = useState<MultiRoomState | null>(null);

  useRoomActivity(() => clientRef.current?.recordActivity() ?? false);

  const disconnect = useCallback(() => {
    cancelConnectRef.current?.();
    cancelConnectRef.current = null;
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    clientRef.current?.disconnect();
    clientRef.current = null;
    setState(null);
  }, []);

  useEffect(
    () => () => {
      cancelConnectRef.current?.();
      unsubscribeRef.current?.();
      clientRef.current?.disconnect();
    },
    [],
  );

  const connect = useCallback(
    async (
      nickname: string,
      options: ConnectOptions = {},
    ): Promise<ConnectionResult> => {
      disconnect();
      const client = new MultiRoomClient(nickname, options);
      clientRef.current = client;
      let savedSecret: string | undefined;
      unsubscribeRef.current = client.subscribe((next) => {
        setState(next);
        if (
          next.session?.resumeSecret &&
          next.session.resumeSecret !== savedSecret
        ) {
          savedSecret = next.session.resumeSecret;
          const saved = loadSession();
          if (
            persistSession &&
            saved &&
            (options.token
              ? saved.token === options.token
              : !saved.token && saved.nickname === nickname)
          )
            rememberConnection({
              guestIds: [
                ...new Set([...(saved.guestIds ?? []), next.session.guestId]),
              ],
              resume: {
                guestId: next.session.guestId,
                secret: next.session.resumeSecret,
              },
            });
        }
      });

      const result = await new Promise<ConnectionResult>((resolve) => {
        let unsubscribe = () => {};
        let settled = false;
        const timer = window.setTimeout(
          () => finish({ ok: false, error: "connection" }),
          15_000,
        );
        function finish(value: ConnectionResult) {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          unsubscribe();
          cancelConnectRef.current = null;
          resolve(value);
        }
        cancelConnectRef.current = () =>
          finish({ ok: false, error: "connection_lost" });
        unsubscribe = client.subscribe((next) => {
          if (next.status === "connected" && next.session)
            finish({ ok: true, session: next.session, client });
          else if (next.error) finish({ ok: false, error: next.error });
        });
        client.connect();
      });
      if (!result.ok && clientRef.current === client) disconnect();
      return result;
    },
    [disconnect, persistSession],
  );

  return { state, client: clientRef.current, connect, disconnect };
}
