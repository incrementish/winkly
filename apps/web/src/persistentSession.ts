import {
  AccountError,
  endPersistentSession,
  renewPersistentSession,
  startPersistentSession,
  type PersistentSession,
} from "./api";

const KEY = "chatter.persistent-session";
const LOCK = "chatter-persistent-session";
let pending: Promise<void> = Promise.resolve();

async function exclusive<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks)
    return await navigator.locks.request(LOCK, operation);
  const result = pending.then(operation, operation);
  pending = result.then(
    () => undefined,
    () => undefined,
  );
  return await result;
}

export function hasPersistentSession(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    throw new AccountError("connection");
  }
}

export async function beginPersistentSession(
  token: string,
): Promise<PersistentSession> {
  return exclusive(async () => {
    const session = await startPersistentSession(token);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      await endPersistentSession();
      throw new AccountError("connection");
    }
    return session;
  });
}

export async function renewPersistentLogin(): Promise<PersistentSession> {
  return exclusive(async () => {
    if (!hasPersistentSession()) throw new AccountError("invalid_token");
    return renewPersistentSession();
  });
}

export async function endPersistentLogin(): Promise<void> {
  return exclusive(async () => {
    if (hasPersistentSession()) await endPersistentSession();
    forgetPersistentSession();
  });
}

export function forgetPersistentSession(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    throw new AccountError("connection");
  }
}
