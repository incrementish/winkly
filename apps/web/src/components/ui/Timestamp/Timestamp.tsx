import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

import { ageBucket } from "../../../chat/age";
import { formatClock, formatDateTime } from "../../../chat/clock";
import { useTwelveHourClock } from "../../../clockPreference";

const TICK_MS = 5_000;

// One timer for all the times on screen, running only while there are any.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((notify) => notify()), TICK_MS);

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0 && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

// When something was sent: "a few seconds ago" and "N minutes ago" at first, later the time of day. It updates itself,
// and only draws again when the words change.
export function Timestamp({
  sentAt,
  className,
  title,
}: {
  sentAt: string;
  className?: string;
  title?: string;
}) {
  const { t, i18n } = useTranslation();
  const twelveHour = useTwelveHourClock();
  const bucket = useSyncExternalStore(subscribe, () =>
    ageBucket(sentAt, Date.now()),
  );

  return (
    <time dateTime={sentAt} className={className} title={title}>
      {bucket < 0
        ? formatClock(sentAt, i18n.resolvedLanguage, twelveHour)
        : bucket === 0
          ? t("time.fewSecondsAgo")
          : t("time.minutesAgo", { count: bucket })}
    </time>
  );
}

export function AbsoluteTimestamp({
  sentAt,
  className,
  title,
  id,
}: {
  sentAt: string;
  className?: string;
  title?: string;
  id?: string;
}) {
  const { i18n } = useTranslation();
  const twelveHour = useTwelveHourClock();
  return (
    <time dateTime={sentAt} className={className} title={title} id={id}>
      {formatDateTime(sentAt, i18n.resolvedLanguage, twelveHour)}
    </time>
  );
}

export function RelativeTimestamp({
  sentAt,
  roomActivity = false,
  roomVisit = false,
}: {
  sentAt: string;
  roomActivity?: boolean;
  roomVisit?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const tick = useSyncExternalStore(subscribe, () =>
    Math.floor(Date.now() / TICK_MS),
  );
  const timestamp = Date.parse(sentAt);
  const minutes = Math.floor(Math.max(0, tick * TICK_MS - timestamp) / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const label =
    minutes < 1
      ? t("now")
      : minutes < 60
        ? t("minutesAgo", { count: minutes })
        : hours < 24
          ? t("hoursAgo", { count: hours })
          : days < 7
            ? t("daysAgo", { count: days })
            : new Date(timestamp).toLocaleDateString(i18n.resolvedLanguage);
  return (
    <time dateTime={sentAt}>
      {roomActivity
        ? t("youWrote", { time: label })
        : roomVisit
          ? t("visitedAt", { time: label })
          : label}
    </time>
  );
}

export function PrivateMessageTimestamp({
  sentAt,
  title,
  mine,
}: {
  sentAt: string;
  title?: string;
  mine: boolean;
}) {
  return (
    <Timestamp
      sentAt={sentAt}
      title={title}
      className={`absolute top-0 whitespace-nowrap px-3 text-xs text-neutral-500 ${mine ? "right-0" : "left-0"}`}
    />
  );
}
