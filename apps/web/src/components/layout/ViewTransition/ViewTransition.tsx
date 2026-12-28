import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  useIsPresent,
} from "motion/react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  VIEW_TRANSITION,
  VIEW_TRANSITION_INCOMING_DELAY,
} from "./viewTransitionTiming";

// A view on its way out is for the eyes only: nothing in it can be focused, clicked or read out, so that it is not
// taken for what has replaced it.
function View({ children }: { children: ReactNode }) {
  const present = useIsPresent();

  return (
    <div
      inert={!present}
      aria-hidden={present ? undefined : true}
      className="contents"
    >
      {children}
    </div>
  );
}

const variants = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: { opacity: 0 },
};

// One view of the page. The view that arrives can move the page under the one that leaves (a room opens scrolled to its
// end, the lobby is shorter than the room that was left), which would throw the leaving view up or down the screen. So
// as it leaves it is fixed where it was last seen on the screen and fades from there.
function Slide({
  animateOnMount,
  children,
}: {
  animateOnMount: boolean;
  children: ReactNode;
}) {
  const present = useIsPresent();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef<DOMRect | null>(null);
  const [leaving, setLeaving] = useState<DOMRect | null>(null);
  const [entering, setEntering] = useState(animateOnMount);

  // Where it is on the screen, for as long as it is the view; it is read again when the page scrolls or is resized.
  useLayoutEffect(() => {
    if (present && ref.current)
      seen.current = ref.current.getBoundingClientRect();
  });
  useEffect(() => {
    if (!present) return;

    const note = () => {
      if (ref.current) seen.current = ref.current.getBoundingClientRect();
    };

    window.addEventListener("scroll", note, { passive: true });
    window.addEventListener("resize", note);
    return () => {
      window.removeEventListener("scroll", note);
      window.removeEventListener("resize", note);
    };
  }, [present]);
  useLayoutEffect(() => {
    if (!present) setLeaving(seen.current);
  }, [present]);

  return (
    <m.div
      ref={ref}
      variants={variants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{
        ...VIEW_TRANSITION,
        delay: present && entering ? VIEW_TRANSITION_INCOMING_DELAY : 0,
      }}
      onAnimationComplete={() => setEntering(false)}
      data-page-transitioning={entering || !present ? "" : undefined}
      className="flex min-h-0 flex-1 flex-col"
      style={
        leaving
          ? {
              position: "fixed",
              top: leaving.top,
              left: leaving.left,
              width: leaving.width,
              height: leaving.height,
            }
          : undefined
      }
    >
      <View>{children}</View>
    </m.div>
  );
}

// Crossfade successive views, without animating the first view or a view revealed after loading.
export function ViewTransition({
  viewKey,
  hold = false,
  resetScroll = true,
  mode = "sync",
  children,
}: {
  // What the view is; a new one is a new view.
  viewKey: string;
  depth: number;
  hold?: boolean;
  resetScroll?: boolean;
  mode?: "sync" | "wait";
  children: ReactNode;
}) {
  const shown = useRef(viewKey);
  const hasShownView = useRef(false);
  useLayoutEffect(() => {
    hasShownView.current = !hold;
  }, [hold]);
  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);
  useLayoutEffect(() => {
    if (shown.current === viewKey) return;

    shown.current = viewKey;
    if (resetScroll) window.scrollTo({ top: 0, behavior: "instant" });
  }, [viewKey, resetScroll]);

  if (hold) return <div className="flex flex-1 flex-col" />;

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode={mode} initial={false}>
          <Slide key={viewKey} animateOnMount={hasShownView.current}>
            {children}
          </Slide>
        </AnimatePresence>
      </MotionConfig>
    </LazyMotion>
  );
}
