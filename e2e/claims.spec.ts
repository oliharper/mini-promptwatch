import { expect, test } from "@playwright/test";

test("a run lists the facts the answers state about the brand, with counts per model and quotes", async ({
  page,
}) => {
  await page.goto("/projects/new");
  await page.getByLabel("Brand name").fill("Peec AI");
  await page.getByLabel("Website").fill("peec.ai");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New question").fill("What are the best tools to track my brand in AI?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Run prompts" }).click();
  await page
    .getByRole("navigation", { name: "Run" })
    .getByRole("link", { name: /^Claims/ })
    .click();

  const claim = (text: string) => page.getByRole("row").filter({ hasText: text });
  const sentiment = claim("Peec AI tracks sentiment.").getByRole("cell");
  await expect(sentiment.nth(2)).toHaveText("1 of 1", { timeout: 20_000 });
  await expect(sentiment.nth(3)).toHaveText("0 of 1");
  const proPrice = claim("Peec AI's Pro plan costs $245 per month.");
  await expect(proPrice.getByRole("cell").nth(2)).toHaveText("0 of 1");
  await expect(proPrice.getByRole("cell").nth(3)).toHaveText("1 of 1");

  await proPrice.getByText("Peec AI's Pro plan costs $245 per month.").click();
  const statement = proPrice.getByRole("listitem");
  await expect(statement).toContainText("Gemini 4 Hydrogen");
  await expect(statement).toContainText("**$245/month** (Pro: 150 prompts, 3 models)");
  await expect(statement).toContainText("What are the best tools");
});
