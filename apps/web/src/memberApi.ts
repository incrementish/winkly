import {
  memberReplySchema,
  type MemberCommand,
} from "../../../shared/memberProtocol.mjs";
import { CHAT_SERVER_URL } from "./config";

export async function memberAction(
  token: string,
  command: MemberCommand,
  signal?: AbortSignal,
) {
  const response = await fetch(`${CHAT_SERVER_URL}/members`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    signal,
  });
  if (!response.ok) {
    const body: unknown = await response.json();
    throw new Error(
      body &&
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "string"
        ? body.error
        : "unavailable",
    );
  }
  return memberReplySchema.parse(await response.json());
}
