import {
  forLanguage,
  languages,
  pagePath,
  preferredLanguage,
} from "./src/locale.js";
import React from "react";
import { renderToString } from "react-dom/server.browser";
import {
  App,
  directory,
  routeNames,
  restricted,
  researchRoutes,
} from "./src/app.jsx";
import { profiles } from "./src/profiles.jsx";
import { brazilClock } from "./src/brazil.js";
import { tape } from "./src/clock.jsx";
import { projectClock } from "./src/projection.js";
import { names, time } from "./src/model.js";
import { refresh, currencyFor } from "./src/feed.js";
import { comparisonCountry } from "./src/comparison.js";
import { portfolio } from "./src/public-outcomes.js";
import debtData from "./data/debt.json";
import { debtNews } from "./src/debt-news.js";
import spending from "./data/spending.json";
import nineToFive from "./data/nine-to-five.json";
import { fetchSpending } from "./src/spending-feed.js";
import clocks from "./data/clocks.json";
import daily from "./data/daily.json";
import gdp from "./data/gdp.json";
import impostometro from "./data/impostometro.json";
import { fetchGDP, fetchCounter } from "./src/current.js";
import municipal from "./data/municipal.json";
import agreements from "./data/agreements.json";
import { fetchMunicipal } from "./src/municipal-feed.js";
import { view } from "./src/municipal.js";
import townNames from "./data/town-names.json";
import { fetchAlerts } from "./src/alerts-feed.js";
import { alertsView } from "./src/alerts.js";
import leniency from "./data/leniency.json";
import { returned } from "./src/returned.js";
import manifest from "./dist/.vite/manifest.json";
const client = manifest["src/client.jsx"];
const host = "https://taxdaq.org";
const fallback = { clocks, daily, gdp, impostometro, spending, agreements },
  paths = [
    ...Object.keys(routeNames),
    ...Object.keys(directory),
    ...Object.keys(researchRoutes),
  ];
const titles = {
  "/": "Live Tax Clock",
  "/my-taxes": "Your life in taxes calculator",
  "/spending": "Where does my tax money go?",
  "/countries": "Global tax rankings and world map",
  "/correlation": "Efficiency",
  "/history": "History of taxation and temporary taxes",
  "/medicine-prices": "What public buyers in Brazil pay for medicines",
  "/sources": "Tax data sources and methodology",
  "/municipal-audits": "What happened after the audit?",
  "/municipal-alerts": "Federal agreements worth checking",
};
const boot = new Set();
let cached,
  until = 0;
async function read(env) {
  if (cached && Date.now() < until) return cached;
  let data = { ...fallback },
    updated = {};
  try {
    for (let row of (await env.DB.prepare("SELECT * FROM feeds").all())
      .results) {
      data[row.name] = JSON.parse(row.payload);
      updated[row.name] = row.refreshed;
    }
  } catch (e) {
    console.error("Using bundled fallback", String(e));
  }
  // D1 releases before taxGDP was added can use an identical bundled observation.
  for (const [code, row] of Object.entries(data.clocks)) {
    const seed = clocks[code];
    data.gdp[code] = { ...gdp[code], ...data.gdp[code] };
    row.currency = currencyFor(code, row.currency);
    for (const entry of Object.values(data.gdp[code] || {}))
      entry.currency = currencyFor(code, entry.currency);
    if (
      row.taxGDP == null &&
      seed?.year === row.year &&
      seed.source === row.source &&
      seed.total === row.total
    )
      row.taxGDP = seed.taxGDP;
  }
  cached = { ...data, updated };
  until = Date.now() + 60000;
  return cached;
}
async function feeds(env, code) {
  const data = await read(env);
  return {
    clocks: Object.fromEntries(
      [...new Set([...tape, code])]
        .filter((k) => data.clocks[k])
        .map((k) => [
          k,
          projectClock(
            k,
            k === "BR" ? brazilClock : data.clocks[k],
            data.gdp[k],
            +time(Date.now(), k).year,
          ),
        ])
        .filter(([, record]) => record),
    ),
    daily: code === "US" ? data.daily : [],
    gdp: data.gdp[code] || {},
    spending: data.spending[code] || null,
    impostometro: code === "BR" ? data.impostometro : null,
    updated: data.updated,
  };
}
async function audits(env, town) {
  const { agreements, updated } = await read(env);
  return view(municipal, agreements, updated.agreements ?? null, town);
}
// The national alerts are large, so they stay out of the `feeds` table, which
// is read whole for every page.
let national,
  nationalUntil = 0;
async function alertRow(env, name) {
  const row = await env.DB.prepare("SELECT * FROM alerts WHERE name=?")
    .bind(name)
    .first();
  return row && { value: JSON.parse(row.payload), checked: row.refreshed };
}
async function alerts(env, { town, state, search }) {
  try {
    if (!national || Date.now() > nationalUntil) {
      national = await alertRow(env, "index");
      if (national)
        national.back = {
          date: leniency.refreshed,
          payments: returned(leniency, national.value.towns),
        };
      nationalUntil = Date.now() + 60000;
    }
  } catch (e) {
    console.error("National alerts unavailable", String(e));
  }
  if (!national) return null;
  const { value: index, checked, back } = national;
  if (search)
    return Object.entries(index.towns).map(([code, t]) => [
      code,
      t.name,
      t.state,
      t.alerts,
    ]);
  const known = town && Object.hasOwn(index.towns, town);
  const wanted = known ? index.towns[town].state : state;
  const row = /^[A-Z]{2}$/.test(wanted ?? "") && (await alertRow(env, wanted));
  return alertsView({
    index,
    checked,
    back,
    ...(row && { list: { state: wanted, ...row.value } }),
    ...(row && known && { town }),
  });
}
export async function publishAlerts(env) {
  const now = new Date().toISOString();
  const next = await fetchAlerts(
    (await alertRow(env, "index"))?.value.date ?? "",
    async () => {
      const { results } = await env.DB.prepare(
        "SELECT * FROM alerts WHERE name<>'index'",
      ).all();
      return Object.fromEntries(
        results.map((row) => [row.name, JSON.parse(row.payload)]),
      );
    },
    townNames,
  );
  if (!next)
    await env.DB.prepare("UPDATE alerts SET refreshed=? WHERE name='index'")
      .bind(now)
      .run();
  else {
    const save = env.DB.prepare(
      "INSERT OR REPLACE INTO alerts(name,refreshed,payload) VALUES(?,?,?)",
    );
    // One batch, so a page never mixes two files.
    await env.DB.batch(
      Object.entries({ ...next.states, index: next.index }).map(
        ([name, value]) => save.bind(name, now, JSON.stringify(value)),
      ),
    );
  }
  nationalUntil = 0;
}
export async function publish(env, key) {
  const data = await read(env),
    old = data[key];
  const next =
    key === "impostometro"
      ? await fetchCounter()
      : key === "gdp"
        ? await fetchGDP(data.clocks, old)
        : key === "spending"
          ? await fetchSpending(old)
          : key === "agreements"
            ? await fetchMunicipal(old, Object.keys(municipal.agreements))
            : await refresh(key);
  if (key === "impostometro" && next.stamp < old.stamp)
    throw Error("Old counter observation");
  if (key === "daily" && next[0][0] < old[0][0]) throw Error("Old report");
  if (
    key === "clocks" &&
    Object.entries(old).some(
      ([k, r]) =>
        !next[k] ||
        !(next[k].taxGDP > 0) ||
        r.year > next[k].year ||
        r.total / next[k].total > 10 ||
        next[k].total / r.total > 10,
    )
  )
    throw Error("Annual series changed materially. Review before publishing.");
  await env.DB.prepare(
    "INSERT OR REPLACE INTO feeds(name,refreshed,payload) VALUES(?,?,?)",
  )
    .bind(key, new Date().toISOString(), JSON.stringify(next))
    .run();
  until = 0;
}
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export default {
  async scheduled(controller, env) {
    const jobs = {
      "17 * * * *": "daily",
      "41 4 * * 1": "clocks",
      "27 6 * * 2": "spending",
      "12 5 * * *": "gdp",
      "0 * * * *": "impostometro",
    };
    const key = jobs[controller.cron];
    try {
      if (key) await publish(env, key);
    } finally {
      // Shares the daily run, because accounts can have a limit on schedules.
      if (key === "gdp")
        try {
          await publish(env, "agreements");
        } finally {
          await publishAlerts(env);
        }
    }
  },
  async fetch(req, env, ctx) {
    const u = new URL(req.url),
      localized = u.pathname === "/pt-br" || u.pathname.startsWith("/pt-br/"),
      lang = localized ? "pt-BR" : "en",
      path = localized ? u.pathname.slice(6) || "/" : u.pathname;
    if (path === "/pragmatism")
      return new Response(null, {
        status: 308,
        headers: { Location: pagePath("/public-outcomes", lang) + u.search },
      });
    if (
      !localized &&
      paths.includes(path) &&
      preferredLanguage(
        req.headers.get("Cookie") || "",
        req.headers.get("Accept-Language") || "",
      ) === "pt-BR"
    ) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: pagePath(path, "pt-BR") + u.search,
          Vary: "Accept-Language, Cookie",
          "Cache-Control": "private, no-store",
        },
      });
    }
    const text = (body, type = "text/plain", status = 200) =>
      new Response(body, {
        status,
        headers: {
          "content-type": type + "; charset=utf-8",
          "cache-control": "public,max-age=600",
        },
      });
    if (!localized && path === "/robots.txt")
      return text("User-agent: *\nAllow: /\nSitemap: " + host + "/sitemap.xml");
    if (!localized && path === "/sitemap.xml")
      return text(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          paths
            .filter((p) => !directory[p] || clocks[directory[p]])
            .flatMap((p) =>
              languages.map(
                (l) => "<url><loc>" + host + pagePath(p, l) + "</loc></url>",
              ),
            )
            .join("") +
          "</urlset>",
        "application/xml",
      );
    const wanted =
      researchRoutes[path]?.code ||
      (path.startsWith("/municipal-") && "BR") ||
      u.searchParams.get("country") ||
      req.cf?.country;
    const geo = Object.hasOwn(names, wanted) ? wanted : "US";
    const code =
      directory[path] ||
      (restricted.includes(path) && !profiles[geo] ? "US" : geo);
    const country = debtData.countries[code];
    if (path === "/api/debt-news")
      return debtNews(req, code, country.bank, names[code].name);
    if (path === "/api/municipal-audits")
      return Response.json(
        await audits(env, u.searchParams.get("town")?.slice(0, 40)),
        { headers: { "Cache-Control": "private,max-age=60" } },
      );
    const place = {
      town: u.searchParams.get("town")?.slice(0, 40),
      state: u.searchParams.get("state")?.slice(0, 3).toUpperCase(),
    };
    if (path === "/api/municipal-alerts") {
      const search = u.searchParams.has("search");
      return Response.json(await alerts(env, { ...place, search }), {
        headers: { "Cache-Control": "private,max-age=60" },
      });
    }
    if (path === "/api/feeds")
      return Response.json(await feeds(env, code), {
        headers: { "Cache-Control": "private,max-age=60" },
      });
    if (!paths.includes(path))
      return text(
        localized
          ? 'Página indisponível. Voltar ao <a href="/pt-br">TAXDAQ</a>.'
          : 'Page unavailable. Return to <a href="/">TAXDAQ</a>.',
        "text/html",
        404,
      );
    const flagged =
      path === "/municipal-alerts" ? await alerts(env, place) : undefined;
    const flaggedPlace = flagged?.town
      ? flagged.town.name + ", " + flagged.town.state + " · "
      : flagged?.state
        ? flagged.state.state + " · "
        : "";
    const meta = Object.fromEntries(
      languages.map((l) => {
        const { names, tr, pt, url } = forLanguage(l);
        const heading = researchRoutes[path]?.temporary
          ? tr("Temporary Taxes That Became Permanent")
          : researchRoutes[path]
            ? (researchRoutes[path].place ?? names[code].name) +
              " · " +
              tr(titles[researchRoutes[path].section])
            : directory[path]
              ? names[code].name +
                (pt
                  ? " · Relógio de tributos e arrecadação anual"
                  : " tax clock and annual revenue")
              : flaggedPlace + tr(titles[path] || routeNames[path]);
        const description = directory[path]
          ? pt
            ? "Consulte a arrecadação anual e as estimativas de tributos de hoje. País ou território · " +
              names[code].name +
              "."
            : "Explore " +
              names[code].name +
              " tax receipts, annual figures and estimated collections today."
          : heading +
            (pt
              ? ". Siga o dinheiro com o TAXDAQ. Explore tributos, gastos e resultados das políticas públicas com dados publicados e estimativas identificadas."
              : ". Follow the money with TAXDAQ. Explore taxes, spending and public outcomes using reported data and clearly labeled estimates.");
        return [
          l,
          {
            title: heading + " | TAXDAQ",
            canonical: host + url(path),
            description,
          },
        ];
      }),
    );
    const { title, description, canonical } = meta[lang];
    const alternates = languages
      .map(
        (l) =>
          '<link rel="alternate" hreflang="' +
          l +
          '" href="' +
          meta[l].canonical +
          '">',
      )
      .join("");
    const compare = comparisonCountry(
      path,
      code,
      u.searchParams.get("compare"),
    );
    const snapshot = (k) => {
      const row = debtData.countries[k];
      return { ...row, ...debtData.banks[row.bank], date: debtData.date };
    };
    const props = {
      lang,
      meta,
      path,
      code,
      geo,
      start: Date.now(),
      ...(compare && { compare }),
      ...(["/salary", "/my-taxes"].includes(
        researchRoutes[path]?.section || path,
      ) && {
        payrollState: u.searchParams.get("state")?.slice(0, 3).toUpperCase(),
      }),
      ...(path === "/debt" && {
        debt: snapshot(code),
        ...(compare && { peerDebt: snapshot(compare) }),
      }),
      ...(path === "/nine-to-five" && {
        accounts: {
          countries: nineToFive.countries,
          omitted: nineToFive.omitted,
        },
      }),
      ...(path === "/public-outcomes" && {
        portfolio: portfolio((await read(env)).spending, code),
      }),
      ...((researchRoutes[path]?.section ?? path) === "/municipal-audits" && {
        audits: await audits(env, researchRoutes[path]?.town),
      }),
      ...(flagged !== undefined && { alerts: flagged }),
      indicator: u.searchParams.get("indicator")?.slice(0, 24),
      yearFilter: u.searchParams.get("year")?.slice(0, 4),
      ...(await feeds(env, code)),
    };
    if (path === "/" && ctx)
      for (const k of ["daily", "clocks", "gdp", "impostometro"]) {
        if (!props.updated[k] && !boot.has(k)) {
          boot.add(k);
          ctx.waitUntil(
            publish(env, k).catch((e) =>
              console.error("Initial feed unavailable", k, String(e)),
            ),
          );
        }
      }
    const html = renderToString(<App {...props} />);
    return new Response(
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${canonical}">${alternates}<link rel="alternate" hreflang="x-default" href="${meta.en.canonical}"><meta property="og:locale" content="${localized ? "pt_BR" : "en_US"}"><meta property="og:url" content="${canonical}"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:image" content="${host}/tributum.webp"><meta property="og:type" content="website"><meta name="twitter:card" content="summary"><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/${client.css[0]}"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": path === "/" ? "WebSite" : "WebPage", name: title, url: canonical, inLanguage: lang, description, publisher: { "@type": "Organization", name: "Tokens4Humanity" } })}</script></head><body><div id="root">${html}</div><script type="application/json" id="initial">${JSON.stringify(props).replaceAll("<", "\\u003c")}</script><script type="module" src="/${client.file}"></script></body></html>`,
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Language": lang,
          ...(env.RELEASE_SHA && { "X-TAXDAQ-Revision": env.RELEASE_SHA }),
          Vary: "Accept-Language, Cookie",
          "Cache-Control": "private,no-store",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "strict-origin-when-cross-origin",
          "X-Robots-Tag":
            directory[path] && !props.clocks[code]
              ? "noindex"
              : "index, follow",
        },
      },
    );
  },
};
