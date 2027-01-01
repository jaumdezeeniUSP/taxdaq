import assert from "node:assert/strict";
import { time, names, ytdComparison } from "../src/model.js";
import { forLanguage } from "../src/locale.js";
import { writeFileSync } from "node:fs";
import { procurementScenario, revenueGap } from "../src/gap.js";
const report = new Map();
const host = process.env.HOST || "http://localhost:19348";
const origin = "https://taxdaq.org";
const robots = await (await fetch(host + "/robots.txt")).text();
assert.ok(robots.includes("Sitemap: " + origin + "/sitemap.xml"));
const xml = await (await fetch(host + "/sitemap.xml")).text();
const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
assert.ok(urls.length >= 432);
assert.equal(urls.length, new Set(urls).size);
let queue = [...urls],
  titles = new Set(),
  bad = [];
async function check() {
  while (queue.length) {
    const canonical = queue.shift(),
      pathname = new URL(canonical).pathname;
    try {
      assert.equal(new URL(canonical).origin, origin);
      const r = await fetch(host + pathname);
      const body = await r.text();
      assert.equal(r.status, 200);
      assert.ok(body.includes('property="og:url" content="' + canonical + '"'));
      assert.ok(
        body.includes(
          'property="og:image" content="' + origin + '/tributum.webp"',
        ),
      );
      for (const [, href] of body.matchAll(
        /<link rel="alternate" [^>]*href="([^"]+)"/g,
      ))
        assert.equal(new URL(href).origin, origin);
      const metadata = JSON.parse(
        body.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1],
      );
      assert.equal(metadata.url, canonical);
      const lang = pathname.startsWith("/pt-br") ? "pt-BR" : "en";
      const footer = body.match(/<footer[^>]*>(.*?)<\/footer>/s)?.[1];
      assert.ok(footer?.includes('href="https://tokens4humanity.com/"'));
      assert.ok(
        footer.includes(lang === "pt-BR" ? "Criado por" : "Created by"),
      );
      assert.ok(footer.includes('aria-label="TOKENS4HUMANITY"'));
      assert.equal(r.headers.get("content-language"), lang);
      assert.ok(body.includes('<html lang="' + lang + '">'));
      for (const alt of ["en", "pt-BR"])
        assert.ok(body.includes('hreflang="' + alt + '"'));
      assert.ok(
        body.includes("<h1>") &&
          body.includes('name="description"') &&
          body.includes('rel="canonical" href="' + canonical + '"') &&
          body.includes("application/ld+json"),
      );
      const { code, clocks, start } = JSON.parse(
        body.match(
          /<script type="application\/json" id="initial">(.*?)<\/script>/s,
        )[1],
      );
      const showLoans = code === "BR";
      assert.equal(footer.includes("/installments"), showLoans, pathname);
      const menu = body.match(/<nav[^>]*>(.*?)<\/nav>/s)[1];
      assert.deepEqual(
        [...menu.matchAll(/<a [^>]+>(.*?)<\/a>/g)].map((m) => m[1]),
        [
          "Clock",
          "National debt",
          "My Taxes",
          "Calculator",
          ...(showLoans ? ["Loans"] : []),
          "Countries",
          "Efficiency",
          "Sources",
        ].map(forLanguage(lang).tr),
      );
      const title = body.match(/<title>(.*?)<\/title>/)?.[1];
      assert.ok(title && !titles.has(title));
      titles.add(title);
      if (/^\/(pt-br\/)?countries\/[^/]+$/.test(pathname)) {
        const board = body.match(/id="collections">(.*?)<\/section>/s)?.[1];
        assert.ok(board?.includes('class="leak"'));
        assert.ok(
          board.includes(lang === "en" ? "Tax evasion" : "Sonegação fiscal"),
        );
        assert.ok(
          board.includes(
            lang === "en" ? "Stolen public money" : "Dinheiro público desviado",
          ),
        );
        const spend = body.match(/id="spending">(.*?)<\/section>/s)?.[1];
        assert.ok(
          spend?.includes('class="quotes"') &&
            spend.includes('class="quote labels"'),
        );
        assert.ok(spend.includes(forLanguage(lang).tr("Annual trend")));
        assert.ok(
          !spend.includes("spend-total") &&
            !spend.includes("≈") &&
            !spend.includes("NaN"),
        );
        const r = clocks[code];
        const period = time(start, code);
        const { short, money } = forLanguage(lang);
        const strip = body.match(/<div class="stats">(.*?)<\/div>/s)?.[1];
        const rate = r.total / (period.days * 86400);
        for (const seconds of [1, 60, 3600, 86400]) {
          const value = rate * seconds;
          assert.ok(
            strip?.includes(" · " + money(value, r.currency, 2) + '"'),
            code,
          );
          assert.ok(
            strip.includes(">" + short(value, r.currency, 2) + "</strong>"),
            code,
          );
        }
        if (lang !== "en") continue;
        assert.equal(r.year, Number(period.year));
        assert.ok(r.total > 0 && r.prior > 0 && r.population > 0, code);
        const { amount, prior } = ytdComparison(r, period);
        assert.ok(
          Math.abs(
            amount / r.total -
              (period.elapsed + period.seconds / 86400) / period.days,
          ) < 1e-12,
        );
        const coverage = (key) => {
          if (!r[key].length) return "No breakdown";
          for (const [index, goal] of [
            [1, r.total],
            [2, r.prior],
          ]) {
            const sum = r[key].reduce((n, row) => n + row[index], 0);
            assert.ok(Math.abs(sum / goal - 1) < 0.00001, code + " " + key);
          }
          return (
            r[key].find(([name]) =>
              ["Net adjustment", "Unallocated"].includes(name),
            )?.[0] ?? "Reconciled"
          );
        };
        const p = procurementScenario(code);
        report.set(code, [
          names[code].name,
          code,
          r.currency,
          new Date(start).toISOString(),
          r.basis?.year ?? r.year,
          r.source,
          r.basis?.total ?? r.total,
          r.year - 1,
          r.priorEstimated
            ? "Modeled"
            : r.source === "oecd"
              ? "Published annual total"
              : r.source === "tesouro"
                ? "Treasury estimate"
                : "Derived from published ratio",
          Math.round(r.prior),
          r.year,
          Math.round(r.total),
          Math.round(prior),
          Math.round(amount),
          prior ? ((amount / prior - 1) * 100).toFixed(4) : "",
          r.signal ? "Federal figures and GDP" : "Nominal GDP",
          r.population,
          r.popYear,
          coverage("categories"),
          coverage("levels"),
          revenueGap(code) ? "Available" : "Insufficient data",
          p.source,
          p.year,
          canonical,
        ]);
      }
    } catch (e) {
      bad.push([pathname, String(e)]);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, check));
assert.deepEqual(bad, []);
console.log(titles.size, "unique rendered pages verified at", host);

assert.equal(report.size, 189);
const fields = [
  "Country",
  "Code",
  "Currency",
  "Checked UTC",
  "Source year",
  "Source",
  "Source annual taxes",
  "Comparison year",
  "Comparison basis",
  "Comparison annual taxes",
  "Projection year",
  "Annual tax projection",
  "Prior YTD prorated",
  "Current YTD estimate",
  "YTD change percent",
  "Projection method",
  "Residents",
  "Population year",
  "Categories",
  "Government levels",
  "Revenue gap scenario",
  "Procurement share source",
  "Procurement source year",
  "Clock",
];
if (process.env.AUDIT_CSV) {
  const rows = [
    fields,
    ...Array.from(report.values()).sort((a, b) =>
      a[0].localeCompare(b[0], "en"),
    ),
  ];
  writeFileSync(
    process.env.AUDIT_CSV,
    rows
      .map((row) =>
        row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
      )
      .join("\n") + "\n",
  );
}
console.log(report.size, "live clock payloads checked");
