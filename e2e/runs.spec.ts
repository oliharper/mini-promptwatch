import { expect, test } from "@playwright/test";

// The stack runs fake models (see playwright.config.ts), so a run costs nothing.
test("a run answers every prompt with both models, and running again keeps the first run", async ({
  page,
}) => {
  await page.goto("/projects/new");
  await page.getByLabel("Brand name").fill(`Acme ${crypto.randomUUID().slice(0, 8)}`);
  await page.getByLabel("Website").fill("acme.example");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New question").fill("What is the best CRM for a startup?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(1);

  await page.getByRole("button", { name: "Run prompts" }).click();
  await expect(
    page.getByRole("heading", { name: "What is the best CRM for a startup?" }),
  ).toBeVisible();

  // The worker answers in its own container; the page refreshes until both answers are in.
  for (const model of ["GPT-6.2 Sol", "Gemini 4 Hydrogen"]) {
    const answer = page.getByRole("article", { name: model });
    await expect(answer.getByText("Answered by fake")).toBeVisible();
    await expect(answer.getByRole("link", { name: "https://example.com/" })).toBeVisible();
  }

  await page.getByRole("link", { name: "Back to the project" }).click();
  await page.getByRole("button", { name: "Run prompts" }).click();
  await page.getByRole("link", { name: "Back to the project" }).click();
  await expect(page.getByRole("link", { name: /UTC$/ })).toHaveCount(2);
});
