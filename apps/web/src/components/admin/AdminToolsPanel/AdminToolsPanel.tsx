import { Portal } from "@headlessui/react";
import { FlaskConical, GripHorizontal, X } from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { roomVars } from "../../../roomThemes";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";
import { HeaderControl } from "../../../../components/layout/HeaderControl/HeaderControl";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import "./AdminToolsPanel.css";

type Position = { x: number; y: number };

// This version exports the portal group only through its deprecated alias.
// eslint-disable-next-line @typescript-eslint/no-deprecated
const AdminPortalGroup = Portal.Group;

function constrain(panel: HTMLDivElement, next: Position): Position {
  const root = document.documentElement;
  const bounds = panel.getBoundingClientRect();
  const header =
    Number.parseFloat(
      getComputedStyle(root).getPropertyValue("--header-height"),
    ) || 56;
  const composerTop = Number.parseFloat(
    getComputedStyle(root).getPropertyValue("--composer-surface-top"),
  );
  const bottom = Number.isFinite(composerTop)
    ? Math.min(root.clientHeight, composerTop)
    : root.clientHeight;
  return {
    x: Math.max(8, Math.min(next.x, root.clientWidth - bounds.width - 8)),
    y: Math.max(header + 8, Math.min(next.y, bottom - bounds.height - 8)),
  };
}

export function AdminToolsPanel({
  open,
  onToggle,
  roomSlug,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  roomSlug?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const keyboardOpen = useRef(false);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const portalTarget = useRef<HTMLElement | null>(null);
  const drag = useRef<{
    pointer: number;
    start: Position;
    origin: Position;
  } | null>(null);
  const [position, setPosition] = useState<Position | null>(null);

  useLayoutEffect(() => {
    // A separate body root keeps Headless UI popovers and dialogs from treating the tools as outside clicks.
    const root = document.createElement("div");
    root.dataset.adminToolsPortal = "";
    document.body.append(root);
    portalTarget.current = root;
    setPortal(root);
    return () => root.remove();
  }, []);

  useLayoutEffect(() => {
    const isTrigger = (event: Event) =>
      event.target instanceof Node && trigger.current?.contains(event.target);
    // The trigger remains in the header, so protect it from the same outside-click and focus dismissal.
    const pointerUp = (event: PointerEvent | TouchEvent) => {
      if (isTrigger(event)) event.stopPropagation();
    };
    const focus = (event: FocusEvent) => {
      if (isTrigger(event)) event.stopPropagation();
    };
    window.addEventListener("pointerup", pointerUp, true);
    window.addEventListener("touchend", pointerUp, true);
    window.addEventListener("focus", focus, true);
    return () => {
      window.removeEventListener("pointerup", pointerUp, true);
      window.removeEventListener("touchend", pointerUp, true);
      window.removeEventListener("focus", focus, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (!open || !panel) return;
    const fit = () => {
      const bounds = panel.getBoundingClientRect();
      const next = constrain(panel, { x: bounds.left, y: bounds.top });
      setPosition((previous) =>
        previous?.x === next.x && previous.y === next.y ? previous : next,
      );
    };
    fit();
    if (keyboardOpen.current) {
      handle.current?.focus({ preventScroll: true });
      keyboardOpen.current = false;
    }
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    observer.observe(document.documentElement);
    let composerTop = document.documentElement.style.getPropertyValue(
      "--composer-surface-top",
    );
    const composerObserver = new MutationObserver(() => {
      const next = document.documentElement.style.getPropertyValue(
        "--composer-surface-top",
      );
      if (next === composerTop) return;
      composerTop = next;
      fit();
    });
    composerObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style"],
    });
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      composerObserver.disconnect();
      window.removeEventListener("resize", fit);
      drag.current = null;
    };
  }, [open, panel]);

  return (
    <>
      <HeaderControl>
        <button
          ref={trigger}
          type="button"
          aria-label={t("admin.open")}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          data-open={open ? "" : undefined}
          onClick={(event) => {
            event.stopPropagation();
            keyboardOpen.current = !open && event.detail === 0;
            onToggle();
          }}
          onKeyDown={(event) => event.stopPropagation()}
          className={`shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${open ? "bg-surface-selected!" : "bg-surface-hover!"} hover:bg-surface-active!`}
        >
          <FlaskConical aria-hidden="true" className="size-5" />
        </button>
      </HeaderControl>
      {open &&
        portal &&
        createPortal(
          <div
            ref={setPanel}
            id={id}
            role="region"
            aria-label={t("admin.open")}
            className="fixed z-[2147483647] flex w-md max-w-[calc(100%-1rem-var(--fixed-scrollbar-inset,0px))] flex-col overflow-hidden rounded-xl border border-solid border-border-default bg-surface-raised text-text-primary shadow-menu [color-scheme:dark]"
            style={{
              ...roomVars(roomSlug),
              viewTransitionName: "admin-tools",
              top: position?.y ?? "calc(var(--header-height,3.5rem) + 0.5rem)",
              left: position?.x,
              right: position ? undefined : "0.5rem",
              maxHeight:
                "max(0px, calc(min(var(--composer-surface-top,100dvh),100dvh) - var(--header-height,3.5rem) - 1rem))",
            }}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative z-10 flex shrink-0 items-center border-b border-solid border-border-default">
              <button
                ref={handle}
                type="button"
                aria-label={t("admin.move")}
                aria-describedby={`${id}-instructions`}
                className="flex min-h-11 min-w-0 flex-1 touch-none cursor-grab items-center gap-2 px-3 py-2 text-left text-body font-semibold select-none active:cursor-grabbing"
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0) return;
                  const bounds = panel?.getBoundingClientRect();
                  if (!bounds) return;
                  drag.current = {
                    pointer: event.pointerId,
                    start: { x: event.clientX, y: event.clientY },
                    origin: { x: bounds.left, y: bounds.top },
                  };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  const current = drag.current;
                  if (!current || !panel || event.pointerId !== current.pointer)
                    return;
                  setPosition(
                    constrain(panel, {
                      x: current.origin.x + event.clientX - current.start.x,
                      y: current.origin.y + event.clientY - current.start.y,
                    }),
                  );
                }}
                onPointerUp={(event) => {
                  if (drag.current?.pointer !== event.pointerId) return;
                  drag.current = null;
                  event.currentTarget.releasePointerCapture(event.pointerId);
                }}
                onLostPointerCapture={() => {
                  drag.current = null;
                }}
                onKeyDown={(event) => {
                  const steps: Record<string, Position> = {
                    ArrowLeft: { x: -1, y: 0 },
                    ArrowRight: { x: 1, y: 0 },
                    ArrowUp: { x: 0, y: -1 },
                    ArrowDown: { x: 0, y: 1 },
                  };
                  const step = steps[event.key];
                  const bounds = panel?.getBoundingClientRect();
                  if (!step || !bounds || !panel) return;
                  event.preventDefault();
                  const distance = event.shiftKey ? 40 : 10;
                  setPosition(
                    constrain(panel, {
                      x: bounds.left + step.x * distance,
                      y: bounds.top + step.y * distance,
                    }),
                  );
                }}
              >
                <GripHorizontal
                  aria-hidden="true"
                  className="size-5 shrink-0 text-neutral-400"
                />
                {t("admin.open")}
              </button>
              <IconButton>
                <button
                  type="button"
                  aria-label={t("room.closePanel")}
                  className="m-2 shrink-0"
                  onClick={() => {
                    const dialogs = document.querySelectorAll<HTMLElement>(
                      '[role="dialog"][aria-modal="true"]:not([inert])',
                    );
                    const dialog = dialogs.item(dialogs.length - 1);
                    const focus =
                      dialog && !dialog.contains(trigger.current)
                        ? dialog
                        : trigger.current;
                    focus?.focus({ preventScroll: true });
                    onToggle();
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </IconButton>
            </div>
            <p id={`${id}-instructions`} className="sr-only">
              {t("admin.moveHint")}
            </p>
            <AdminPortalGroup target={portalTarget}>
              <ScrollArea className="relative z-10 min-h-0 overscroll-contain [&_.scroll-content]:space-y-2 [&_.scroll-content]:p-2">
                {children}
              </ScrollArea>
            </AdminPortalGroup>
          </div>,
          portal,
        )}
    </>
  );
}
