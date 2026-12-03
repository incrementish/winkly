import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Ban, Bell, BellOff, Ellipsis, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { DirectThread } from "../chat/direct";
import { MENU_ITEM, MENU_SURFACE } from "./dropdown";
import { ReturnFocus, useSharedRef } from "./ReturnFocus";

const item = `${MENU_ITEM} gap-2 px-3 py-2 wrap-anywhere`;

export function ThreadActions({
  thread,
  name,
  menuWidth,
  blocked,
  onSetMuted,
  onSetBlocked,
}: {
  thread: Pick<DirectThread, "guestId" | "nickname" | "role" | "muted">;
  name: string;
  menuWidth?: number;
  blocked: boolean;
  onSetMuted: (guestId: string, muted: boolean) => void;
  onSetBlocked: (guestId: string, blocked: boolean) => void;
}) {
  const { t } = useTranslation();
  const [button, setButton] = useSharedRef<HTMLButtonElement>();
  const label = t("person.actions", { name });
  const BlockIcon = blocked ? UserCheck : Ban;

  return (
    <Menu>
      <MenuButton
        ref={setButton}
        aria-label={label}
        title={label}
        className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 outline-none hover:bg-neutral-800 hover:text-neutral-100 data-focus:outline-2 data-focus:outline-indigo-400 data-open:bg-neutral-800"
      >
        <Ellipsis aria-hidden="true" className="h-4 w-4" />
      </MenuButton>
      <MenuItems
        modal={false}
        anchor={{ to: "bottom end", gap: 3, padding: 8 }}
        style={{ width: menuWidth }}
        className={`z-50 w-48 max-w-[calc(100vw-1rem)] ${MENU_SURFACE}`}
      >
        <ReturnFocus to={button} />
        <MenuItem>
          <button
            type="button"
            aria-label={t(thread.muted ? "dm.unmuteFrom" : "dm.muteFrom", {
              name,
            })}
            onClick={() => onSetMuted(thread.guestId, !thread.muted)}
            className={item}
          >
            {thread.muted ? (
              <Bell aria-hidden="true" className="h-4 w-4 shrink-0" />
            ) : (
              <BellOff aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            {t(thread.muted ? "dm.unmuteAction" : "dm.muteAction")}
          </button>
        </MenuItem>
        {thread.role !== "moderator" && (
          <MenuItem>
            <button
              type="button"
              aria-label={t(blocked ? "dm.unblock" : "dm.block", {
                name,
              })}
              onClick={() => onSetBlocked(thread.guestId, !blocked)}
              className={item}
            >
              <BlockIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {t(blocked ? "dm.unblockAction" : "dm.blockAction")}
            </button>
          </MenuItem>
        )}
      </MenuItems>
    </Menu>
  );
}
