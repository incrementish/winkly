import { Menu, MenuButton } from "@headlessui/react";
import { autoUpdate, offset, shift, useFloating } from "@floating-ui/react";
import { Check, ChevronDown, Megaphone, SendHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";

import { composerButton } from "./composerControls";
import { MenuPanel } from "../../prototype/src/components/ui/MenuPanel/MenuPanel";
import { MenuAction } from "../../prototype/src/components/ui/MenuAction/MenuAction";

// Beside the send button of a moderator: whether what is written goes out as a message or as an announcement.
export function SendModeMenu({
  anchor,
  announce,
  disabled,
  onChange,
}: {
  anchor: HTMLFormElement | null;
  announce: boolean;
  disabled: boolean;
  onChange: (announce: boolean) => void;
}) {
  const { t } = useTranslation();
  const { refs, floatingStyles } = useFloating({
    elements: { reference: anchor },
    placement: "top-end",
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), shift({ padding: 16 })],
  });

  return (
    <Menu>
      <MenuButton
        disabled={disabled}
        aria-label={t("announcement.mode")}
        className={`${composerButton} w-6 shrink-0 justify-center`}
      >
        <ChevronDown aria-hidden="true" className="h-4 w-4" />
      </MenuButton>
      <MenuPanel
        modal={false}
        portal
        anchor={null}
        ref={refs.setFloating}
        style={{
          ...floatingStyles,
          maxHeight:
            "max(0px, min(var(--anchor-max-height, 100dvh), calc(var(--composer-top, 100dvh) - var(--header-height, 0px) - 1rem)))",
        }}
      >
        <MenuAction
          current={!announce}
          onClick={() => onChange(false)}
          icon={<SendHorizontal aria-hidden="true" size={18} />}
        >
          {t("announcement.asMessage")}
          {!announce && (
            <Check aria-hidden="true" className="ml-auto" size={18} />
          )}
        </MenuAction>
        <MenuAction
          current={announce}
          onClick={() => onChange(true)}
          icon={<Megaphone aria-hidden="true" size={18} />}
        >
          {t("announcement.asAnnouncement")}
          {announce && (
            <Check aria-hidden="true" className="ml-auto" size={18} />
          )}
        </MenuAction>
      </MenuPanel>
    </Menu>
  );
}
