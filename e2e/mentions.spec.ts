import { expect, test } from "@playwright/test";

test("a run shows how often each model names the brand and its competitors", async ({ page }) => {
  await page.goto("/projects/new");
  await page.getByLabel("Brand name").fill("Promptwatch");
  await page.getByLabel("Website").fill("promptwatch.com");
  await page.getByLabel("Competitors").fill("Otterly.AI, Peec AI, Otterly.AI");
  await page.getByRole("button", { name: "Create project" }).click();
  const competitors = page.getByRole("textbox", { name: "Competitors" });
  await expect(competitors).toHaveValue("Otterly.AI, Peec AI");
  await page.getByLabel("New question").fill("How do I track my brand in ChatGPT?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Run prompts" }).click();

  const row = (name: string) => page.getByRole("row", { name });
  await expect(row("Promptwatch")).toHaveText("Promptwatch0 of 1 · 0%0 of 1 · 0%");
  await expect(row("Otterly.AI")).toHaveText("Otterly.AI1 of 1 · 100%1 of 1 · 100%");
  const answer = page.getByRole("article", { name: "GPT-6.2 Sol" });
  await expect(answer.getByText("Promptwatch not named")).toBeVisible();
  await expect(answer.getByText("Competitors named: Otterly.AI, Peec AI")).toBeVisible();

  const runPage = page.url();
  await page.getByRole("link", { name: "Back to the project" }).click();
  await competitors.fill("Profound");
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await competitors.press("Enter");
  await saved;
  await page.goto(runPage);
  await expect(row("Profound")).toHaveText("Profound1 of 1 · 100%1 of 1 · 100%");
  await expect(row("Otterly.AI")).toHaveCount(0);
});

test("adding another name of the brand counts the answers that use only that name, in past runs too", async ({
  page,
}) => {
  await page.goto("/projects/new");
  await page.getByLabel("Brand name").fill("Surfer SEO");
  await page.getByLabel("Website").fill("surferseo.com");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New question").fill("How do I track my brand in ChatGPT?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Run prompts" }).click();

  const row = page.getByRole("row", { name: "Surfer SEO" });
  await expect(row).toHaveText("Surfer SEO0 of 1 · 0%0 of 1 · 0%");

  const runPage = page.url();
  await page.getByRole("link", { name: "Back to the project" }).click();
  const otherNames = page.getByRole("textbox", { name: "Other names" });
  await otherNames.fill("Surfer, Surfer");
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await otherNames.press("Enter");
  await saved;
  await page.reload();
  await expect(otherNames).toHaveValue("Surfer");

  await page.goto(runPage);
  await expect(row).toHaveText("Surfer SEO0 of 1 · 0%1 of 1 · 100%");
  const answer = page.getByRole("article", { name: "Gemini 4 Hydrogen" });
  await expect(answer.getByText("Surfer SEO named")).toBeVisible();
});
