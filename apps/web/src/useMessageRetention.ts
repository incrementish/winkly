import { useEffect, useRef, useState } from "react";
import {
  messageRetentionSchema,
  type MessageRetention,
} from "../../../shared/messageRetention.mjs";
import { fetchMessageRetention, updateMessageRetention } from "./api";

const KEY = "chatter.messageRetention";

export function useMessageRetention(token?: string) {
  const [value, setValue] = useState<MessageRetention>("never");
  const [status, setStatus] = useState<
    "loading" | "saving" | "saved" | "load-error" | "save-error"
  >("loading");
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const owner = useRef(token);
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    owner.current = token;
    const version = ++revision.current;
    setStatus("loading");
    let cancelled = false;
    void writes.current
      .then(async () => {
        if (token) return fetchMessageRetention(token);
        const stored = sessionStorage.getItem(KEY);
        return stored === null ? "never" : messageRetentionSchema.parse(stored);
      })
      .then((saved) => {
        if (cancelled || revision.current !== version) return;
        setValue(saved);
        setStatus("saved");
      })
      .catch(() => {
        if (!cancelled && revision.current === version) setStatus("load-error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, attempt]);

  function change(next: MessageRetention) {
    setValue(next);
    const version = ++revision.current;
    setStatus("saving");
    writes.current = writes.current.then(async () => {
      try {
        if (token) await updateMessageRetention(token, next);
        else sessionStorage.setItem(KEY, next);
        if (owner.current === token && revision.current === version)
          setStatus("saved");
      } catch {
        if (owner.current === token && revision.current === version)
          setStatus("save-error");
      }
    });
  }

  return {
    value,
    status,
    change,
    retry: () =>
      status === "load-error"
        ? setAttempt((current) => current + 1)
        : change(value),
  };
}
