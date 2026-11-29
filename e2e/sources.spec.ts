import { expect, test } from "@playwright/test";

const untilAllPagesRead = { timeout: 15_000 };

test("a run reads the brand's pages picked for its claims and the pages its answers cite, and says which could not be read", async ({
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

  const brandSite = page.getByRole("region", { name: "On Peec AI's site" });
  await expect(brandSite.getByRole("heading")).toHaveText(
    "On Peec AI's site: 15 of 15 read",
    untilAllPagesRead,
  );
  await expect(
    brandSite.getByRole("listitem").filter({ hasText: /^https:\/\/peec\.ai\/pricing ·/ }),
  ).toContainText("Pricing for Peec AI");

  const otherSites = page.getByRole("region", { name: "On other sites" });
  await expect(otherSites.getByRole("heading")).toHaveText(
    "On other sites: 30 of 31 read",
    untilAllPagesRead,
  );
  await expect(otherSites.getByRole("listitem").filter({ hasText: ".pdf" })).toContainText(
    "Not read: Not a web page: application/pdf",
  );
});
