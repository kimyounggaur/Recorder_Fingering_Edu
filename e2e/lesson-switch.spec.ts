import { expect, test } from "@playwright/test";
import { chooseNote, waitForLesson } from "./teacher-helpers";

test("3D opens at home and the current soprano note follows both switches", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const sol = page.locator('#rc-keys [data-note="g4"]');
  await expect(sol).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#rc-ko")).toHaveText("솔");
  const open2D = page.getByRole("link", { name: /2D 운지법/ });
  await expect(open2D).toBeVisible();
  await open2D.click();
  await expect(page).toHaveURL(/\/2d(?:\?|$)/);
  await waitForLesson(page);
  await expect(page.getByTestId("recorder-scene")).toHaveAttribute("data-note", "sol");

  await page.getByRole("radio", { name: /독일식/ }).check();
  await chooseNote(page, 4);
  await expect(page.getByTestId("recorder-scene")).toHaveAttribute("data-note", "fa");
  const open3D = page.getByRole("link", { name: /3D 교실/ });
  await expect(open3D).toBeVisible();
  await open3D.click();
  await expect(page).toHaveURL(url => url.pathname === "/");
  await expect(page.locator("#rc-system")).toHaveValue("german");
  await expect(page.locator('#rc-keys [data-note="f4"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#rc-ko")).toHaveText("파");
});

test("a shared solfege link still opens the original 2D lesson", async ({ page }) => {
  await page.goto("/?note=fa&bank=low");
  await waitForLesson(page);
  await expect(page.getByTestId("recorder-scene")).toHaveAttribute("data-note", "fa");
});

test("a bass selection survives a visit to the soprano-only 2D lesson", async ({ page }) => {
  await page.goto("/?instrument=bass&note=a3");
  await expect(page.locator("#rc-instrument-name")).toHaveText("베이스");
  await page.getByRole("link", { name: "2D 운지법" }).click();
  await waitForLesson(page);
  await page.getByRole("link", { name: "3D 교실" }).click();
  await expect(page.locator("#rc-instrument-name")).toHaveText("베이스");
  await expect(page.locator('#rc-keys [data-note="a3"]')).toHaveAttribute("aria-pressed", "true");
});
