import { useEffect, useRef } from "react";

export function useRoomActivity(send: () => boolean): void {
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    let lastSent = 0;
    const activity = (event: Event) => {
      if (!event.isTrusted || document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastSent < 5_000) return;
      if (sendRef.current()) lastSent = now;
    };

    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    window.addEventListener("wheel", activity, { passive: true });
    window.addEventListener("touchmove", activity, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      window.removeEventListener("wheel", activity);
      window.removeEventListener("touchmove", activity);
    };
  }, []);
}
