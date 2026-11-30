import { expect, test } from "@playwright/test";

const uniqueBrand = () => `Acme ${crypto.randomUUID().slice(0, 8)}`;

test("a project is created and its prompts are added, edited and deleted", async ({ page }) => {
  const brand = uniqueBrand();
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "New project" }).click();
  await page.getByLabel("Brand name").fill(brand);
  await page.getByLabel("Other names").fill("Acme, Acme");
  await page.getByLabel("Website").fill("acme.example");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { name: brand })).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("textbox", { name: "Other names" })).toHaveValue("Acme");
  await expect(page.getByRole("link", { name: "https://acme.example" })).toBeVisible();
  await page.getByRole("link", { name: "Prompts" }).click();

  const newQuestion = page.getByLabel("New question");
  await newQuestion.fill("What is the best CRM for a startup?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(newQuestion).toHaveValue("");
  await newQuestion.fill("How much does Acme cost?");
  await page.getByRole("button", { name: "Add" }).click();

  const questions = page.getByLabel("Question", { exact: true });
  await expect(questions).toHaveCount(2);
  await questions.nth(1).fill("What does Acme cost per month?");
  await page.getByRole("listitem").nth(1).getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Delete" }).nth(0).click();
  await expect(questions).toHaveCount(1);

  await page.reload();
  await expect(questions).toHaveCount(1);
  await expect(questions.first()).toHaveValue("What does Acme cost per month?");

  await page.getByRole("link", { name: "All projects" }).click();
  await expect(page.getByRole("link", { name: brand })).toBeVisible();
});

test("invalid input is rejected with a message and the typed values stay", async ({ page }) => {
  await page.goto("/projects/new");
  await page.getByLabel("Website").fill("not a website");
  const tooMany = Array.from({ length: 11 }, (_, index) => `Rival ${index}`).join(", ");
  await page.getByLabel("Competitors").fill(tooMany);
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByText("Enter the brand name")).toBeVisible();
  await expect(page.getByText("Enter a website address")).toBeVisible();
  await expect(page.getByText("Enter at most 10 competitors")).toBeVisible();
  await expect(page.getByLabel("Website")).toHaveValue("not a website");

  await page.getByLabel("Brand name").fill(uniqueBrand());
  await page.getByLabel("Website").fill("acme.example");
  await page.getByLabel("Competitors").fill("");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("button", { name: "Add" }).click();

  await expect(page.getByText("Enter a question")).toBeVisible();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(0);
});
