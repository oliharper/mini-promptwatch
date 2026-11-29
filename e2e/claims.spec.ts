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

  await page.getByText(/^Confirmed: /).click({ timeout: 20_000 });
  await page.getByText(/^Inconclusive: /).click();
  const claim = (text: string) => page.getByRole("row").filter({ hasText: text });
  await expect(claim("Peec AI tracks sentiment.").getByRole("cell")).toHaveText([
    /^Peec AI tracks sentiment\./,
    "1 of 1",
    "0 of 1",
  ]);
  const proPrice = claim("Peec AI's Pro plan costs $245 per month.");
  await expect(proPrice.getByRole("cell")).toHaveText([/^Peec AI's Pro plan/, "0 of 1", "1 of 1"]);

  await proPrice.getByText("Peec AI's Pro plan costs $245 per month.").click();
  await expect(proPrice.getByRole("blockquote")).toHaveText(
    "**$245/month** (Pro: 150 prompts, 3 models)",
  );
  await expect(proPrice.getByText("Gemini 4 Hydrogen · What are the best tools")).toBeVisible();
});
