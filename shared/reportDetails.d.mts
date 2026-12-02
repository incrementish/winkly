import type { z } from "zod";

export const REPORT_NOTE_LIMIT: number;
export const reportNoteSchema: z.ZodType<string>;
export const reportReasonSchema: z.ZodType<
  "spam" | "harassment" | "sexual" | "illegal" | "other"
>;
