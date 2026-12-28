import { useTranslation } from "react-i18next";
import { focusSitePage } from "../../../src/focusNavigation";

export type SitePage = "terms" | "privacy" | "about";

export function SiteFooter({
  onNavigate,
}: {
  onNavigate: (page: SitePage) => void;
}) {
  const { t } = useTranslation("prototype");
  return (
    <footer className="mt-auto border-0 border-t border-solid border-dialog-divider">
      <div className="mx-auto flex w-site-content-width flex-wrap items-center justify-between gap-4 px-8 py-6 chat-mobile:px-4">
        <span className="text-body text-text-muted">
          © {new Date().getFullYear()} {t("brandName")}
        </span>
        <nav
          aria-label={t("legalLinks")}
          className="flex flex-wrap gap-x-4 gap-y-1 text-body"
        >
          {(["terms", "privacy", "about"] as const).map((page) => (
            <a
              key={page}
              href={`/${page}`}
              className="text-text-link underline hover:text-text-link-hover focus-visible:outline-2 focus-visible:outline-focus-ring"
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                onNavigate(page);
                focusSitePage(page);
              }}
            >
              {page === "about"
                ? t("media:about.link", {
                    defaultValue: t("about.link", { ns: "translation" }),
                  })
                : t(page)}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
