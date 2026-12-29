import { expect, type Locator, type Page } from "@playwright/test";
import type { Account } from "../src/account";
import type { SavedSession } from "../src/session";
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
    page
      .getByRole("complementary", { name: "People in this room" })
      .getByRole("list", { name: "People", exact: true }),
    nickname,
  ).getByTestId("person-message");
}

export async function showPeople(page: Page) {
  const toggle = page.getByRole("button", { name: "Show room members" });
  if (await toggle.isVisible()) await toggle.click();
  const panel = page.getByRole("complementary", {
    name: "People in this room",
  });
  await expect(panel).toBeVisible();
  return panel;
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
  const conversation = page.getByRole("log", {
    name: `Private chat with ${nickname}`,
    exact: true,
  });
  if (await conversation.isVisible()) return;
  const toggle = page.getByRole("button", { name: /^Show sidebar/ });
  if (await toggle.isVisible()) await toggle.click();
  const chat = personRow(
    page.getByRole("complementary", { name: "Chats" }),
    nickname,
  ).getByTestId("person-message");
  if (await chat.isVisible()) {
    await chat.click();
    await expect(conversation).toBeVisible();
    return;
  }
  const hideSidebar = page.getByRole("button", { name: /^Hide sidebar/ });
  if (
    (await page.viewportSize())?.width &&
    page.viewportSize()!.width < 701 &&
    (await hideSidebar.isVisible())
  )
    await hideSidebar.click();
  await showPeople(page);
  await privateChatButton(page, nickname).click();
  await expect(conversation).toBeVisible();
}

export async function editProfile(dialog: Locator) {
  const settings = dialog.getByRole("tab", { name: "Settings", exact: true });
  if (await settings.count()) await settings.click();
  await dialog
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
}
