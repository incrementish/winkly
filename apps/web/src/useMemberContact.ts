import { useCallback, useEffect, useRef, useState } from "react";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
  type MemberProfile,
} from "../../../shared/memberProtocol.mjs";
import { useMemberFeatures } from "./components/MemberFeatures";
import type { MemberRequest } from "./memberApi";

export function useMemberContact(guestId: string | null) {
  const features = useMemberFeatures();
  const target = guestId && features?.canOpenProfile(guestId) ? guestId : null;
  const request = features?.request;
  const revision = features?.revision;
  const [state, setState] = useState<{
    target: string;
    request: MemberRequest;
    profile: MemberProfile | null;
    error: string | null;
  } | null>(null);
  const [sendFailure, setSendFailure] = useState<{
    target: string;
    request: MemberRequest;
    error: string;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const version = useRef(0);
  const scope = useRef({ target, request });
  scope.current = { target, request };
  const delivery = useRef<{ target: string; text: string; key: string } | null>(
    null,
  );
  const refresh = useCallback(
    async (signal: AbortSignal) => {
      if (!target || !request) return;
      const started = version.current;
      try {
        const reply = await request({ action: "profile", target }, signal);
        if (reply.kind !== "profile") throw new Error("unavailable");
        if (!signal.aborted && started === version.current)
          setState({ target, request, profile: reply.profile, error: null });
      } catch (failure) {
        if (!signal.aborted && started === version.current)
          setState({
            target,
            request,
            profile: null,
            error: failure instanceof Error ? failure.message : "unavailable",
          });
      }
    },
    [request, target],
  );
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    const load = async () => {
      if (loading || inFlight.current || document.visibilityState === "hidden")
        return;
      loading = true;
      try {
        await refresh(controller.signal);
      } finally {
        loading = false;
      }
    };
    void load();
    const interval = target ? setInterval(() => void load(), 3000) : undefined;
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      clearInterval(interval);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [refresh, revision, target]);

  const current =
    state?.target === target && state?.request === request ? state : null;
  const profile = current?.profile ?? null;
  const maximum =
    profile?.contact === "none"
      ? MEMBER_INTRODUCTION_LIMIT
      : MEMBER_MESSAGE_LIMIT;
  const allowed =
    profile?.contact === "none" || profile?.contact === "accepted";
  const send = async (text: string) => {
    if (!target || !request || inFlight.current) return false;
    if (!profile || !allowed || text.length > maximum || !text.trim()) {
      setSendFailure({
        target,
        request,
        error: allowed
          ? "invalid_member_request"
          : "member_contact_unavailable",
      });
      return false;
    }
    if (delivery.current?.target !== target || delivery.current.text !== text)
      delivery.current = { target, text, key: crypto.randomUUID() };
    inFlight.current = true;
    version.current++;
    setSendFailure(null);
    setSending(true);
    try {
      const reply = await request(
        profile.contact === "none"
          ? { action: "introduction", target, text }
          : { action: "send", target, text, key: delivery.current.key },
      );
      if (reply.kind !== "ok") throw new Error("unavailable");
      delivery.current = null;
      if (scope.current.target !== target || scope.current.request !== request)
        return false;
      setState((previous) =>
        previous?.target === target && previous.request === request
          ? {
              target,
              request,
              profile:
                profile.contact === "none"
                  ? {
                      ...profile,
                      contact: "unavailable",
                      pendingIntroduction: text,
                    }
                  : profile,
              error: null,
            }
          : previous,
      );
      return true;
    } catch (failure) {
      setSendFailure({
        target,
        request,
        error: failure instanceof Error ? failure.message : "unavailable",
      });
      return false;
    } finally {
      inFlight.current = false;
      version.current++;
      setSending(false);
    }
  };
  return {
    active: target !== null,
    profile,
    error:
      (sendFailure?.target === target && sendFailure.request === request
        ? sendFailure.error
        : null) ??
      current?.error ??
      null,
    dismissError: () => {
      setSendFailure(null);
      setState((previous) => previous && { ...previous, error: null });
    },
    loading: target !== null && current === null,
    sending,
    maximum,
    allowed,
    send,
  };
}
