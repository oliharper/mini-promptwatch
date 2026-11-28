import { expect, test } from "@playwright/test";

test("a test job goes from the app through the queue to the worker", async ({ page }) => {
  await page.goto("/");
  // While the page streams in, React keeps a hidden copy of the counts for a moment.
  const sent = page.getByTestId("sent").filter({ visible: true });
  const processed = page.getByTestId("processed").filter({ visible: true });
  const sentBefore = Number(await sent.textContent());

  await page.getByRole("button", { name: "Send test job" }).click();
  await expect(sent).toHaveText(String(sentBefore + 1));

  // The worker runs in its own container, so the result shows up a moment later.
  await expect(async () => {
    await page.reload();
    await expect(processed).toHaveText(String(sentBefore + 1), { timeout: 1_000 });
  }).toPass();
});
