import { useEffect, useRef, useState } from "react";
import { fetchSidebarPreference, updateSidebarPreference } from "./api";
import { loadSidebarOpen, saveSidebarOpen } from "./preferences";

export function useSidebarPreference(token?: string, initiallyClosed = false) {
  const [open, setOpen] = useState(() => !initiallyClosed && loadSidebarOpen());
  const [mobile, setMobile] = useState(
    () =>
      typeof matchMedia === "function" &&
      matchMedia("(max-width: 47.999rem)").matches,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [status, setStatus] = useState<
    "saved" | "loading" | "saving" | "error"
  >("saved");
  const revision = useRef(0);
  const urlOverride = useRef(initiallyClosed);
  const owner = useRef(token);
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const media = matchMedia("(max-width: 47.999rem)");
    const resize = (event: MediaQueryListEvent) => {
      setMobile(event.matches);
      setMobileOpen(false);
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);

  useEffect(() => {
    owner.current = token;
    const version = ++revision.current;
    setOpen(!urlOverride.current && loadSidebarOpen());
    setStatus(token ? "loading" : "saved");
    let cancelled = false;
    if (token) {
      void writes.current
        .then(() => fetchSidebarPreference(token))
        .then((saved) => {
          if (cancelled || revision.current !== version) return;
          if (!urlOverride.current) setOpen(saved);
          setStatus("saved");
        })
        .catch(() => {
          if (!cancelled && revision.current === version) setStatus("error");
        });
    }
    return () => {
      cancelled = true;
    };
  }, [token]);

  function change(next: boolean) {
    urlOverride.current = false;
    setOpen(next);
    const version = ++revision.current;
    if (!token) {
      saveSidebarOpen(next);
      setStatus("saved");
      return;
    }
    setStatus("saving");
    writes.current = writes.current.then(async () => {
      try {
        await updateSidebarPreference(token, next);
        if (owner.current === token && revision.current === version)
          setStatus("saved");
      } catch {
        if (owner.current === token && revision.current === version)
          setStatus("error");
      }
    });
  }

  return {
    open: mobile ? mobileOpen : open,
    desktopOpen: open,
    change: mobile ? setMobileOpen : change,
    closeMobile: () => setMobileOpen(false),
    mobile,
    status,
  };
}
