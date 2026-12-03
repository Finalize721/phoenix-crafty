import { readFile } from "node:fs/promises";
import { expect, test } from "./helpers/fixtures";

test.use({ locale: "en-US" });

test("Crafty header aligns appearance controls and device locator lives in settings", async ({
  page,
  bluetoothDevice,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await bluetoothDevice("CRAFTY");
  await page.goto("/");
  await page.getByRole("button", { name: /^connect device$/i }).click();
  await page.waitForURL(/crafty/);
  const header = page.locator("header");
  const first = header.locator(":scope > div").nth(0);
  const second = header.locator(":scope > div").nth(1);
  await expect(first.getByRole("button", { name: "Keep screen awake" })).toBeVisible();
  await expect(first.getByRole("img", { name: /Battery: 80 %/ })).toBeVisible();
  await expect(second.getByRole("button", { name: "Customize appearance" })).toBeVisible();
  const darkMode = first.getByRole("button", { name: "Dark Mode" });
  await expect(darkMode).toBeVisible();
  const battery = await first.getByRole("img", { name: /Battery: 80 %/ }).boundingBox();
  const theme = await darkMode.boundingBox();
  const bluetooth = await first.locator(":scope > div").first().boundingBox();
  const palette = await second.getByRole("button", { name: "Customize appearance" }).boundingBox();
  expect(theme!.x).toBeGreaterThanOrEqual(battery!.x + battery!.width);
  expect(Math.abs(palette!.x - bluetooth!.x)).toBeLessThan(2);
  expect(palette!.y).toBeGreaterThan(bluetooth!.y);
  await expect(second.getByRole("button", { name: "Notify at 99% battery" })).toBeVisible();
  await expect(second.getByRole("button", { name: "Disconnect" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Source code" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Find My Device" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const findDevice = page.getByRole("button", { name: "Find My Device" });
  await expect(findDevice).toBeVisible();
  await expect(findDevice).toBeEnabled();
  await expect(page.locator("main").getByRole("button").first()).toHaveAccessibleName("Find My Device");
  await expect(page.getByRole("link", { name: "Source code" })).toHaveAttribute(
    "href", "https://github.com/Finalize721/phoenix-crafty"
  );
});

test("manual charging estimate replaces only the gauge and heating restores the temperature gauge", async ({
  page,
  bluetoothDevice,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await bluetoothDevice("CRAFTY");
  await page.addInitScript(() => {
    const start = Date.now() - 3_600_000;
    const history = [80, 85, 90, 95, 99].map((level) => ({
      level,
      time: start + (level - 80) * 60_000,
      sessionId: "historical-run",
      origin: "notification",
      continuousSincePrevious: true,
      heaterActive: false,
    }));
    localStorage.setItem("craftyChargingHistory:mock-crafty", JSON.stringify(history));
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^connect device$/i }).click();
  await page.waitForURL(/crafty/);
  const gauge = page.getByTestId("crafty-charging-gauge");
  const showEstimate = page.getByRole("button", { name: "Show charging estimate" });
  await expect(showEstimate).toBeVisible();
  await expect(gauge).toHaveCount(0);
  await showEstimate.click();
  await expect(gauge).toBeVisible();
  await expect(gauge).toContainText("Historical charging estimate");
  await expect(gauge).toContainText("Estimated time remaining");
  await expect(gauge).toContainText("180 °C");
  await expect(gauge).toContainText(/19 min/);
  await page.getByRole("link", { name: "History", exact: true }).click();
  await expect(gauge).toHaveCount(0);
  await page.getByRole("link", { name: "Control", exact: true }).click();
  await expect(gauge).toBeVisible();
  await page.getByRole("button", { name: "Hide charging estimate" }).click();
  await expect(gauge).toHaveCount(0);
  await showEstimate.click();
  await expect(gauge).toBeVisible();
  await page.getByRole("button", { name: /^Heater/ }).click();
  await expect(gauge).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toBeVisible();
});

test.describe("German locale", () => {
  test.use({ locale: "de-DE" });

  test("appearance controls use German translations", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await page.getByRole("button", { name: "Atmosphäre anpassen" }).click();
    await expect(page.locator(".palette-popover")).toContainText("Grundfarbe");
    await expect(page.getByRole("button", { name: "Preset-Farben wiederherstellen" })).toBeVisible();
    await expect(page.locator(".palette-popover")).not.toContainText("Base color");
  });
});

test.describe("Android remembered-device startup", () => {
  test.use({
    userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  });

  test("waits for a tap and connects without reopening the chooser", async ({ page, bluetoothDevice }) => {
    await page.addInitScript(() => localStorage.setItem("lastBluetoothDevice", JSON.stringify({
      id: "mock-crafty",
      name: "STORZ&BICKEL",
      type: "CRAFTY",
    })));
    await bluetoothDevice("CRAFTY", { remembered: true, advertises: true });
    await page.goto("/");
    const connect = page.getByRole("button", { name: /Connect Crafty/ });
    await expect(connect).toContainText("In range");
    await expect(connect).toBeVisible();
    expect(await page.evaluate(() => (navigator as unknown as {
      bluetooth: import("./helpers/bluetooth-mock").MockBluetooth;
    }).bluetooth._currentDevice?.gatt?.connected)).toBe(false);
    await connect.click();
    await page.waitForURL(/crafty/);
    expect(await page.evaluate(() => (navigator as unknown as {
      bluetooth: import("./helpers/bluetooth-mock").MockBluetooth;
    }).bluetooth._requestDeviceCalls)).toBe(0);
  });
});

test("stored sessions from all devices survive reselecting a device and changing the display period", async ({ page, bluetoothDevice }) => {
  await bluetoothDevice("CRAFTY");
  await page.goto("/");
  await page.evaluate(async () => {
    localStorage.setItem("historyRetentionDays", "1");
    localStorage.setItem("showAllSessions", "false");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("VolcanoWorkflowDB", 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("keyValueStore"))
          request.result.createObjectStore("keyValueStore");
      };
    });
    const base = { durationSeconds: 180, maxTarget: 185, peakTemp: 186, heatUpSeconds: 40, pumpCycles: 0, samples: [[0, 25], [180, 185]] };
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("keyValueStore", "readwrite");
      transaction.objectStore("keyValueStore").put([
        { ...base, id: "recent-crafty", device: "Crafty+", startedAt: Date.now() - 60000 },
        { ...base, id: "older-venty", device: "Venty", startedAt: Date.now() - 40 * 86400000 },
      ], "sessionHistory");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
  await page.reload();
  await page.getByRole("button", { name: /^connect device$/i }).click();
  await page.waitForURL(/crafty/);
  await page.getByRole("link", { name: "History", exact: true }).click();
  await expect(page.locator("main li")).toHaveCount(1);
  await page.getByRole("button", { name: "Show all stored sessions" }).click();
  await expect(page.locator("main li")).toHaveCount(2);
  await expect(page.locator("main li").filter({ hasText: "Venty" })).toBeVisible();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Disconnect", exact: true }).click();
  await page.waitForURL(/connect/);
  // Simulate a fresh chooser selection instead of relying on remembered permission.
  await page.getByRole("button", { name: /^(Connect device|Search for device|Choose another device)$/i }).click();
  await page.waitForURL(/crafty/);
  await page.getByRole("link", { name: "History", exact: true }).click();
  await expect(page.locator("main li")).toHaveCount(2);
  await page.getByRole("button", { name: "History actions" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Back up all sessions (JSON)" }).click();
  expect((await download).suggestedFilename()).toMatch(/^sessions_backup_.*\.json$/);
});

test("large history stays paginated and full exports include every session", async ({ page, bluetoothDevice }) => {
  await bluetoothDevice("CRAFTY");
  await page.goto("/");
  await page.evaluate(async () => {
    localStorage.setItem("showAllSessions", "true");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("VolcanoWorkflowDB", 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("keyValueStore"))
          request.result.createObjectStore("keyValueStore");
      };
    });
    const records = Array.from({ length: 301 }, (_, i) => ({
      id: String(i), device: i === 300 ? "Oldest device" : "Crafty+",
      startedAt: Date.now() - (i + 1) * 86400000,
      durationSeconds: 180, maxTarget: 185, peakTemp: 186,
      heatUpSeconds: 40, pumpCycles: 0, samples: [[0, 25], [180, 185]],
    }));
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("keyValueStore", "readwrite");
      tx.objectStore("keyValueStore").put(records, "sessionHistory");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.getByRole("button", { name: /^connect device$/i }).click();
  await page.waitForURL(/crafty/);
  await page.getByRole("link", { name: "History", exact: true }).click();
  await expect(page.locator("main li")).toHaveCount(100);
  await expect(page.getByText("301", { exact: true })).toBeVisible();
  const older = page.getByRole("button", { name: "Older", exact: true });
  for (let i = 0; i < 3; i++) await older.click();
  await expect(page.getByText("Page 4 of 4")).toBeVisible();
  await expect(page.locator("main li")).toHaveCount(1);
  await expect(page.locator("main li").first()).toContainText("Oldest device");
  await expect(older).toBeDisabled();
  await page.getByRole("button", { name: "History actions" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Back up all sessions (JSON)" }).click();
  const file = await (await downloading).path();
  expect(JSON.parse(await readFile(file!, "utf8")).sessions).toHaveLength(301);
});
