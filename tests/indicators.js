import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const host = process.env.HOST || "http://localhost:19348",
  out = process.env.HOST ? "work/published" : "work/preview";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage();
const errors = [];
p.setDefaultTimeout(7500);
p.on("pageerror", (err) => errors.push(String(err)));
p.on("response", (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()]);
});
const shot = async (k, selector) => {
  if (selector)
    await p
      .locator(selector)
      .first()
      .evaluate((e) => e.scrollIntoView({ block: "start" }));
  await p.waitForTimeout(140);
  await p.screenshot({ path: out + "/" + k + ".png" });
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    errors.push(k + " overflow");
};
try {
  for (const [width, path, k] of [
    [1380, "/countries/brazil", "br"],
    [375, "/pt-br/countries/brazil", "pt"],
    [320, "/pt-br/countries/united-states", "mini"],
    [1280, "/countries/united-states", "usa"],
    [1100, "/countries/india", "india"],
    [1150, "/countries/niue", "niue"],
  ]) {
    await p.setViewportSize({ width, height: width > 900 ? 1020 : 835 });
    await p.goto(host + path);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(250);
    assert.doesNotMatch(await p.locator(".marquee").innerText(), /YTD|No ano/i);
    await shot(k + "home");
    assert.equal(
      await p
        .locator(".tax-days,.efficiency-ratio,.macro-info,.comparison,.base")
        .count(),
      0,
    );
    await shot(k, ".leak");
    const rows = p.locator(".leak button.quote");
    assert.equal(await rows.count(), 2);
    assert.equal(await p.locator(".leak-source img").count(), 1);
    assert.equal(await rows.locator("i svg").count(), 2);
    assert.match(
      await rows.first().innerText(),
      /Tax evasion|Sonegação fiscal/,
    );
    const line = rows.last();
    assert.match(
      await line.innerText(),
      /Stolen public money|Dinheiro público desviado/,
    );
    assert.match(
      await p.locator("#collections .sub").innerText(),
      /2026 vs. 2025/,
    );
    const v = line.locator(":scope > span").nth(1);
    assert.notEqual(await v.innerText(), "—");
    if (k === "niue")
      assert.equal(
        await rows.first().locator(":scope > span").nth(1).innerText(),
        "—",
      );
    await rows.first().click();
    await p.locator(".leak input").fill("3");
    await p.locator(".loss-details .cta").click();
    await rows.first().click();
    await line.click();
    const input = p.locator(".leak input");
    assert.equal(await input.inputValue(), "");
    await input.fill("1,5");
    const before = await p.locator(".loss-values b").last().innerText();
    await p.waitForFunction(
      (value) =>
        document.querySelector(".loss-values span:last-child b").innerText !==
        value,
      before,
      { timeout: 4500 },
    );
    assert.ok(
      (
        await p.locator(".leak-source img").evaluate((e) => e.currentSrc)
      ).endsWith(".gif"),
    );
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.waitForFunction(() =>
      document.querySelector(".leak-source img").currentSrc.endsWith(".png"),
    );
    await p.emulateMedia({ reducedMotion: "no-preference" });
    if (k === "br" || k === "pt") {
      assert.equal(await p.locator(".counter,.comparison,.base").count(), 0);
      assert.doesNotMatch(await p.locator("main").innerText(), /Impostômetro/);
      await shot(k + "clean", ".hero");
      await p.locator(".hero .switch button").nth(3).click();
      assert.match(await p.locator(".identity strong").innerText(), /k$/);
      await shot(k + "capita", ".hero");
      await input.fill("-3");
      assert.equal(await v.innerText(), "—");
      await input.fill("1,5");
      assert.match(await v.innerText(), /R\$/);
      await shot(k + "leak", ".leak");
      await input.fill("");
      assert.match(await v.innerText(), /R\$/);
      await p.locator(".gdp").click();
      assert.match(await p.locator(".macro-info").innerText(), /IBGE/);
      assert.equal(new URL(p.url()).searchParams.get("country"), "BR");
      assert.match(
        await p.locator(".counter").innerText(),
        /Impostômetro.*[\s\S]*R\$/,
      );
      assert.match(await p.locator(".comparison").innerText(), /Impostômetro/);
      await shot(k + "macro", "#clock");
      await shot(k + "compare", "#annual");
      await shot(k + "cpi", "#leak");
      await shot(k + "gap", "#leak + h2");
      const prefix = k === "pt" ? "/pt-br" : "";
      await p.goto(host + prefix + "/my-taxes/brazil");
      await shot(k + "personal");
      await shot(k + "days", ".tax-days");
      const personal = p.locator(".days-line b").first();
      assert.match(await personal.innerText(), /107 /);
      assert.match(await p.locator(".days-line b").nth(1).innerText(), /150 /);
      const inputs = p.locator(".inputs input");
      assert.equal(
        await inputs.first().inputValue(),
        k === "pt" ? "96.000" : "96,000",
      );
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "5.000" : "5,000",
      );
      await inputs.first().fill(k === "pt" ? "1.000" : "1,000");
      for (let i = 0; i < 7; i++) await inputs.nth(2).press("ArrowLeft");
      assert.equal(await inputs.nth(2).inputValue(), "53");
      const toggle = p.locator(".scale-expenses");
      assert.equal(await toggle.getAttribute("aria-checked"), "true");
      assert.match(await toggle.innerText(), /62[.,]50%/);
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "52,08" : "52.08",
      );
      assert.equal(await p.locator(".calendar .paid").count(), 49);
      assert.match(await personal.innerText(), /49 /);
      await shot(k + "scaled", k === "pt" ? ".inputs" : "header");
      await inputs.first().fill("");
      await inputs.first().fill("96000");
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "5.000" : "5,000",
      );
      await toggle.click();
      await inputs.first().fill("1000");
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "5.000" : "5,000",
      );
      assert.equal(await p.locator(".calendar,.headline").count(), 0);
      assert.equal(await p.locator(".days-line").count(), 2);
      assert.match(await p.locator(".budget").innerText(), /77[.,]08/);
      await shot(k + "budget", k === "pt" ? ".budget" : "header");
      await p.locator(".budget button").click();
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "77,08" : "77.08",
      );
      assert.equal(await p.locator(".calendar .paid").count(), 60);
      await shot(k + "adjusted", ".inputs");
      await inputs.first().fill("72000");
      await inputs.nth(1).fill("3500");
      for (let i = 0; i < 7; i++) await inputs.nth(2).press("ArrowRight");
      assert.match(await personal.innerText(), /79 /);
      assert.equal(await inputs.count(), 3);
      await toggle.click();
      await inputs.nth(1).fill("2500");
      await inputs.first().fill("36000");
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "1.250" : "1,250",
      );
      await inputs.first().fill("72000");
      assert.equal(
        await inputs.nth(1).inputValue(),
        k === "pt" ? "2.500" : "2,500",
      );
      await p
        .locator(".brackets summary")
        .filter({ hasText: /Income tax brackets|Faixas do imposto de renda/ })
        .click();
      await shot(k + "brackets", ".brackets[open]");
      await p.locator(".tax-days .switch button").last().click();
      assert.match(await p.locator(".days-line b").last().innerText(), /123 /);
      await p.goto(host + prefix + "/spending/brazil");
      assert.match(await p.locator("main h1 + p").innerText(), /2025/);
      await shot(k + "spend25");
      await p.getByRole("button", { name: "2024", exact: true }).click();
      assert.match(await p.locator("main h1 + p").innerText(), /2024/);
      await shot(k + "spend24", "main h1");
      await p.getByRole("button", { name: "2025", exact: true }).click();
      await shot(k + "efficiency", ".efficiency-ratio");
      assert.match(await p.locator(".trend").first().innerText(), /40[,.]60/);
      await p.locator(".efficiency-ratio .switch button").last().click();
      assert.match(await p.locator(".trend").first().innerText(), /42[,.]31/);
      const trend = p.locator(".trend svg").first();
      await trend.focus();
      await p.keyboard.press("ArrowLeft");
      assert.equal(await trend.getAttribute("aria-valuenow"), "2023");
      await shot(k + "history", ".efficiency-ratio");
    }
  }
  await p.setViewportSize({ width: 1320, height: 1000 });
  await p.goto(host + "/countries/germany");
  await p.waitForTimeout(300);
  const quotes = p.locator(".marquee > div:first-child a");
  assert.equal(await quotes.count(), 14);
  for (const anchor of await quotes.all()) {
    await anchor.focus();
    await p.waitForSelector("#ticker-comparison");
    const tip = await p.locator("#ticker-comparison").innerText();
    assert.match(tip, /Taxes YTD/);
    assert.match(tip, /2026 · est./);
    assert.match(tip, /2025/);
    assert.doesNotMatch(tip, /2024/);
    if (/KOR|DEU/.test(await anchor.innerText()))
      await shot((await anchor.locator("b").innerText()) + "tip");
  }
  await p.goto(host + "/sources?country=BR");
  await p.locator("header .picker").click();
  await p.locator("dialog[open] input").fill("canada");
  await p.locator("dialog[open] input").press("Enter");
  await p.waitForURL("**/sources?country=CA");
  assert.match(await p.locator(".base h2").innerText(), /Canada/);
  assert.doesNotMatch(
    await p.locator("main").innerText(),
    /Impostômetro|São Paulo|Brazil/,
  );
  await shot("canadaSources");
  for (const name of ["mexico", "canada", "united-states"]) {
    await p.goto(host + "/my-taxes/" + name);
    const inputs = p.locator(".inputs input");
    assert.equal(await inputs.count(), 3);
    const annual = Number(
      (await inputs.first().inputValue()).replaceAll(",", ""),
    );
    const monthly = Number(
      (await inputs.nth(1).inputValue()).replaceAll(",", ""),
    );
    await inputs.first().fill(String(annual / 2));
    assert.equal(
      Number((await inputs.nth(1).inputValue()).replaceAll(",", "")),
      monthly / 2,
    );
    await inputs.first().fill(String(annual));
    assert.equal(
      Number((await inputs.nth(1).inputValue()).replaceAll(",", "")),
      monthly,
    );
    await p
      .locator(".brackets summary")
      .filter({ hasText: /Income tax brackets|Faixas do imposto de renda/ })
      .click();
    await shot(name + "brackets", ".brackets[open]");
  }
  await p.goto(host + "/countries?country=US");
  for (const opt of ["workerDays", "gdpDays", "effort", "cpi"]) {
    await p.locator(".controls .select-trigger").first().click();
    await p.locator('[data-value="' + opt + '"]').click();
    assert.ok((await p.locator(".rank button").count()) > 30);
    await shot(opt, ".controls");
  }
  assert.deepEqual(errors, []);
  console.log("Tax days, HDI, CPI, scenarios and GDP passed", host);
} finally {
  console.log(errors.slice(0, 4));
  await browser.close();
}
