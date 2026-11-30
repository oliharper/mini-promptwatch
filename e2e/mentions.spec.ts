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

  const visibility = (name: string) =>
    page
      .getByRole("table", { name: "Visibility", exact: true })
      .getByRole("row", { name })
      .getByRole("cell");
  await expect(visibility("Surfer SEO")).toHaveText(["0% · 0 of 1", "0% · 0 of 1"]);
  await expect(visibility("Otterly.AI")).toHaveText(["100% · 1 of 1", "100% · 1 of 1"]);
  const byPrompt = page
    .getByRole("table", { name: "Visibility by prompt" })
    .getByRole("row", { name: /How do I track my brand in ChatGPT\?/ })
    .getByRole("cell");
  await expect(byPrompt).toHaveText([
    "How do I track my brand in ChatGPT?",
    "Not namedOtterly.AI, Peec AI",
    "Not namedOtterly.AI, Peec AI",
  ]);
  const runPage = page.url();

  await page
    .getByRole("navigation", { name: "Run" })
    .getByRole("link", { name: /^Answers/ })
    .click();
  const answer = (model: string) => page.getByRole("row").filter({ hasText: model });
  await expect(answer("GPT-6.2 Sol").getByRole("cell").nth(0)).toHaveText("Not named");
  await expect(answer("GPT-6.2 Sol").getByRole("cell").nth(3)).toHaveText("Otterly.AI, Peec AI");
  await answer("GPT-6.2 Sol").locator("summary").click();
  await expect(answer("GPT-6.2 Sol").getByText("Answered by fake")).toBeVisible();
  await expect(answer("GPT-6.2 Sol").getByRole("columnheader", { name: "Tool" })).toBeVisible();
  await expect(answer("GPT-6.2 Sol")).not.toContainText("**");
  await expect(answer("GPT-6.2 Sol").getByRole("link", { name: /peec/ }).first()).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  const save = async (field: string, value: string) => {
    const saved = page.waitForResponse((response) => response.request().method() === "POST");
    await page.getByRole("textbox", { name: field }).fill(value);
    await page.getByRole("textbox", { name: field }).press("Enter");
    await saved;
  };
  await save("Competitors", "Profound");
  await save("Other names", "Surfer");

  await page.goto(runPage);
  await expect(visibility("Surfer SEO")).toHaveText(["0% · 0 of 1", "100% · 1 of 1"]);
  await expect(visibility("Profound")).toHaveText(["100% · 1 of 1", "100% · 1 of 1"]);
  await expect(visibility("Otterly.AI")).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Run" })
    .getByRole("link", { name: /^Answers/ })
    .click();
  await expect(answer("Gemini 4 Hydrogen").getByRole("cell").nth(0)).toHaveText("Named");
});
