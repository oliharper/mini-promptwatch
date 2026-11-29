import { expect, test } from "@playwright/test";

test("a run shows how often each model names the brand and its competitors, and edited names count in past runs", async ({
  page,
}) => {
  await page.goto("/projects/new");
  await page.getByLabel("Brand name").fill("Surfer SEO");
  await page.getByLabel("Website").fill("surferseo.com");
  await page.getByLabel("Competitors").fill("Otterly.AI, Peec AI");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New question").fill("How do I track my brand in ChatGPT?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Run prompts" }).click();

  const row = (name: string) => page.getByRole("row", { name });
  await expect(row("Surfer SEO")).toHaveText("Surfer SEO0 of 1 · 0%0 of 1 · 0%");
  await expect(row("Otterly.AI")).toHaveText("Otterly.AI1 of 1 · 100%1 of 1 · 100%");
  const gptAnswer = page.getByRole("article", { name: "GPT-6.2 Sol" });
  await expect(gptAnswer.getByText("Answered by fake")).toBeVisible();
  await expect(gptAnswer.getByRole("link", { name: /peec/ }).first()).toBeVisible();
  await expect(gptAnswer.getByText("Surfer SEO not named")).toBeVisible();
  await expect(gptAnswer.getByText("Competitors named: Otterly.AI, Peec AI")).toBeVisible();

  const runPage = page.url();
  await page.getByRole("link", { name: "Back to the project" }).click();
  const save = async (field: string, value: string) => {
    const saved = page.waitForResponse((response) => response.request().method() === "POST");
    await page.getByRole("textbox", { name: field }).fill(value);
    await page.getByRole("textbox", { name: field }).press("Enter");
    await saved;
  };
  await save("Competitors", "Profound");
  await save("Other names", "Surfer");

  await page.goto(runPage);
  await expect(row("Surfer SEO")).toHaveText("Surfer SEO0 of 1 · 0%1 of 1 · 100%");
  await expect(row("Profound")).toHaveText("Profound1 of 1 · 100%1 of 1 · 100%");
  await expect(row("Otterly.AI")).toHaveCount(0);
  const geminiAnswer = page.getByRole("article", { name: "Gemini 4 Hydrogen" });
  await expect(geminiAnswer.getByText("Surfer SEO named")).toBeVisible();
});
