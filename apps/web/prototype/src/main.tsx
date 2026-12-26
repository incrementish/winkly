import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { i18n } from "./i18n";
import { AUTH_CALLBACK_PATH } from "../../legacy/place";

function updateTitle() {
  document.title = i18n.t("pageTitle", { name: i18n.t("brandName") });
}
i18n.on("languageChanged", updateTitle);
updateTitle();

const root = createRoot(document.getElementById("root")!);
const callbackHash =
  window.location.pathname === AUTH_CALLBACK_PATH ? window.location.hash : null;
if (callbackHash !== null)
  window.history.replaceState(null, "", window.location.pathname);

Promise.all([
  document.fonts.load('400 16px "Roboto Variable"'),
  document.fonts.load('400 40px "Bebas Neue"'),
])
  .catch((error: unknown) => {
    console.error("Unable to load prototype fonts.", error);
  })
  .then(async () => {
    if (callbackHash === null) {
      const { PrototypeApp } = await import("./PrototypeApp");
      root.render(
        <StrictMode>
          <PrototypeApp />
        </StrictMode>,
      );
    } else {
      const { AuthCallbackPage } = await import("./AuthCallbackPage");
      root.render(
        <StrictMode>
          <AuthCallbackPage hash={callbackHash} />
        </StrictMode>,
      );
    }
  })
  .catch((error: unknown) => {
    console.error("Unable to load the application.", error);
    root.render(<p role="alert">Unable to load Winkly. Please reload.</p>);
  });
