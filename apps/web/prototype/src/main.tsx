import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PrototypeApp } from "./PrototypeApp";
import "./i18n";

const root = createRoot(document.getElementById("root")!);
Promise.all([
  document.fonts.load('400 16px "Roboto Variable"'),
  document.fonts.load('400 40px "Bebas Neue"'),
])
  .catch((error: unknown) => {
    console.error("Unable to load prototype fonts.", error);
  })
  .then(() => {
    root.render(
      <StrictMode>
        <PrototypeApp />
      </StrictMode>,
    );
  });
