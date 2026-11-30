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
  await expect(page.getByRole("status")).toHaveText("Done", { timeout: 30_000 });

  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText(/\d+ of \d+ statements confirmed/);
  await expect(page.getByText(/1 of \d+ pages could not be read or checked/)).toBeVisible();
  await expect(page.getByRole("listitem", { name: "GPT-6.2 Sol" })).toContainText(
    /\d+ confirmed · \d+ inconclusive · \d+ conflicting, of \d+ statements/,
  );

  const saysNo = page.getByRole("region", { name: "Says no" });
  const flag = page
    .getByRole("region", { name: "Needs update" })
    .getByRole("article")
    .filter({ has: saysNo.filter({ hasText: "peec.ai/ai-instructions" }) });
  await expect(flag.getByRole("region", { name: "Says no" })).toContainText(
    "“All tiers cover ChatGPT",
  );
  await expect(flag.getByRole("region", { name: "Says yes" })).toContainText("peec.ai/pricing");

  await page.getByRole("link", { name: /^Sources/ }).click();
  await expect(page.getByRole("table", { name: "Cost" }).getByRole("rowheader")).toHaveText([
    "Answers",
    "Reading claims",
    "Grouping claims",
    "Picking pages",
    "Checking pages",
    "Total",
  ]);
  await expect(page.getByRole("row", { name: /^Total/ })).toContainText("$0.0000");

  await page
    .getByRole("navigation", { name: "Run" })
    .getByRole("link", { name: /^Claims/ })
    .click();
  await page.getByRole("link", { name: /^Conflicting/ }).click();
  await expect(page.getByRole("table", { name: "Conflicting claims" })).toBeVisible();
  await page
    .getByRole("row")
    .filter({ hasText: "Peec AI offers Perplexity only through add-ons or Enterprise tiers." })
    .getByRole("link", { name: "Details →" })
    .click();
  await expect(page.getByRole("region", { name: "Verdict" })).toContainText(
    "Peec AI's site contradicts this.",
  );
  const instructionsPage = page
    .getByRole("region", { name: "Peec AI's site" })
    .getByRole("link", { name: /peec\.ai\/ai-instructions/ });
  await expect(instructionsPage).toContainText("Contradicts");
  await expect(instructionsPage).toContainText("“All tiers cover ChatGPT");

  await instructionsPage.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Peec AI offers Perplexity only through add-ons or Enterprise tiers.",
  );
  await expect(page.getByRole("region", { name: "Page text" }).locator("mark")).toHaveText(
    /^All tiers cover ChatGPT/,
  );
  await expect(page.getByRole("link", { name: "https://peec.ai/ai-instructions" })).toBeVisible();
});
