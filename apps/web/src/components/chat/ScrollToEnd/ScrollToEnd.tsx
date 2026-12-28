import { ArrowDown } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { focusMessageBox } from "../../../focusMessageBox";
import { ChatScrollContext } from "../../ChatScrollContext";

// Scroll positions are fractions on some screens, so the end can be a pixel or so away without being left.
const AT_END_PX = 2;

// Return to the newest message when the conversation is scrolled up.
export function ScrollToEnd() {
  const { t } = useTranslation();
  const viewport = useContext(ChatScrollContext);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const page = viewport ?? document.documentElement;
    const update = () =>
      setAway(
        page.scrollHeight - page.scrollTop - page.clientHeight >= AT_END_PX,
      );
    update();
    const scrollTarget = viewport ?? window;
    scrollTarget.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    // New messages make the page longer without scrolling it.
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(
      viewport?.querySelector(".scroll-content") ?? document.body,
    );

    return () => {
      scrollTarget.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [viewport]);

  if (!away) return null;

  return (
    <button
      type="button"
      onClick={() => {
        const page = viewport ?? document.documentElement;
        const calm =
          typeof matchMedia === "function" &&
          matchMedia("(prefers-reduced-motion: reduce)").matches;

        (viewport ?? window).scrollTo({
          top: page.scrollHeight,
          behavior: calm ? "auto" : "smooth",
        });
        focusMessageBox();
      }}
      aria-label={t("room.scrollToEnd")}
      title={t("room.scrollToEnd")}
      className="absolute bottom-full left-[calc(var(--composer-content-gutter,0px)-1px)] mb-3 grid size-[38px] place-items-center rounded-full border border-neutral-600 bg-neutral-800 text-neutral-100 shadow-lg hover:bg-neutral-700"
    >
      <ArrowDown aria-hidden="true" className="h-5 w-5" />
    </button>
  );
}
