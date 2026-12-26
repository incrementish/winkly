import { useTranslation } from "react-i18next";

import { CONTACT_EMAIL } from "../config";
import type { LegalState } from "../legal/useLegal";
import { AboutPage } from "./AboutPage";
import { legalDocOf } from "./LegalPage";
import { LoadError, Loading } from "./LoadState";
import { Conversation } from "../../prototype/src/components/layout/Conversation/Conversation";
import { LegalPage } from "../../prototype/src/components/layout/LegalPage/LegalPage";
import { ScrollArea } from "../../prototype/src/components/layout/ScrollArea/ScrollArea";
import {
  SiteFooter,
  type SitePage,
} from "../../prototype/src/components/layout/SiteFooter/SiteFooter";

export function RoomSitePage({
  page,
  state,
  retry,
  onNavigate,
}: {
  page: SitePage;
  state: LegalState;
  retry: () => void;
  onNavigate: (page: SitePage) => void;
}) {
  const { t, i18n } = useTranslation();

  if (page !== "about" && state.status === "ready") {
    const document = legalDocOf(state, i18n.resolvedLanguage, page);
    if (document) {
      return (
        <LegalPage
          document={document}
          updated={document.updated}
          contactEmail={state.legal.contactEmail}
          onNavigate={onNavigate}
        />
      );
    }
  }

  return (
    <Conversation flat>
      <section
        className="border-0"
        aria-label={t(page === "about" ? "about.title" : `legal.${page}`)}
      >
        <ScrollArea className="min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:flex [&_.scroll-content]:min-h-full [&_.scroll-content]:flex-col">
          <div className="mx-auto w-site-content-width p-8 chat-mobile:px-4 chat-mobile:pt-5 chat-mobile:pb-7">
            {page === "about" ? (
              <AboutPage embedded namespace="translation" />
            ) : state.status === "loading" ? (
              <Loading>{t("legal.loading")}</Loading>
            ) : (
              <LoadError
                message={t("legal.unavailable", { email: CONTACT_EMAIL })}
                retryLabel={t("legal.retry")}
                onRetry={retry}
              />
            )}
          </div>
          <SiteFooter onNavigate={onNavigate} />
        </ScrollArea>
      </section>
    </Conversation>
  );
}
