import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { LOBBY_PATH } from "../../../place";
import { LINK } from "../../pages/LegalLinks/LegalLinks";

// The trail from a page back to the lobby, for the pages that are not the chat.
export function Breadcrumb({
  title,
  onHome,
}: {
  title: string;
  onHome?: () => void;
}) {
  const { t } = useTranslation();

  return (
    <nav aria-label={t("legal.breadcrumb")} className="text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-neutral-400">
        <li>
          <Link
            to={LOBBY_PATH}
            className={LINK}
            onClick={
              onHome
                ? (event) => {
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    onHome();
                  }
                : undefined
            }
          >
            {t("app.title")}
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="h-4 w-4" />
        </li>
        <li aria-current="page" className="text-neutral-200">
          {title}
        </li>
      </ol>
    </nav>
  );
}
