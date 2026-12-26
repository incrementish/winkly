import {
  AccountError,
  parseAccountSession,
  type AccountSession,
  type PasswordClaim,
} from "../../legacy/api";
import { HANDSHAKE_ERRORS } from "../../legacy/chat/reconnect";
import { randomPicture } from "../../legacy/chat/picture";
import { createSocket } from "../../legacy/chat/socket";
import { isRecord } from "../../legacy/isRecord";

export function claimAccount(
  nickname: string,
  guestHumanToken: string | undefined,
  input: PasswordClaim,
): Promise<AccountSession> {
  return new Promise((resolve, reject) => {
    const socket = createSocket(
      nickname,
      undefined,
      undefined,
      undefined,
      undefined,
      randomPicture(),
      undefined,
      guestHumanToken,
    );
    let settled = false;
    let claiming = false;
    const timer = window.setTimeout(
      () => finish(() => reject(new AccountError("connection"))),
      20_000,
    );
    function finish(done: () => void) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      socket.disconnect();
      done();
    }
    socket.on("connect_error", (error: Error) => {
      const code = HANDSHAKE_ERRORS.has(error.message)
        ? error.message
        : "connection";
      finish(() => reject(new AccountError(code)));
    });
    socket.on("disconnect", () =>
      finish(() => reject(new AccountError("connection"))),
    );
    socket.on("session", () => {
      if (settled || claiming) return;
      claiming = true;
      socket.emit("account:claim", input, (reply: unknown) => {
        if (!isRecord(reply) || reply.ok !== true) {
          const code =
            isRecord(reply) && typeof reply.error === "string"
              ? reply.error === "rate_limited"
                ? "too_many_attempts"
                : reply.error
              : "connection";
          finish(() => reject(new AccountError(code)));
          return;
        }
        try {
          const account = parseAccountSession(reply.account);
          finish(() => resolve(account));
        } catch (error) {
          finish(() => reject(error));
        }
      });
    });
  });
}
