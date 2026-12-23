import { useState, type ReactNode } from "react";
import { DialogTitle } from "@headlessui/react";
import { LogIn, UserRound, UserRoundPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LegalPageName } from "../../../../../src/legal";
import { providerIcon } from "../../../../../src/components/ProviderIcons";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";

function AuthProviderButton({
  icon,
  children,
  label,
  onClick,
}: {
  icon: ReactNode;
  children: ReactNode;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex flex-1 flex-col items-center gap-2 rounded-lg border-0 bg-surface-notification px-2 py-3.5 text-caption! text-white hover:brightness-115"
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

function AuthSubmit({ children }: { children: ReactNode }) {
  return (
    <button
      type="submit"
      className="flex items-center justify-center gap-2 rounded-lg border-0 bg-dialog-action p-3 text-white hover:brightness-115"
    >
      {children}
    </button>
  );
}

export function SignInDialog({
  onClose,
  onSignIn,
  onLegal,
  room,
  claimName,
  initialView = "options",
}: {
  onClose: () => void;
  onSignIn: (guestName?: string) => void;
  onLegal: (page: LegalPageName) => void;
  room?: { name: string } | null;
  claimName?: string | null;
  initialView?: "options" | "signup";
}) {
  const { t } = useTranslation("prototype");
  const [view, setView] = useState<"options" | "login" | "signup">(initialView);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [displayName, setDisplayName] = useState("");
  function changeView(next: typeof view) {
    setView(next);
    setPassword("");
    setConfirmation("");
    setError("");
  }
  return (
    <DialogFrame
      open
      onClose={onClose}
      panelClassName="auth-panel w-dialog-auth text-left [&_button:hover]:brightness-115"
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
        <p className="mt-2! mb-5! text-label text-text-muted">
          {t("createAccountIntro")}
        </p>
      )}
      {claimName && (
        <p className="mt-2! mb-5! text-label text-text-muted">
          {t("claimAccountIntro", { name: claimName })}
        </p>
      )}
      {room && (
        <p className="mt-2! mb-5! text-label text-text-muted">{room.name}</p>
      )}
      <div className="auth-providers mt-5 flex gap-2">
        {view === "options" && (
          <AuthProviderButton
            icon={<LogIn size={22} aria-hidden="true" />}
            onClick={() => changeView(claimName ? "signup" : "login")}
          >
            {t(claimName ? "localLogin" : "login")}
          </AuthProviderButton>
        )}
        {(["google", "facebook"] as const).map((provider) => {
          const Icon = providerIcon(provider);
          const name = provider === "google" ? "Google" : "Facebook";
          return (
            <AuthProviderButton
              key={provider}
              icon={<Icon className="size-5.5" aria-hidden="true" />}
              label={t(claimName ? "connectProvider" : "continueProvider", {
                name,
              })}
              onClick={() => onSignIn()}
            >
              {name}
            </AuthProviderButton>
          );
        })}
      </div>
      {!claimName && view === "options" && (
        <>
          <AuthDivider>{t("joinAnonymously")}</AuthDivider>
          <form
            className="auth-form grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const name = displayName.trim();
              if (!name) {
                setError("enterDisplayName");
                return;
              }
              onSignIn(name);
            }}
          >
            <AuthField>
              {t("displayName")}
              <input
                autoComplete="off"
                required
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setError("");
                }}
              />
            </AuthField>
            {error && (
              <p className="text-label text-dialog-error" role="alert">
                {t(error)}
              </p>
            )}
            <AuthSubmit>
              <UserRound size={18} aria-hidden="true" />
              {t("joinGuest")}
            </AuthSubmit>
          </form>
        </>
      )}
      {view !== "options" && (
        <>
          <AuthDivider>
            {t(view === "signup" ? "useCredentials" : "or")}
          </AuthDivider>
          <form
            className="auth-form grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (view === "signup" && password !== confirmation) {
                setError("passwordMismatch");
                return;
              }
              onSignIn();
            }}
          >
            <AuthField>
              {t(view === "signup" ? "username" : "usernameOrEmail")}
              <input name="username" autoComplete="off" required />
            </AuthField>
            <AuthField>
              {t("password")}
              <input
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
              />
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
            {error && (
              <p className="text-label text-dialog-error" role="alert">
                {t(error)}
              </p>
            )}
            <AuthSubmit>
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
