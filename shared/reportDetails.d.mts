import type { z } from "zod";

export const REPORT_NOTE_LIMIT: number;
export const reportNoteSchema: z.ZodType<string>;
export const reportReasonSchema: z.ZodType<
  "spam" | "harassment" | "sexual" | "illegal" | "other"
>;
export interface MessageReport {
  reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
  note: string | null;
  reportedAt: string;
}
export const messageReportSchema: z.ZodType<MessageReport>;
export const REPORT_MESSAGE_LIMIT: number;
export type ReportMessageReference =
  | { kind: "room"; roomSlug: string; key: string }
  | { kind: "private"; key: string; page?: number };
export type ReportEvidence = ReportMessageReference & {
  text: string | null;
  sentAt: string | null;
};
export const reportMessageReferenceSchema: z.ZodType<ReportMessageReference>;
export const reportEvidenceSchema: z.ZodType<ReportEvidence>;
