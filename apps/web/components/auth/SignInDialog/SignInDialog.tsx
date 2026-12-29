import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { DialogTitle } from "@headlessui/react";
import { ArrowRight, Eye, EyeOff, LogIn, UserRoundPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LegalPageName } from "../../../src/legal";
import {
  authStartUrl,
  fetchAuthConfiguration,
  signInModerator,
  signInPassword,
  SignInError,
  type AccountSession,
  type ModeratorSession,
  type PasswordClaim,
} from "../../../src/api";
import { providerIcon } from "../../../src/components/auth/ProviderIcons/ProviderIcons";
import { providerName } from "../../../src/components/auth/AccountOptions/AccountOptions";
import { HumanCheck } from "../../../src/components/auth/HumanCheck/HumanCheck";
import { normalizeNickname } from "../../../src/nickname";
import { useLegal } from "../../../src/legal/useLegal";
import { saveTermsAccepted } from "../../../src/preferences";
import { saveSession } from "../../../src/session";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";

function AuthProviderButton({
  icon,
  children,
  label,
  onClick,
  disabled,
  title,
}: {
  icon: ReactNode;
  children: ReactNode;
  label?: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      disabled={disabled}
      className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg border-0 bg-surface-notification px-1 text-caption! text-white enabled:hover:brightness-115 disabled:cursor-not-allowed! disabled:opacity-50"
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="my-5 flex items-center gap-3 text-label text-text-muted">
      <span className="h-px flex-1 bg-surface-selected" aria-hidden="true" />
      {children}
      <span className="h-px flex-1 bg-surface-selected" aria-hidden="true" />
    </div>
  );
}

function AuthField({ children }: { children: ReactNode }) {
  return (
    <label className="grid gap-2 text-body [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-solid [&_input]:border-surface-active [&_input]:bg-surface-base [&_input]:px-3 [&_input]:py-inline-loose [&_input]:text-white [&_input:focus]:border-dialog-input-focus">
      {children}
    </label>
  );
}

function AuthLink({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="rounded-lg border-0 bg-transparent p-0 text-text-link underline underline-offset-3 hover:brightness-115"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function AuthSubmit({
  children,
  disabled,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="flex items-center justify-center gap-2 rounded-lg border-0 bg-dialog-action px-3 py-2 text-white enabled:hover:brightness-115 disabled:cursor-not-allowed! disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function authErrorCode(cause: unknown) {
  if (cause instanceof SignInError) return cause.code;
  if (cause instanceof Error && "code" in cause) {
    const code = (cause as Error & { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "connection";
}

export function SignInDialog({
  onClose,
  onSignIn,
  onAccount,
  onPasswordSignIn,
  onClaim,
  onLegal,
  room,
  claimName,
  returnPath,
  initialView = "options",
}: {
  onClose: () => void;
  onSignIn: (guestName?: string, humanToken?: string) => void | Promise<void>;
  onAccount?: (
    session: AccountSession | ModeratorSession,
  ) => void | Promise<void>;
  onPasswordSignIn?: (
    username: string,
    password: string,
    humanToken?: string,
  ) => Promise<AccountSession | ModeratorSession>;
  onClaim?: (
    input: PasswordClaim,
    nickname: string,
    guestHumanToken?: string,
  ) => Promise<AccountSession>;
  onLegal: (page: LegalPageName) => void;
  room?: { name: string } | null;
  claimName?: string | null;
  returnPath?: string;
  initialView?: "options" | "login" | "signup";
}) {
  const { t, i18n } = useTranslation("prototype");
  const legal = useLegal();
  const termsVersion =
    legal.state.status === "ready" ? legal.state.legal.version : null;
  const passwordId = useId();
  const [providers, setProviders] = useState<string[]>();
  const [providersUnavailable, setProvidersUnavailable] = useState(false);
  const [view, setView] = useState<"options" | "login" | "signup">(initialView);
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [humanToken, setHumanToken] = useState<string | null>(null);
  const [guestHumanToken, setGuestHumanToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const providerChoices = [
    ...new Set(["google", "facebook", "discord", ...(providers ?? [])]),
  ];

  useEffect(() => {
    let cancelled = false;
    setProvidersUnavailable(false);
    void fetchAuthConfiguration().then((configuration) => {
      if (cancelled) return;
      if (configuration) setProviders(configuration.providers);
      else setProvidersUnavailable(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function changeView(next: typeof view) {
    setView(next);
    setPassword("");
    setPasswordVisible(false);
    setConfirmation("");
    setError("");
    setHumanToken(null);
    setGuestHumanToken(null);
  }

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      humanToken === null ||
      (view === "signup" && guestHumanToken === null)
    )
      return;

    const form = new FormData(event.currentTarget);
    const username = String(form.get("username") ?? "").trim();

    if (view === "signup" && password !== confirmation) {
      setError("passwordMismatch");
      return;
    }

    if (view === "login") {
      setBusy(true);
      setError("");
      try {
        const signIn =
          onPasswordSignIn ??
          ((name: string, pass: string, token?: string) =>
            name.includes("@")
              ? signInModerator(name, pass, token)
              : signInPassword(name, pass, token));
        const session = await signIn(
          username,
          password,
          humanToken || undefined,
        );
        await onAccount?.(session);
        await onSignIn();
      } catch (cause) {
        setError(authErrorCode(cause));
      } finally {
        setBusy(false);
      }
    } else {
      if (!onClaim) {
        setError("account_claim_unavailable");
        return;
      }
      const nickname = normalizeNickname(claimName ?? displayName);
      if (!nickname) {
        setError("invalidNickname");
        return;
      }
      setBusy(true);
      setError("");
      try {
        if (onClaim) {
          const session = await onClaim(
            {
              username,
              password,
              confirmation,
              ...(humanToken ? { humanToken } : {}),
            },
            nickname,
            guestHumanToken || undefined,
          );
          saveTermsAccepted(termsVersion);
          await onAccount?.(session);
        }
        await onSignIn();
      } catch (cause) {
        setError(authErrorCode(cause));
      } finally {
        setBusy(false);
      }
    }
  }
  return (
    <DialogFrame
      open
      onClose={onClose}
      panelClassName="auth-panel w-dialog-auth text-left"
    >
      <DialogClose />
      <DialogTitle className="pr-10 text-section-title">
        {claimName
          ? t("claimAccount")
          : view === "signup"
            ? t("createAnAccount")
            : view === "login"
              ? t("signIn")
              : room
                ? t("joinRoom")
                : t("signIn")}
      </DialogTitle>
      {view === "signup" && !claimName && (
        <p className="mt-4! mb-5! text-label text-text-muted">
          {t("createAccountIntro")}
        </p>
      )}
      {claimName && (
        <p className="mt-4! mb-5! text-label text-text-muted">
          {t("claimAccountIntro", { name: claimName })}
        </p>
      )}
      {room && (
        <p className="mt-2! mb-5! text-label text-text-muted">{room.name}</p>
      )}
      {view === "options" && !claimName && (
        <p className="mt-4! text-label text-text-muted">
          {t("continueWithAccount")}
        </p>
      )}
      {providerChoices.length > 0 && (
        <div className="auth-providers mt-5 flex gap-2">
          {view === "options" && (
            <AuthProviderButton
              icon={<LogIn size={20} aria-hidden="true" />}
              onClick={() => changeView(claimName ? "signup" : "login")}
            >
              {t("localAccount")}
            </AuthProviderButton>
          )}
          {providerChoices.map((provider) => {
            const Icon = providerIcon(provider);
            const name = providerName(provider);
            const enabled = providers?.includes(provider) ?? false;
            const destination =
              returnPath ??
              `${window.location.pathname}${window.location.search}${window.location.hash}`;
            return (
              <AuthProviderButton
                key={provider}
                icon={<Icon className="size-5" aria-hidden="true" />}
                disabled={!enabled}
                title={
                  providersUnavailable
                    ? t("providersUnavailable")
                    : !enabled
                      ? t("providerUnavailable", { name })
                      : name
                }
                label={t(claimName ? "connectProvider" : "continueProvider", {
                  name,
                })}
                onClick={() => {
                  if (claimName) saveSession({ nickname: claimName });
                  window.location.assign(authStartUrl(provider, destination));
                }}
              >
                {name}
              </AuthProviderButton>
            );
          })}
        </div>
      )}
      {providersUnavailable && (
        <p role="status" className="sr-only">
          {t("providersUnavailable")}
        </p>
      )}
      {!claimName && view === "options" && (
        <>
          <AuthDivider>{t("joinAnonymously")}</AuthDivider>
          <form
            className="auth-form grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (humanToken === null || busy) return;
              const name = normalizeNickname(displayName);
              if (!name) {
                setError("invalidNickname");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await onSignIn(name, humanToken || undefined);
                saveTermsAccepted(termsVersion);
              } catch (cause) {
                setError(authErrorCode(cause));
              } finally {
                setBusy(false);
              }
            }}
          >
            <AuthField>
              {t("nickname")}
              <input
                autoComplete="nickname"
                maxLength={24}
                required
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setError("");
                }}
              />
            </AuthField>
            <p className="text-caption text-text-muted">{t("nicknameHint")}</p>
            <HumanCheck
              action="guest_join"
              onToken={setHumanToken}
              busy={busy}
            />
            <label className="flex items-start gap-2 rounded-lg bg-surface-base p-3 text-label leading-room-description">
              <input
                type="checkbox"
                className="mt-1 accent-dialog-input-focus"
                required
              />
              <span>
                {t("acceptTermsPrefix")}{" "}
                <a
                  className="text-text-link underline"
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("terms")}
                </a>{" "}
                {t("and")}{" "}
                <a
                  className="text-text-link underline"
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("privacy")}
                </a>
                .
              </span>
            </label>
            {error && (
              <p className="text-label text-dialog-error" role="alert">
                {error === "invalidNickname"
                  ? t(error)
                  : t(`errors.${error}`, {
                      ns: "media",
                      defaultValue: t("errors.connection", { ns: "media" }),
                    })}
              </p>
            )}
            <AuthSubmit disabled={humanToken === null || busy}>
              <ArrowRight size={18} aria-hidden="true" />
              {t("continue")}
            </AuthSubmit>
          </form>
        </>
      )}
      {view !== "options" && (
        <>
          <AuthDivider>
            {t(view === "signup" ? "useCredentials" : "or")}
          </AuthDivider>
          <form className="auth-form grid gap-4" onSubmit={submitCredentials}>
            {view === "signup" && !claimName && (
              <AuthField>
                {t("displayName")}
                <input
                  autoComplete="nickname"
                  maxLength={24}
                  required
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    setError("");
                  }}
                />
              </AuthField>
            )}
            <AuthField>
              {t(view === "signup" ? "username" : "usernameOrEmail")}
              <input name="username" autoComplete="username" required />
            </AuthField>
            <AuthField>
              {t("password")}
              <div className="relative">
                <input
                  id={passwordId}
                  type={passwordVisible ? "text" : "password"}
                  autoComplete={
                    view === "signup" ? "new-password" : "current-password"
                  }
                  className="pr-10!"
                  required
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                />
                <button
                  type="button"
                  aria-label={t(
                    passwordVisible ? "hidePassword" : "showPassword",
                  )}
                  aria-controls={passwordId}
                  aria-pressed={passwordVisible}
                  className="absolute inset-y-0 right-1 flex items-center justify-center rounded-lg border-0 bg-transparent px-2 text-text-muted hover:text-white"
                  onClick={() => setPasswordVisible(!passwordVisible)}
                >
                  {passwordVisible ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </AuthField>
            {view === "signup" && (
              <>
                <AuthField>
                  {t("confirmPassword")}
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmation}
                    onChange={(event) => {
                      setConfirmation(event.target.value);
                      setError("");
                    }}
                  />
                </AuthField>
                <label className="flex items-start gap-2 text-label leading-room-description">
                  <input
                    type="checkbox"
                    className="mt-1 accent-dialog-input-focus"
                    required
                  />
                  <span>
                    {t("acceptTermsPrefix")}{" "}
                    <AuthLink onClick={() => onLegal("terms")}>
                      {t("terms")}
                    </AuthLink>{" "}
                    {t("and")}{" "}
                    <AuthLink onClick={() => onLegal("privacy")}>
                      {t("privacy")}
                    </AuthLink>
                    .
                  </span>
                </label>
              </>
            )}
            <div>
              {/* Signing up also connects as a guest, which has its own check. */}
              {view === "signup" && (
                <HumanCheck
                  quiet
                  action="guest_join"
                  onToken={setGuestHumanToken}
                  busy={busy}
                />
              )}
              <HumanCheck
                action={view === "signup" ? "account_claim" : "password_login"}
                onToken={setHumanToken}
                busy={busy}
              />
            </div>
            {error && (
              <p className="text-label text-dialog-error" role="alert">
                {i18n.exists(error, { ns: "prototype" })
                  ? t(error)
                  : t(`errors.${error}`, {
                      ns: "media",
                      defaultValue: t("connection"),
                    })}
              </p>
            )}
            <AuthSubmit
              disabled={
                humanToken === null ||
                (view === "signup" && guestHumanToken === null) ||
                busy
              }
            >
              {view === "signup" ? (
                <UserRoundPlus size={18} aria-hidden="true" />
              ) : (
                <LogIn size={18} aria-hidden="true" />
              )}
              {claimName
                ? t("claimAccount")
                : view === "signup"
                  ? t("createAccount")
                  : t("signIn")}
            </AuthSubmit>
          </form>
        </>
      )}
      {!claimName && (
        <div className="mt-5 grid gap-4 border-0 border-t border-solid border-dialog-divider pt-5 text-center text-label text-text-muted">
          {view === "signup" ? (
            <div className="flex flex-wrap items-baseline justify-center gap-1.5">
              <span>{t("alreadyAccount")}</span>
              <AuthLink onClick={() => changeView("login")}>
                {t("signIn")}
              </AuthLink>
            </div>
          ) : (
            <div className="flex flex-wrap items-baseline justify-center gap-1.5">
              <span>{t("noAccount")}</span>
              <AuthLink onClick={() => changeView("signup")}>
                {t("signUp")}
              </AuthLink>
            </div>
          )}
          {view !== "options" && (
            <button
              type="button"
              className="flex items-center justify-center rounded-lg border-0 bg-transparent p-1 text-text-link underline underline-offset-3 hover:brightness-115"
              onClick={() => changeView("options")}
            >
              {t("continueWithoutAccount")}
            </button>
          )}
        </div>
      )}
    </DialogFrame>
  );
}
