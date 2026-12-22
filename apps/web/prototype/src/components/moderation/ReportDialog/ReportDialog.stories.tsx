import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReportConfirmationDialog, ReportDetailsDialog } from "./ReportDialog";

type ExampleProps =
  | {
      kind: "confirm";
      report: NonNullable<
        ComponentProps<typeof ReportConfirmationDialog>["report"]
      >;
    }
  | {
      kind: "details";
      reports: NonNullable<
        ComponentProps<typeof ReportDetailsDialog>["reports"]
      >;
    };

function ReportExample(props: ExampleProps) {
  const [open, setOpen] = useState(true);
  const [result, setResult] = useState("");
  function finish(message: string) {
    setOpen(false);
    setResult(message);
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open report
      </button>
      {result && <p role="status">{result}</p>}
      {props.kind === "confirm" ? (
        <ReportConfirmationDialog
          open={open}
          onClose={() => setOpen(false)}
          onConfirm={() => finish("Reported and blocked")}
          personName="Maya Jensen"
          report={props.report}
        />
      ) : (
        <ReportDetailsDialog
          open={open}
          onClose={() => setOpen(false)}
          onWithdraw={() => finish("Reports withdrawn and unblocked")}
          personName="Maya Jensen"
          reports={props.reports}
        />
      )}
    </>
  );
}

const meta = {
  title: "Moderation/Report dialog",
  component: ReportExample,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ReportExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const ReportPerson: Story = {
  args: { kind: "confirm", report: { scope: "person" } },
};
export const ReportMessage: Story = {
  args: {
    kind: "confirm",
    report: {
      scope: "message",
      sourceRoom: "Casual · Lounge",
      messageText: "A message to report",
    },
  },
};
export const ExistingReports: Story = {
  args: {
    kind: "details",
    reports: [
      { scope: "person" },
      {
        scope: "message",
        sourceRoom: "Casual · Lounge",
        messageText: "A reported message",
      },
    ],
  },
};
