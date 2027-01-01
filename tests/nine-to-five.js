import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const host = process.env.HOST || "http://localhost:19348";
const out = process.env.HOST ? "work/nine-live" : "work/nine-review";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
const open = async (path, width, options = {}) => {
  const { lang = "en", ...rest } = options;
  const context = await browser.newContext({
    locale: lang === "en" ? "en-US" : "pt-BR",
    viewport: { width, height: width < 740 ? 844 : 900 },
    reducedMotion: "reduce",
    ...rest,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  page.on("pageerror", (error) => errors.push(path + " " + error));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await page.goto(host + (lang === "en" ? "" : "/pt-br") + path);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  return page;
};
const text = (page, selector) => page.locator(selector).first().innerText();
const slider = (page) => page.getByRole("slider");
const now = (page) => slider(page).getAttribute("aria-valuetext");
const agenda = (page) =>
  page
    .locator(".nine-agenda button")
    .evaluateAll((rows) =>
      rows.map((row) => [
        row.dataset.key,
        row.querySelector(".nine-from").textContent,
        parseInt(row.querySelector("em").textContent),
      ]),
    );
// Read the drawing itself, so the picture and the words cannot drift apart.
const drawn = (page, selector) =>
  page
    .locator(selector)
    .evaluateAll((paths) =>
      paths.reduce((n, p) => n + p.getAttribute("d").split("M").length - 1, 0),
    );
const hand = (page) =>
  page.locator(".nine-hand").evaluate((el) => {
    const { a, b } = new DOMMatrix(getComputedStyle(el).transform);
    return Math.round((Math.atan2(b, a) * 180) / Math.PI);
  });

try {
  // Brazil, 2024. The expected order and times are worked out from the shares
  // in data/nine-to-five.json at 4.8 minutes per 1% of GDP.
  let page = await open("/nine-to-five?country=BR", 1280);
  assert.equal(await text(page, "h1"), "Brazil, 9 to 5");
  const sentence = await text(page, ".nine-lead");
  assert.match(sentence, /^If all of the country’s GDP in 2024 were made/);
  assert.doesNotMatch(await text(page, "main"), /works? for the/i);
  assert.match(await text(page, ".nine-digits"), /^12:39\s*pm$/);
  assert.equal(await drawn(page, ".nine-rest"), 480);
  assert.equal(await drawn(page, ".nine-lines path[data-key]"), 219);
  // 12:39 is 109.5 degrees past 9:00, or 19.5 degrees past noon.
  assert.ok(Math.abs((await hand(page)) - 19.5) <= 1);
  assert.deepEqual(await agenda(page), [
    ["pensions", "9:00", 42],
    ["interest", "9:42", 40],
    ["social", "10:22", 37],
    ["other", "10:59", 24],
    ["education", "11:23", 24],
    ["health", "11:47", 24],
    ["safety", "12:11", 17],
    ["economy", "12:28", 11],
  ]);
  assert.match(
    await text(page, '.nine-agenda [data-key="interest"]'),
    /longest of 63 countries/,
  );
  assert.match(await text(page, ".nine-labels"), /Longest first/);
  assert.match(await text(page, ".nine-funds"), /last 30 minutes are the/);
  // The year and the source sit inside the clock.
  const source = page.locator(".nine-source");
  assert.match(await source.innerText(), /2024/);
  assert.match(await source.locator("a").getAttribute("href"), /GFS_COFOG/);
  const [clock, credit] = await Promise.all([
    page.locator(".nine-dial").boundingBox(),
    source.boundingBox(),
  ]);
  assert.ok(
    credit.x > clock.x && credit.y + credit.height < clock.y + clock.height,
  );
  await page.screenshot({ path: out + "/desktop.png", fullPage: true });

  // Pick a function: it opens the day on every clock and in the address.
  await page.locator('.nine-agenda [data-key="education"]').click();
  assert.deepEqual((await agenda(page)).slice(0, 2), [
    ["education", "9:00", 24],
    ["pensions", "9:24", 42],
  ]);
  assert.match(await text(page, ".nine-digits"), /^9:24\s*am$/);
  assert.match(await text(page, ".nine-lead"), /education alone would equal/);
  assert.equal(
    await text(page, ".nine-wall h2"),
    "Where education takes longest",
  );
  assert.equal(new URL(page.url()).searchParams.get("indicator"), "education");
  // Another row slides under the resting mouse. Only the chosen one stays lit.
  await page.waitForTimeout(300);
  const lit = page.locator(".nine-agenda button:not(.nine-off)");
  const keys = (rows) => rows.map((row) => row.dataset.key);
  assert.deepEqual(await lit.evaluateAll(keys), ["education"]);
  await page.locator('.nine-agenda [data-key="health"]').hover();
  assert.deepEqual(await lit.evaluateAll(keys), ["health"]);
  await page.reload();
  assert.equal((await agenda(page))[0][0], "education");
  await page.locator(".nine-wall .switch").getByText("Interest").click();
  const wall = page.locator(".nine-clocks a");
  assert.match(await wall.first().innerText(), /BRA\s+40 min/);
  assert.equal(await wall.first().getAttribute("aria-current"), "page");
  assert.match(await wall.first().getAttribute("aria-label"), /^Brazil, 2024/);
  await page.screenshot({ path: out + "/interest.png", fullPage: true });
  // Eleven countries report no separate pension figure. They stay unranked.
  await page.locator(".nine-wall .switch").getByText("Pensions").click();
  assert.equal(await page.locator(".nine-clocks .nine-none").count(), 11);
  assert.match(await wall.last().getAttribute("aria-label"), /not reported/);
  await page.locator('.nine-agenda [data-key="pensions"]').click();
  assert.match(await text(page, ".nine-digits"), /^12:39/);

  // Keyboard: every minute can be read without a pointer.
  await slider(page).focus();
  await page.keyboard.press("Home");
  assert.match(await now(page), /^9:00 am\. Pensions/);
  await page.keyboard.press("PageUp");
  assert.match(await now(page), /^9:42 am\. Debt interest/);
  await page.keyboard.press("ArrowLeft");
  assert.match(await now(page), /^9:41 am\. Pensions/);
  await page.keyboard.press("End");
  assert.match(await now(page), /^4:59 pm\. Rest of GDP/);
  await page.keyboard.press("Escape");
  assert.match(await text(page, ".nine-digits"), /^12:39/);

  // Mouse: point at 10:00 on the ring, then leave.
  const box = await page.locator(".nine-dial").boundingBox();
  const spot = (minute, radius) => {
    const angle = ((270 + minute / 2) * Math.PI) / 180;
    return [
      box.x + box.width * (0.5 + (radius * Math.sin(angle)) / 784),
      box.y + box.height * (0.5 - (radius * Math.cos(angle)) / 784),
    ];
  };
  await page.mouse.move(...spot(60.5, 260));
  assert.match(await now(page), /^10:00 am\. Debt interest/);
  assert.match(await text(page, ".nine-lead"), /9:42 am to 10:22 am · 8\.3%/);
  await page.mouse.move(5, 5);
  assert.match(await text(page, ".nine-digits"), /^12:39/);

  // A country opens from the wall and keeps the chosen function.
  await page.locator(".nine-wall .switch").getByText("Health").click();
  await page.locator('.nine-clocks a[aria-label^="France"]').click();
  await page.waitForURL("**/nine-to-five?country=FR&indicator=health");
  assert.equal(await text(page, "h1"), "France, 9 to 5");
  assert.match(await text(page, ".nine-source"), /2023/);
  assert.equal((await agenda(page))[0][0], "health");
  await page.context().close();

  // Accounts with something to explain.
  for (const [country, selector, pattern] of [
    ["NO", ".nine-funds", /With other revenue, the money lasts until/],
    ["JP", ".nine-doubt", /37\.2% of GDP, 15 minutes less/],
    ["CN", ".nine-doubt", /33\.0% of GDP, 10 minutes more/],
    ["CA", ".nine-doubt", /adds up to 89% of this total/],
    ["US", ".nine-agenda", /Pensions & social benefits/],
    ["IN", ".nine-missing", /no complete table/],
    ["ZA", ".nine-missing", /40\.5% of GDP.*33\.0%/s],
    ["SG", ".nine-missing", /25\.2% of GDP.*14\.9%/s],
  ]) {
    page = await open(
      "/nine-to-five?indicator=pensions&country=" + country,
      1280,
    );
    assert.match(await text(page, selector), pattern, country);
    assert.doesNotMatch(await text(page, "main"), /NaN|undefined|null/);
    assert.ok((await page.locator(".nine-clocks a").count()) === 63);
    await page.context().close();
  }

  // Where the table was stretched to the total, no place is claimed.
  page = await open("/nine-to-five?country=CA&indicator=health", 1280);
  assert.doesNotMatch(await text(page, ".nine-agenda"), /of 63 countries/);
  assert.match(
    await text(page, '.nine-clocks a[aria-label^="Canada"]'),
    /≈47 min/,
  );
  // Interest comes from the account itself, so nothing about it was stretched.
  await page.locator(".nine-wall .switch").getByText("Interest").click();
  assert.match(
    await text(page, '.nine-clocks a[aria-label^="Canada"]'),
    /CAN\s+17 min/,
  );
  await page.context().close();

  // The hand sweeps from 9:00 once. Reduced motion shows the answer at once.
  page = await open("/nine-to-five?country=BR", 1280, {
    reducedMotion: "no-preference",
  });
  await page.reload({ waitUntil: "commit" });
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    seen.add(await hand(page).catch(() => null));
    await page.waitForTimeout(60);
  }
  seen.delete(null);
  assert.ok(seen.size > 8, "The hand did not sweep: " + [...seen]);
  assert.ok(Math.abs((await hand(page)) - 19.5) <= 1);
  await page.context().close();

  // Touch and a shorter wall on phones.
  page = await open("/nine-to-five?country=BR", 390, {
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const dial = await page.locator(".nine-dial").boundingBox();
  await page.touchscreen.tap(
    dial.x + dial.width * 0.17,
    dial.y + dial.height * 0.42,
  );
  assert.match(await text(page, ".nine-lead"), /Pensions/);
  await page.touchscreen.tap(200, dial.y - 40);
  assert.match(await text(page, ".nine-lead"), /public spending/);
  // A finger sweeps the lines. From the rest of the ring it scrolls the page.
  const touch = await page.context().newCDPSession(page);
  const swipe = async (from, to) => {
    for (let i = 0; i <= 10; i++) {
      const angle =
        ((270 + (from + ((to - from) * i) / 10) / 2) * Math.PI) / 180;
      await touch.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [
          {
            x: dial.x + dial.width * (0.5 + (260 * Math.sin(angle)) / 784),
            y: dial.y + dial.height * (0.5 - (260 * Math.cos(angle)) / 784),
          },
        ],
      });
      await page.waitForTimeout(16);
    }
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  await swipe(40.5, 150.5);
  assert.match(await now(page), /^11:30 am\. Education/);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await swipe(400.5, 300.5);
  assert.ok((await page.evaluate(() => scrollY)) > 0);
  await page.evaluate(() => scrollTo(0, 0));
  const shown = () => page.locator(".nine-clocks a:visible").count();
  assert.equal(await shown(), 16);
  const flags = () =>
    page.evaluate(
      () =>
        performance
          .getEntriesByType("resource")
          .filter((r) => r.name.includes("/flags/")).length,
    );
  assert.ok((await flags()) < 35, "Hidden clocks should not load flags");
  await page.getByRole("button", { name: "Show all 63 countries" }).click();
  assert.equal(await shown(), 63);
  await page.context().close();

  for (const width of [320, 390, 768, 1280])
    for (const lang of ["en", "pt-br"])
      for (const query of [
        "country=BR",
        "country=US&indicator=pensions",
        "country=RO&indicator=interest",
        "country=ZA",
      ]) {
        page = await open("/nine-to-five?" + query, width, { lang });
        const excess = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.ok(excess <= 0, [width, lang, query, excess].join(" "));
        await page.screenshot({
          path: `${out}/${width}-${lang}-${query.slice(8, 10)}.png`,
          fullPage: true,
        });
        await page.context().close();
      }

  // Portuguese reads times and decimals the local way. The switch keeps state.
  page = await open("/nine-to-five?country=BR&indicator=health", 1280, {
    lang: "pt-br",
  });
  assert.equal(await text(page, "h1"), "Brasil, das 9h às 17h");
  assert.equal(await text(page, ".nine-digits"), "9h24");
  assert.match(
    await text(page, ".nine-lead"),
    /^Se todo o PIB do país em 2024/,
  );
  assert.match(await text(page, ".nine-agenda"), /5,0%/);
  await page.locator("button.language").click();
  await page.locator('.language-select [data-value="en"]').click();
  assert.match(await text(page, ".nine-digits"), /^9:24\s*am$/);
  await page.context().close();

  // Visitors find the page from the spending table and the footer, and only
  // this page carries the data of every country.
  page = await open("/countries/brazil", 1280);
  assert.ok(
    !(await page.locator("#initial").textContent()).includes('"accounts"'),
  );
  assert.equal(
    await page.locator('footer a[href="/nine-to-five?country=BR"]').count(),
    1,
  );
  await page.locator('#spending a[href="/nine-to-five?country=BR"]').click();
  await page.locator(".nine-digits").waitFor();
  assert.equal(await text(page, "nav .active"), "Clock");
  await page.context().close();
  assert.deepEqual(errors, []);
  console.log("9-to-5 review passed", host);
} finally {
  if (errors.length) console.log(errors.slice(0, 6));
  await browser.close();
}
