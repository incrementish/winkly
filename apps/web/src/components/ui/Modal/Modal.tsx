import {
  Dialog,
  DialogBackdrop,
  DialogTitle,
  TransitionChild,
} from "@headlessui/react";
import { X } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";

import {
  closeOnEscape,
  DIALOG_CONTROL_CLASS,
  DialogSurface,
} from "../../../../components/layout/DialogFrame/DialogFrame";
import { DialogScrollArea } from "../../../../components/layout/DialogScrollArea/DialogScrollArea";

const ModalViewTransition = createContext<(update: () => void) => void>(
  (update) => update(),
);

export function useModalViewTransition() {
  return useContext(ModalViewTransition);
}

export function useModalSubmission(pending: boolean, error: string | null) {
  const [submitted, setSubmitted] = useState(false);
  const [previousError, setPreviousError] = useState(error);

  if (previousError !== error) {
    setPreviousError(error);
    if (error) setSubmitted(false);
  }

  return {
    pending: pending || submitted,
    start: () => setSubmitted(true),
    reset: () => setSubmitted(false),
  };
}

export function Backdrop() {
  return (
    <DialogBackdrop
      transition
      className="fixed inset-0 bg-dialog-backdrop transition-opacity duration-300 data-closed:opacity-0"
    />
  );
}

// The title of a panel with the button that closes it.
export function PanelHeader({
  title,
  onClose,
  compact = false,
  actions,
  titleHidden = false,
}: {
  title: string;
  onClose: () => void;
  compact?: boolean;
  actions?: ReactNode;
  titleHidden?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex items-center justify-between gap-2">
      <DialogTitle
        className={
          titleHidden
            ? "sr-only"
            : compact
              ? "dialog-title min-w-0 wrap-anywhere text-base font-semibold"
              : "dialog-title min-w-0 wrap-anywhere text-dialog-title font-semibold"
        }
      >
        {title}
      </DialogTitle>
      <div
        className={
          titleHidden
            ? "absolute top-4 right-4 flex items-center gap-1"
            : "flex shrink-0 items-center gap-1"
        }
      >
        {actions}
        <button
          type="button"
          className={DIALOG_CONTROL_CLASS}
          onClick={onClose}
          aria-label={t("room.closePanel")}
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

// A box in the middle of the window, on top of the page. Without a close button it is left with Escape, a click outside
// or whatever the content offers.
export function Modal({
  open = true,
  onClose,
  title,
  closable = false,
  autoFocus = true,
  actions,
  children,
  size = "default",
  titleHidden = false,
}: {
  open?: boolean;
  onClose: () => void;
  title: string;
  closable?: boolean;
  autoFocus?: boolean;
  actions?: ReactNode;
  children:
    | ReactNode
    | ((
        changeView: (update: () => void) => void,
        close: () => void,
      ) => ReactNode);
  size?: "default" | "wide" | "person-profile";
  titleHidden?: boolean;
}) {
  // Headless UI only fades in what goes from closed to open, so one that is mounted open is opened a moment later.
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(open);
  if (open !== previousOpen) {
    setPreviousOpen(open);
    if (open) setClosing(false);
  }
  const content = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);

  useEffect(() => setEntered(true), []);
  useEffect(() => () => animation.current?.cancel(), []);
  useEffect(() => {
    if (!open || closing) {
      animation.current?.cancel();
      animation.current = null;
    }
  }, [open, closing]);

  function changeView(update: () => void) {
    const body = content.current;
    if (
      !body?.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      update();
      return;
    }
    const opacity = getComputedStyle(body).opacity;
    animation.current?.cancel();
    const fadeOut = body.animate([{ opacity }, { opacity: 0 }], {
      duration: 120,
      easing: "ease-in",
      fill: "forwards",
    });
    let currentAnimation = fadeOut;
    animation.current = fadeOut;
    void fadeOut.finished
      .then(async () => {
        if (!body.isConnected) return;
        flushSync(update);
        fadeOut.cancel();
        const fadeIn = body.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 200,
          easing: "ease-out",
        });
        currentAnimation = fadeIn;
        animation.current = fadeIn;
        await fadeIn.finished;
      })
      .catch(() => {})
      .finally(() => {
        if (animation.current === currentAnimation) animation.current = null;
      });
  }

  return (
    <Dialog
      transition
      autoFocus={autoFocus}
      open={open && entered && !closing}
      onClose={() => setClosing(true)}
      onKeyDown={(event) => closeOnEscape(event, () => setClosing(true))}
      inert={!open || closing}
      style={{ pointerEvents: !open || closing ? "none" : undefined }}
      className="fixed inset-0 z-40"
    >
      <TransitionChild
        as="div"
        afterLeave={() => {
          if (closing) {
            setClosing(false);
            onClose();
          }
        }}
      >
        <Backdrop />
        <DialogScrollArea>
          <DialogSurface
            transition
            className={`${size === "person-profile" ? "w-dialog-person-profile" : `w-full ${size === "wide" ? "max-w-xl" : "max-w-sm"} space-y-4`} transition duration-300 data-closed:scale-95 data-closed:opacity-0 motion-reduce:data-closed:scale-100`}
          >
            {closable ? (
              <PanelHeader
                title={title}
                onClose={() => setClosing(true)}
                actions={actions}
                titleHidden={titleHidden}
              />
            ) : (
              <DialogTitle
                as="h2"
                className="dialog-title text-dialog-title font-semibold"
              >
                {title}
              </DialogTitle>
            )}
            <ModalViewTransition.Provider value={changeView}>
              <div ref={content} className="space-y-4">
                {typeof children === "function"
                  ? children(changeView, () => setClosing(true))
                  : children}
              </div>
            </ModalViewTransition.Provider>
          </DialogSurface>
        </DialogScrollArea>
      </TransitionChild>
    </Dialog>
  );
}
