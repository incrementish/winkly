import type { Preview } from "@storybook/react-vite";
import "../src/style.css";
import "../src/i18n";

const preview: Preview = {
  parameters: {
    layout: "centered",
  },
};

export default preview;
