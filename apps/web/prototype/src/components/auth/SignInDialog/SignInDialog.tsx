import { useState } from "react";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { LogIn, UserRound, UserRoundPlus, X } from "lucide-react";
import type { LegalPageName } from "../../../../../src/legal";
import { providerIcon } from "../../../../../src/components/ProviderIcons";
import { DialogScrollArea } from "../../layout/DialogScrollArea/DialogScrollArea";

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
    <Dialog open onClose={onClose} className="profile-dialog">
      <DialogBackdrop className="profile-backdrop" />
      <DialogScrollArea>
        <DialogPanel className="profile-panel auth-panel">
          <CloseButton className="dialog-close" aria-label="Close">
            <X size={20} aria-hidden="true" />
          </CloseButton>
          <DialogTitle>
            {claimName
              ? "Claim account"
              : view === "signup"
                ? "Create an account"
                : view === "login"
                  ? "Sign in"
                  : room
                    ? "Join room"
                    : "Sign in"}
          </DialogTitle>
          {view === "signup" && !claimName && (
            <p>
              Create your account with Google, Facebook, or a username and
              password.
            </p>
          )}
          {claimName && (
            <p>
              Keep your guest identity, {claimName}, by adding a local login or
              connecting a provider.
            </p>
          )}
          {room && <p className="auth-room-name">{room.name}</p>}
          <div className="auth-providers mt-5 flex gap-2">
            {view === "options" && (
              <button
                type="button"
                onClick={() => changeView(claimName ? "signup" : "login")}
              >
                <LogIn size={22} aria-hidden="true" />
                {claimName ? "Local login" : "Login"}
              </button>
            )}
            {(["google", "facebook"] as const).map((provider) => {
              const Icon = providerIcon(provider);
              const name = provider === "google" ? "Google" : "Facebook";
              return (
                <button
                  key={provider}
                  type="button"
                  aria-label={`${claimName ? "Connect" : "Continue with"} ${name}`}
                  onClick={() => onSignIn()}
                >
                  <Icon className="size-[22px]" aria-hidden="true" />
                  {name}
                </button>
              );
            })}
          </div>
          {!claimName && view === "options" && (
            <>
              <div className="auth-divider">or join anonymously</div>
              <form
                className="auth-form grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = displayName.trim();
                  if (!name) {
                    setError("Enter a display name.");
                    return;
                  }
                  onSignIn(name);
                }}
              >
                <label>
                  Display name
                  <input
                    autoComplete="off"
                    required
                    value={displayName}
                    onChange={(event) => {
                      setDisplayName(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="auth-submit" type="submit">
                  <UserRound size={18} aria-hidden="true" />
                  Join as guest
                </button>
              </form>
            </>
          )}
          {view !== "options" && (
            <>
              <div className="auth-divider">
                {view === "signup" ? "or use a username and password" : "or"}
              </div>
              <form
                className="auth-form grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (view === "signup" && password !== confirmation) {
                    setError("Passwords do not match.");
                    return;
                  }
                  onSignIn();
                }}
              >
                <label>
                  {view === "signup" ? "Username" : "Username or email"}
                  <input name="username" autoComplete="off" required />
                </label>
                <label>
                  Password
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
                </label>
                {view === "signup" && (
                  <>
                    <label>
                      Confirm password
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
                    </label>
                    <label className="auth-terms">
                      <input type="checkbox" required />
                      <span>
                        I am 18 or older and accept the{" "}
                        <button type="button" onClick={() => onLegal("terms")}>
                          Terms of use
                        </button>{" "}
                        and{" "}
                        <button
                          type="button"
                          onClick={() => onLegal("privacy")}
                        >
                          Privacy policy
                        </button>
                        .
                      </span>
                    </label>
                  </>
                )}
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="auth-submit" type="submit">
                  {view === "signup" ? (
                    <UserRoundPlus size={18} aria-hidden="true" />
                  ) : (
                    <LogIn size={18} aria-hidden="true" />
                  )}
                  {claimName
                    ? "Claim account"
                    : view === "signup"
                      ? "Create account"
                      : "Sign in"}
                </button>
              </form>
            </>
          )}
          {!claimName && (
            <div className="auth-switch">
              {view === "signup" ? (
                <div className="flex flex-wrap items-baseline justify-center gap-1.5">
                  <span>Already have an account?</span>
                  <button type="button" onClick={() => changeView("login")}>
                    Sign in
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-baseline justify-center gap-1.5">
                  <span>Don't have an account?</span>
                  <button type="button" onClick={() => changeView("signup")}>
                    Sign up
                  </button>
                </div>
              )}
              {view !== "options" && (
                <button
                  type="button"
                  className="auth-guest-option"
                  onClick={() => changeView("options")}
                >
                  Continue without an account
                </button>
              )}
            </div>
          )}
        </DialogPanel>
      </DialogScrollArea>
    </Dialog>
  );
}
