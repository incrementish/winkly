import { z } from "zod";

export const REPORT_NOTE_LIMIT = 1000;
export const reportNoteSchema = z.string().trim().max(REPORT_NOTE_LIMIT);
export const reportReasonSchema = z.enum([
  "spam",
  "harassment",
  "sexual",
  "illegal",
  "other",
]);
