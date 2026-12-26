import { expect, type Locator, type Page } from "@playwright/test";
import type { Account } from "../legacy/account";
import type { SavedSession } from "../legacy/session";
import {
  memberReplySchema,
  type MemberCommand,
} from "../../../shared/memberProtocol.mjs";
import { CHAT_SERVER_URL } from "./constants";

export function personRow(list: Locator, nickname: string) {
  return list.getByTestId("person-row").filter({
    has: list.page().getByText(nickname, { exact: true }),
  });
}

export function privateChatButton(page: Page, nickname: string) {
  return personRow(
    page.getByRole("list", { name: "People", exact: true }),
    nickname,
  ).getByTestId("person-message");
}

async function credentials(page: Page) {
  return page.evaluate(() => {
    const session = JSON.parse(
      sessionStorage.getItem("chatter.session") ?? "null",
    ) as SavedSession | null;
    const account = JSON.parse(
      localStorage.getItem("chatter.account") ?? "null",
    ) as Account | null;
    if (!session?.resume)
      throw new Error("Private chat setup requires a connected session");
    return {
      id: session.resume.guestId,
      authorization: account?.token
        ? `Bearer ${account.token}`
        : `Guest ${session.resume.guestId}.${session.resume.secret}`,
    };
  });
}

async function command(page: Page, authorization: string, data: MemberCommand) {
  const response = await page.request.post(`${CHAT_SERVER_URL}/members`, {
    headers: { Authorization: authorization },
    data,
  });
  await expect(response).toBeOK();
  return memberReplySchema.parse(await response.json());
}

// Establish consent through the real API when a scenario tests something other than the request UI.
export async function establishContact(sender: Page, recipient: Page) {
  const from = await credentials(sender);
  const to = await credentials(recipient);
  await command(sender, from.authorization, {
    action: "introduction",
    target: to.id,
    text: "E2E message request",
  });
  await command(recipient, to.authorization, {
    action: "accept",
    target: from.id,
  });
}

export async function openPrivateConversation(page: Page, nickname: string) {
  const sidebar = page.getByRole("button", { name: /^(Show|Hide) sidebar/ });
  await expect(sidebar).toBeVisible();
  if ((await sidebar.getAttribute("aria-expanded")) !== "true")
    await sidebar.click();
  await privateChatButton(page, nickname).click();
  await expect(
    page.getByRole("log", {
      name: `Private chat with ${nickname}`,
      exact: true,
    }),
  ).toBeVisible();
}

export async function editProfile(dialog: Locator) {
  const settings = dialog.getByRole("tab", { name: "Settings", exact: true });
  if (await settings.count()) await settings.click();
  await dialog
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
}
