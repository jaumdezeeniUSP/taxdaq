import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

// Open every info button on every page, in both languages and two widths.
const host = process.env.HOST || "http://localhost:19348";
const out = process.env.HOST ? "work/published" : "work/preview";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const paths = [
  ["/countries/brazil", 4],
  ["/countries/united-states", 4],
  ["/countries/denmark", 4],
  ["/debt?country=BR", 2],
  ["/my-taxes/brazil", 5],
  ["/my-taxes/canada", 5],
  ["/hidden-tax/brazil", 2],
  ["/spending/brazil", 2],
  ["/spending/united-states", 2],
  ["/countries", 5],
  ["/efficiency?country=BR", 1],
  ["/public-outcomes?country=BR", 3],
  ["/installments", 3],
];
async function visit([path, least], lang, width) {
  const page = await browser.newPage({
    locale: lang === "en" ? "en-US" : "pt-BR",
    viewport: { width, height: 900 },
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(host + (lang === "en" ? "" : "/pt-br") + path);
  await page.waitForTimeout(250);
  const name = [path, lang, width].join(" ");
  const dialog = page.locator("dialog.explain[open]");
  assert.equal(await dialog.count(), 0, name + ": closed on arrival");
  // Rows on the clock keep their button inside the expanded details.
  const rows = page.locator(".board button.quote");
  const seen = new Set();
  async function check() {
    for (const button of await page.locator("main button.sal-info").all()) {
      const label = await button.getAttribute("aria-label");
      if (seen.has(label)) continue;
      seen.add(label);
      assert.match(label, lang === "en" ? /^How we/ : /^Como calculamos/);
      await button.click();
      await dialog.waitFor();
      const text = await dialog.innerText();
      assert.doesNotMatch(text, /NaN|undefined|Infinity|null/, name + label);
      assert.ok(text.length > 120, name + ": " + label);
      assert.ok(
        await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth),
        name + ": dialog overflows · " + label,
      );
      if (/Stolen|desviado|National debt|Dívida pública/.test(label))
        await page.screenshot({
          path:
            out +
            "/explain-" +
            path.replace(/\W+/g, "-") +
            lang +
            "-" +
            width +
            ".png",
        });
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.equal(
        await page.evaluate(() =>
          document.activeElement.getAttribute("aria-label"),
        ),
        label,
        name + ": focus returns",
      );
    }
  }
  await check();
  for (let i = 0; i < (await rows.count()); i++) {
    await rows.nth(i).click();
    await check();
  }
  assert.ok(seen.size >= least, name + ": " + seen.size + " buttons");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    name + ": page overflows",
  );
  assert.deepEqual(errors, [], name);
  await page.close();
  return seen.size;
}
try {
  let total = 0;
  const jobs = paths.flatMap((path) =>
    ["en", "pt-br"].flatMap((lang) =>
      [1360, 375].map((width) => [path, lang, width]),
    ),
  );
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) {
        const opened = await visit(...jobs.shift());
        total += opened;
      }
    }),
  );
  console.log(total + " explanations opened and closed at", host);
} finally {
  await browser.close();
}
