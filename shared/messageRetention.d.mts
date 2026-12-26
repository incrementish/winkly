import type { z } from "zod";

export type MessageRetention = "never" | "hour" | "day" | "week" | "month";
export const MESSAGE_RETENTION_OPTIONS: readonly MessageRetention[];
export const messageRetentionSchema: z.ZodType<MessageRetention>;
export function messageExpiresAt(
  retention: MessageRetention,
  sentAt: number,
): number | null;
