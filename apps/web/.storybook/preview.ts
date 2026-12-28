import type { Preview } from "@storybook/react-vite";
import "../src/styles/storybook.css";
import "../src/sharedI18n";

const preview: Preview = {
  parameters: {
    layout: "centered",
  },
};

export default preview;
