import { I18nextProvider } from "react-i18next";
import { BrowserRouter } from "react-router";
import { AuthCallback } from "../../legacy/components/AuthCallback";
import legacyI18n from "../../legacy/i18n";
import "../../legacy/index.css";

export function AuthCallbackPage({ hash }: { hash: string }) {
  return (
    <I18nextProvider i18n={legacyI18n}>
      <BrowserRouter>
        <AuthCallback hash={hash} />
      </BrowserRouter>
    </I18nextProvider>
  );
}
