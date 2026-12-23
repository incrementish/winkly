import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SiteLinksMenu } from "./SiteLinksMenu";

function SiteLinksExample() {
  const [page, setPage] = useState("");
  return (
    <div className="flex justify-end p-6">
      {page && <span role="status">Open {page}</span>}
      <SiteLinksMenu
        titles={{ terms: "Terms of use", privacy: "Privacy policy" }}
        onNavigate={setPage}
        onSettings={() => setPage("settings")}
      />
    </div>
  );
}

const meta = {
  title: "Layout/Site links menu",
  component: SiteLinksExample,
} satisfies Meta<typeof SiteLinksExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
