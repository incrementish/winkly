import type { Preview } from "@storybook/react-vite";
import { trackInputMode } from "../src/inputMode";
import "../src/styles/storybook.css";
import "../src/sharedI18n";

trackInputMode();

const preview: Preview = {
  parameters: {
    layout: "centered",
  },
};

export default preview;
