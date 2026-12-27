import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";

type ConversationNoticeProps =
  | {
      kind: "read-only";
      name: string;
      blocked: boolean;
      reported: boolean;
      blockedByPerson: boolean;
      onAction: () => void;
    }
  | {
      kind: "incoming" | "outgoing" | "declined";
      name: string;
      onRespond: (accept: boolean) => void;
      busy?: boolean;
      incomingLabels?: { prompt: string; accept: string; decline: string };
    }
  | {
      kind: "restriction";
      message: string;
      description: string;
      compact?: boolean;
      extraAction?: ReactNode;
      action?: {
        label: string;
        onClick: () => void;
        disabled?: boolean;
        id?: string;
        ariaLabel?: string;
      };
    };

const noticeButton =
  "rounded-lg border-0 bg-surface-hover px-3 py-control-inset-compact text-text-primary hover:bg-surface-active disabled:opacity-50";

export function ConversationNotice(props: ConversationNoticeProps) {
  const { t } = useTranslation("prototype");
  if (props.kind === "read-only") {
    return (
      <div
        className="read-only-notice grid min-h-conversation-footer content-center gap-1.5 border-0 border-t border-solid border-surface-hover bg-surface-warning px-4 pt-3 pb-safe-area-bottom text-label text-text-warning"
        role="status"
      >
        {(props.reported || props.blocked) && (
          <div className="flex items-center justify-between gap-3">
            <p>
              {t(props.reported ? "youReportedBlocked" : "youBlocked", {
                name: props.name,
              })}
            </p>
            <button
              type="button"
              className="shrink-0 rounded-lg border-0 bg-surface-hover px-3 py-control-inset-compact text-text-primary hover:bg-surface-active"
              onClick={props.onAction}
            >
              {t(props.reported ? "viewReport" : "unblock")}
            </button>
          </div>
        )}
        {props.blockedByPerson && <p>{t("blockedBy", { name: props.name })}</p>}
        <p>{t("messagesUnavailable")}</p>
      </div>
    );
  }

  return (
    <div
      className={
        props.kind === "restriction" && props.compact
          ? "request-notice flex flex-wrap items-center justify-between gap-2.5 text-label text-text-request"
          : "request-notice flex min-h-conversation-footer flex-wrap content-end items-center justify-between gap-2.5 border-0 border-t border-solid border-border-divider bg-surface-raised px-4 pt-2.5 pb-4 text-label text-text-request chat-mobile:px-3 chat-mobile:pt-2 chat-mobile:pb-safe-area-mobile"
      }
      role={props.kind === "restriction" ? "alert" : "status"}
    >
      {props.kind === "restriction" ? (
        <>
          <div className="min-w-0 basis-48 grow wrap-anywhere">
            <p>{props.message}</p>
            <p className="mt-1.5">{props.description}</p>
          </div>
          {(props.action || props.extraAction) && (
            <div className="flex flex-wrap items-center gap-2">
              {props.extraAction}
              {props.action && (
                <button
                  type="button"
                  id={props.action.id}
                  aria-label={props.action.ariaLabel}
                  disabled={props.action.disabled}
                  className={noticeButton}
                  onClick={props.action.onClick}
                >
                  {props.action.label}
                </button>
              )}
            </div>
          )}
        </>
      ) : props.kind === "incoming" ? (
        <>
          <p>{props.incomingLabels?.prompt ?? t("acceptRequestPrompt")}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={props.busy}
              className={noticeButton}
              onClick={() => props.onRespond(true)}
            >
              {props.incomingLabels?.accept ?? t("accept")}
            </button>
            <button
              type="button"
              disabled={props.busy}
              className={noticeButton}
              onClick={() => props.onRespond(false)}
            >
              {props.incomingLabels?.decline ?? t("decline")}
            </button>
          </div>
        </>
      ) : props.kind === "declined" ? (
        <>
          <p>{t("requestDeclined")}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={props.busy}
              className={noticeButton}
              onClick={() => props.onRespond(true)}
            >
              {t("allowMessages")}
            </button>
          </div>
        </>
      ) : (
        <p>{t("requestSent", { name: props.name })}</p>
      )}
    </div>
  );
}
