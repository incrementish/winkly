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

export const messageReportSchema = z.object({
  reason: reportReasonSchema,
  note: reportNoteSchema.nullable(),
  reportedAt: z.string().datetime(),
});

export const REPORT_MESSAGE_LIMIT = 20;
export const reportMessageReferenceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("room"),
    roomSlug: z.string().min(1).max(100),
    key: z.string().min(1).max(64),
  }),
  z.object({
    kind: z.literal("private"),
    key: z.string().min(1).max(100),
    page: z.number().int().positive().max(10000).optional(),
  }),
]);
export const reportEvidenceSchema = reportMessageReferenceSchema.and(
  z.object({
    text: z.string().nullable(),
    sentAt: z.string().datetime().nullable(),
  }),
);
