import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Ellipsis, Flag } from "lucide-react";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { MENU_ITEM, MENU_SURFACE } from "./dropdown";
import { ReturnFocus, useSharedRef } from "./ReturnFocus";

export function PersonMenu({
  buttonRef,
  onChosen,
  onReport,
}: {
  buttonRef?: Ref<HTMLButtonElement>;
  onChosen: () => void;
  onReport: () => void;
}) {
  const { t } = useTranslation();
  const [button, setButton] = useSharedRef(buttonRef);
  return (
    <Menu>
      <MenuButton
        ref={setButton}
        tabIndex={-1}
        title={t("person.messageActions")}
        aria-label={t("person.messageActions")}
        className="grid size-7 place-items-center rounded-full text-neutral-300 outline-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400 data-open:bg-neutral-700"
      >
        <Ellipsis aria-hidden="true" className="size-4" />
      </MenuButton>
      <MenuItems
        modal={false}
        anchor={{ to: "bottom end", gap: 4 }}
        className={`z-50 min-w-52 ${MENU_SURFACE}`}
      >
        <ReturnFocus to={button} />
        <MenuItem>
          <button
            type="button"
            className={`${MENU_ITEM} gap-2 px-3 py-2`}
            onClick={() => {
              onReport();
              onChosen();
            }}
          >
            <Flag aria-hidden="true" className="size-4" />
            {t("person.report")}
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
