import { expect, test } from "@playwright/test";

test("a run checks its claims against the pages, with an outcome per claim, quotes to check, brand pages that disagree, accuracy per model and the cost of its model calls", async ({
  page,
}) => {
  await page.goto("/projects/new");
  await page.getByLabel("Brand name").fill("Peec AI");
  await page.getByLabel("Website").fill("peec.ai");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New question").fill("How much does Peec AI cost?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Run prompts" }).click();

  const conflicting = page.getByRole("table", { name: "Conflicting claims" });
  const perplexity = conflicting
    .getByRole("row")
    .filter({ hasText: "Peec AI offers Perplexity only through add-ons or Enterprise tiers." });
  await perplexity.getByText("Peec AI offers Perplexity only").click({ timeout: 30_000 });
  const instructionsPage = perplexity
    .getByRole("listitem")
    .filter({ hasText: /^Contradicts · AI Instructions for Peec AI/ });
  await expect(instructionsPage).toContainText("Contradicts: «All tiers cover ChatGPT");

  await expect(page.getByRole("row", { name: /^All models/ }).getByRole("cell")).toHaveText([
    /^\d+ of \d+ confirmed · \d+%$/,
    /^\d+$/,
    /^\d+$/,
  ]);

  await expect(page.getByRole("table", { name: "Cost" }).getByRole("rowheader")).toHaveText([
    "Answers",
    "Reading claims",
    "Grouping claims",
    "Picking pages",
    "Checking pages",
    "Total",
  ]);
  await expect(page.getByRole("row", { name: /^Total/ })).toContainText("$0.0000");

  const flag = page
    .getByRole("listitem")
    .filter({ hasText: /^Pages disagree/ })
    .first();
  await expect(flag).toContainText("Peec AI's Starter plan includes 3 AI models.");
  await expect(flag).toContainText(
    "Contradicts: «All tiers cover ChatGPT, Google AI Overviews, Google AI Mode, Bing AI Mode, Perplexity, and Gemini by default.»",
  );

  await instructionsPage.getByRole("link", { name: "Check" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Peec AI offers Perplexity only through add-ons or Enterprise tiers.",
  );
  await expect(page.getByRole("region", { name: "Page text" }).locator("mark")).toHaveText(
    /^All tiers cover ChatGPT/,
  );
  await expect(page.getByRole("link", { name: "https://peec.ai/ai-instructions" })).toBeVisible();
});
