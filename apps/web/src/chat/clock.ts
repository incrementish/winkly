export function formatDateTime(
  sentAt: string,
  language: string | undefined,
  twelveHour = false,
): string {
  return new Intl.DateTimeFormat(language, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: twelveHour ? "h12" : "h23",
  }).format(new Date(sentAt));
}

export function formatClock(
  sentAt: string,
  language: string | undefined,
  twelveHour = false,
): string {
  return new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: twelveHour ? "h12" : "h23",
  }).format(new Date(sentAt));
}
