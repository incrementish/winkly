import { z } from "zod";

export const MESSAGE_RETENTION_OPTIONS = [
  "never",
  "hour",
  "day",
  "week",
  "month",
];

export const messageRetentionSchema = z.enum(MESSAGE_RETENTION_OPTIONS);

const milliseconds = {
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
};

export function messageExpiresAt(retention, sentAt) {
  return retention === "never" ? null : sentAt + milliseconds[retention];
}
