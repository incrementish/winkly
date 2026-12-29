import {
  memberReplySchema,
  type MemberCommand,
  type MemberReply,
} from "../../../shared/memberProtocol.mjs";
import { CHAT_SERVER_URL } from "./config";

export type MemberRequest = (
  command: MemberCommand,
  signal?: AbortSignal,
) => Promise<MemberReply>;

export async function memberAction(
  token: string,
  command: MemberCommand,
  signal?: AbortSignal,
) {
  const response = await fetch(
    `${CHAT_SERVER_URL}/${command.action === "save-gallery" ? "member-gallery" : "members"}`,
    {
      method: "POST",
      headers: {
        // A guest has no token: what stands in for it is their id and resume secret, as "guest:<id>.<secret>".
        Authorization: token.startsWith("guest:")
          ? `Guest ${token.slice(6)}`
          : `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal,
    },
  );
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
  const reply = memberReplySchema.parse(await response.json());
  if (reply.kind !== "gallery") return reply;
  // Links to stored images are given without the server's address.
  return {
    ...reply,
    images: reply.images.map((image) =>
      image.startsWith("/gallery-images/")
        ? new URL(image, CHAT_SERVER_URL).href
        : image,
    ),
  };
}
