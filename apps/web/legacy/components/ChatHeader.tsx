import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export function ChatBackButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("dm.back")}
      className="grid size-9 shrink-0 place-items-center rounded-md bg-neutral-800 hover:bg-neutral-700"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
    </button>
  );
}

export const CHAT_PERSON_NAME_CLASS =
  "text-3xl font-semibold leading-tight sm:text-4xl";

export const CHAT_PERSON_BUTTON_CLASS = `control-command ms-2 min-w-0 justify-start gap-5 px-5 ${CHAT_PERSON_NAME_CLASS} hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-indigo-400 sm:ms-4`;

/** The one header every private chat uses, whoever the partner is. */
export function ChatHeader({
  back,
  person,
  actions,
  children,
}: {
  back: ReactNode;
  person: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="chat-header-surface sticky top-(--header-height) z-20 -mt-4 bg-neutral-950">
      <div className="mx-auto w-full max-w-(--page-container-width) space-y-4 px-(--page-gutter) pb-3 pt-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {back}
            {person}
          </div>
          {actions}
        </div>
        {children}
      </div>
    </div>
  );
}
