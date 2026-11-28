import { expect, test } from "@playwright/test";

// The database outlives test runs, so every test creates its own uniquely named project.
const uniqueBrand = () => `Acme ${crypto.randomUUID().slice(0, 8)}`;

test("a project is created and its prompts are added, edited and deleted", async ({ page }) => {
  const brand = uniqueBrand();
  await page.goto("/");
  await page.getByRole("link", { name: "New project" }).click();
  await page.getByLabel("Brand name").fill(brand);
  await page.getByLabel("Website").fill("acme.example");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { name: brand })).toBeVisible();
  await expect(page.getByRole("link", { name: "https://acme.example" })).toBeVisible();

  const newQuestion = page.getByLabel("New question");
  await newQuestion.fill("What is the best CRM for a startup?");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(newQuestion).toHaveValue("");
  await newQuestion.fill("How much does Acme cost?");
  await page.getByRole("button", { name: "Add" }).click();

  const questions = page.getByLabel("Question", { exact: true });
  await expect(questions).toHaveCount(2);
  await questions.nth(1).fill("What does Acme cost per month?");
  await page.getByRole("button", { name: "Save" }).nth(1).click();
  await page.getByRole("button", { name: "Delete" }).nth(0).click();
  await expect(questions).toHaveCount(1);

  // Reloading shows what was saved, not what the browser still holds.
  await page.reload();
  await expect(questions).toHaveCount(1);
  await expect(questions.first()).toHaveValue("What does Acme cost per month?");

  await page.getByRole("link", { name: "All projects" }).click();
  await expect(page.getByRole("link", { name: brand })).toBeVisible();
});

test("invalid input is rejected with a message and the typed values stay", async ({ page }) => {
  await page.goto("/projects/new");
  // Spaces pass the browser's "required" check, so the server's validation answers.
  await page.getByLabel("Brand name").fill("   ");
  await page.getByLabel("Website").fill("not a website");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByText("Enter the brand name")).toBeVisible();
  await expect(page.getByText("Enter a website address")).toBeVisible();
  await expect(page.getByLabel("Website")).toHaveValue("not a website");

  await page.getByLabel("Brand name").fill(uniqueBrand());
  await page.getByLabel("Website").fill("acme.example");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New question").fill("   ");
  await page.getByRole("button", { name: "Add" }).click();

  await expect(page.getByText("Enter a question")).toBeVisible();
  await expect(page.getByLabel("Question", { exact: true })).toHaveCount(0);
});
