import { ArrowLeft } from "lucide-react";
import { createContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ConversationHeaderFrame } from "../../prototype/src/components/chat/ConversationHeader/ConversationHeaderFrame";
import { IconButton } from "../../prototype/src/components/ui/IconButton/IconButton";

export const BackToChatsContext = createContext<(() => void) | null>(null);

export function ChatBackButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <IconButton>
      <button type="button" onClick={onClick} aria-label={t("dm.back")}>
        <ArrowLeft aria-hidden="true" className="h-5 w-5" />
      </button>
    </IconButton>
  );
}

export const CHAT_PERSON_NAME_CLASS =
  "text-body font-semibold text-text-primary";

export const CHAT_PERSON_BUTTON_CLASS = `inline-flex min-w-0 items-center gap-inline rounded-filter border-0 bg-transparent px-2 py-1 text-left ${CHAT_PERSON_NAME_CLASS} hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring`;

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
    <div className="chat-header-surface relative z-20 bg-surface-raised">
      <div className="mx-auto w-full max-w-(--page-container-width)">
        <ConversationHeaderFrame>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {back}
            {person}
          </div>
          {actions}
        </ConversationHeaderFrame>
        {children && <div className="px-(--page-gutter) pb-3">{children}</div>}
      </div>
    </div>
  );
}
