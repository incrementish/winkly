import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchAuthConfiguration } from "../../../api";
import { Button } from "../../ui/Button/Button";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";

export function HumanCheck({
  action,
  onToken,
  busy,
  active = true,
  quiet = false,
}: {
  action: "guest_join" | "password_login" | "account_claim";
  onToken: (token: string | null) => void;
  busy: boolean;
  active?: boolean;
  /** Takes no space unless Cloudflare needs the visitor to do something. */
  quiet?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const widget = useRef<TurnstileInstance>(null);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number>();
  const [siteKey, setSiteKey] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  const [readySize, setReadySize] = useState<string>();
  const [interactive, setInteractive] = useState(false);
  const hidden = quiet && !interactive;
  const compact = width !== undefined && width < 300;
  const size = compact ? "compact" : "flexible";
  const ready = readySize === size;
  const preview =
    siteKey === null &&
    import.meta.env.DEV &&
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const loading = siteKey !== null && !ready && !failed;

  useEffect(() => {
    let cancelled = false;
    if (active) {
      void fetchAuthConfiguration().then((config) => {
        if (cancelled) return;
        const key = config?.turnstileSiteKey;
        const localPreview =
          import.meta.env.DEV &&
          ["localhost", "127.0.0.1", "[::1]"].includes(
            window.location.hostname,
          ) &&
          (!config || key === null);
        if (localPreview) {
          setSiteKey(null);
          setFailed(false);
          onToken("");
        } else {
          setSiteKey(key);
          setFailed(!config);
          onToken(key === null ? "" : null);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [active, onToken]);

  useEffect(() => {
    if (!busy) {
      widget.current?.reset();
      onToken(active && siteKey === null ? "" : null);
    }
  }, [busy, active, siteKey, onToken]);

  useEffect(() => {
    if (!active || !container.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width >= 1)
        setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [active, siteKey]);

  useEffect(() => {
    onToken(active && siteKey === null ? "" : null);
  }, [compact, active, siteKey, onToken]);

  if (!active || (siteKey === null && (!preview || quiet))) return null;

  function fail() {
    onToken(null);
    setFailed(true);
  }

  if (failed) {
    return (
      <div
        role="group"
        aria-label={t("humanCheck.label")}
        className="grid gap-3 rounded-lg border border-solid border-red-500/40 bg-red-500/10 p-3"
      >
        <p
          role="alert"
          className="m-0! text-sm leading-room-description text-red-100"
        >
          {t("humanCheck.unavailable")}
        </p>
        <Button
          type="button"
          icon={RefreshCw}
          onClick={() => window.location.reload()}
          className="justify-self-start"
        >
          {t("humanCheck.retry")}
        </Button>
      </div>
    );
  }

  return (
    <div
      ref={container}
      role="group"
      aria-label={t("humanCheck.label")}
      aria-busy={loading}
      className="min-w-0 space-y-2"
    >
      <div
        className={hidden ? "h-0 overflow-hidden" : "relative max-w-full"}
        style={
          hidden
            ? undefined
            : { width: compact ? 150 : width, height: compact ? 140 : 65 }
        }
      >
        {!ready && !hidden && (
          <div
            role={loading ? "status" : undefined}
            aria-label={loading ? t("humanCheck.label") : undefined}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xs border border-neutral-500 bg-[#232323] px-3 text-center text-xs text-neutral-400"
          >
            {preview && (
              <>
                <span className="text-sm text-neutral-200">
                  Cloudflare Turnstile
                </span>
                <span>{t("humanCheck.localhost")}</span>
              </>
            )}
          </div>
        )}
        {siteKey && width !== undefined && (
          <Turnstile
            ref={widget}
            siteKey={siteKey}
            className="absolute inset-0"
            style={{
              width: "100%",
              minWidth: 0,
              height: "100%",
              lineHeight: 0,
            }}
            options={{
              action,
              theme: "dark",
              size,
              language: i18n.language,
              responseField: false,
              appearance: quiet ? "interaction-only" : "always",
            }}
            onWidgetLoad={() => setReadySize(undefined)}
            onBeforeInteractive={() => {
              setReadySize(size);
              setInteractive(true);
            }}
            onSuccess={(token) => {
              setReadySize(size);
              setFailed(false);
              onToken(token);
            }}
            onExpire={() => onToken(null)}
            onTimeout={() => onToken(null)}
            onError={fail}
            scriptOptions={{ onError: fail }}
          />
        )}
      </div>
      <ErrorAlert code={failed ? "human_check_unavailable" : null} />
      {failed && (
        <Button
          type="button"
          icon={RefreshCw}
          onClick={() => window.location.reload()}
        >
          {t("humanCheck.retry")}
        </Button>
      )}
    </div>
  );
}
