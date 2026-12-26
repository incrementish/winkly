import { expect, test } from "@playwright/test";

test("the default app opens signed out and its pages share navigation @smoke", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Terms of use" })).toHaveCount(
    0,
  );
  await page.getByRole("link", { name: "Terms of use" }).click();
  await expect(page).toHaveURL("/terms");
  await expect(
    page.getByRole("heading", { name: "Terms of use" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "How it is built" }).click();
  await expect(page).toHaveURL("/about");
  await expect(
    page.getByRole("heading", { name: "How Winkly is built" }),
  ).toBeVisible();
});
