// Drives real browser sessions through the shop so the RUM SDK emits views, actions,
// resources and errors. Each session is a fresh browser context, so a fresh RUM session.
//
//   BASE_URL=http://localhost:3000 SESSIONS=20 node journeys.mjs
import { chromium } from "playwright";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const SESSIONS = Number(process.env.SESSIONS || 10);
const HEADED = process.env.HEADED === "1";

const pause = (page, min = 300, max = 1500) => page.waitForTimeout(min + Math.random() * (max - min));
const chance = (p) => Math.random() < p;

async function addToCart(page, count = 1 + Math.floor(Math.random() * 3)) {
  await page.goto(`${BASE_URL}/`);
  await page.waitForSelector("button[data-product-id]");
  const buttons = await page.$$("button[data-product-id]");
  for (let i = 0; i < count; i++) {
    await buttons[Math.floor(Math.random() * buttons.length)].click();
    await page.waitForResponse((r) => r.url().includes("/api/cart")).catch(() => {});
    await pause(page);
  }
}

const JOURNEYS = {
  async browseAndSearch(page) {
    await page.goto(`${BASE_URL}/`);
    for (const term of ["ball", "bed", "treat"].filter(() => chance(0.7))) {
      await page.fill("#search-input", term);
      await page.click("button[data-dd-action-name=search_submit]");
      await page.waitForResponse((r) => r.url().includes("/api/search")).catch(() => {});
      await pause(page);
    }
  },

  async purchase(page) {
    await addToCart(page);
    await page.click("a[data-dd-action-name=nav_cart]");
    await pause(page);
    await page.click("#begin-checkout");
    await page.waitForURL("**/checkout");
    await pause(page, 800, 2500);

    if (chance(0.15)) {
      // Abandon: back to the cart without paying.
      await page.click("a[data-dd-action-name=back_to_cart]");
      return;
    }

    // Retry up to twice on a decline, like a real shopper.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (chance(0.1)) await page.fill("#card", "4000 0000 0000 0002");
      else await page.fill("#card", "4242 4242 4242 4242");
      await page.click("#pay-button");
      const ok = await page
        .waitForURL("**/order/confirmation", { timeout: 5000 })
        .then(() => true)
        .catch(() => false);
      if (ok) return;
      await pause(page, 1000, 3000);
      if (chance(0.4)) return; // gave up after a decline
    }
  },

  async login(page) {
    await page.goto(`${BASE_URL}/login`);
    await pause(page);
    await page.fill("#password", chance(0.25) ? "meow" : "woof");
    await page.click("button[data-dd-action-name=login_submit]");
    const ok = await page
      .waitForURL("**/account", { timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    if (!ok) {
      await pause(page);
      await page.fill("#password", "woof");
      await page.click("button[data-dd-action-name=login_submit]");
      await page.waitForURL("**/account", { timeout: 4000 }).catch(() => {});
    }
  },
};

const WEIGHTS = [
  ["purchase", 0.5],
  ["browseAndSearch", 0.3],
  ["login", 0.2],
];
const pickJourney = () => {
  let r = Math.random();
  for (const [name, w] of WEIGHTS) if ((r -= w) <= 0) return name;
  return WEIGHTS[0][0];
};

const browser = await chromium.launch({ headless: !HEADED });
const tally = {};
for (let i = 1; i <= SESSIONS; i++) {
  const name = pickJourney();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  try {
    await JOURNEYS[name](page);
    tally[name] = (tally[name] || 0) + 1;
    console.log(`[${i}/${SESSIONS}] ${name} ✓`);
  } catch (err) {
    console.log(`[${i}/${SESSIONS}] ${name} ✗ ${err.message.split("\n")[0]}`);
  } finally {
    // Navigate away so the RUM SDK flushes its batch on pagehide before the context closes.
    await page.goto("about:blank").catch(() => {});
    await page.waitForTimeout(500);
    await context.close();
  }
}
await browser.close();
console.log("Done:", tally);
