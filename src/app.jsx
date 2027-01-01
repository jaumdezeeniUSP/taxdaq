import {
  useLocale,
  Locale,
  forLanguage,
  normalize,
  pagePath,
} from "./locale.js";
import React, { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Clock, Ticker } from "./clock.jsx";
import { codes, link, slug, time } from "./model.js";
import { Picker, Flag, Select } from "./common.jsx";
import {
  profiles,
  supported,
  Personal,
  Spending,
  Hidden,
  History,
  Sources,
} from "./profiles.jsx";
import { Countries, Correlation, Efficiency } from "./explore.jsx";
import { Debt } from "./debt.jsx";
import { NineToFive } from "./nine-to-five.jsx";
import { PublicOutcomes } from "./public-outcomes.jsx";
import { MedicinePrices } from "./medicine-prices.jsx";
import { SalaryComparison } from "./salary.jsx";
import { MunicipalAudits } from "./municipal.jsx";
import { towns } from "./municipal.js";
import { MunicipalAlerts } from "./alerts.jsx";
import { Installments } from "./installments.jsx";
export const nav = {
  "/": "Clock",
  "/debt": "National debt",
  "/my-taxes": "My Taxes",
  "/salary": "Calculator",
  "/installments": "Loans",
  "/countries": "Countries",
  "/correlation": "Efficiency",
  "/sources": "Sources",
};
export const pages = {
  "/sitemap": SiteIndex,
  "/": Clock,
  "/my-taxes": Personal,
  "/salary": SalaryComparison,
  "/installments": Installments,
  "/spending": Spending,
  "/nine-to-five": NineToFive,
  "/debt": Debt,
  "/countries": Countries,
  "/correlation": Correlation,
  "/efficiency": Efficiency,
  "/public-outcomes": PublicOutcomes,
  "/municipal-audits": MunicipalAudits,
  "/municipal-alerts": MunicipalAlerts,
  "/medicine-prices": MedicinePrices,
  "/history": History,
  "/hidden-tax": Hidden,
  "/sources": Sources,
};
export const routeNames = {
  ...nav,
  "/history": "History",
  "/spending": "Spending",
  "/nine-to-five": "Public spending, 9 to 5",
  "/sitemap": "Search the TAXDAQ site map",
  "/efficiency": "Government efficiency",
  "/public-outcomes": "Public Outcomes",
  "/municipal-audits": "Municipal audits",
  "/municipal-alerts": "Municipal alerts",
  "/medicine-prices": "Medicine prices",
  "/hidden-tax": "Hidden tax calculator",
  "/installments": "Loan X-ray",
};
export const directory = Object.fromEntries(codes.map((k) => [link(k), k]));
export const restricted = ["/hidden-tax"];
const studies = ["/my-taxes", "/spending", "/history", ...restricted];
export const researchRoutes = Object.fromEntries(
  studies.flatMap((path) =>
    supported.map((code) => [path + "/" + slug(code), { section: path, code }]),
  ),
);
researchRoutes["/history/temporary-taxes-that-became-permanent"] = {
  section: "/history",
  code: "US",
  temporary: true,
};
for (const [town, name, state] of towns)
  researchRoutes["/municipal-audits/" + town] = {
    section: "/municipal-audits",
    code: "BR",
    town,
    place: name + ", " + state,
  };
export const route = (path, k) =>
  path === "/"
    ? link(k)
    : studies.includes(path) && profiles[k]
      ? path + "/" + slug(k)
      : path + "?country=" + k;
export function App(props) {
  const [lang, setLang] = useState(props.lang || "en");
  function switchLanguage(next) {
    document.cookie =
      "taxdaq-lang=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax";
    history.replaceState(
      null,
      "",
      pagePath(props.path, next) + location.search + location.hash,
    );
    document.documentElement.lang = next;
    const meta = props.meta[next];
    document.title = meta.title;
    document.querySelector('link[rel="canonical"]').href = meta.canonical;
    for (const [key, value] of Object.entries({
      "og:title": meta.title,
      "og:description": meta.description,
      "og:url": meta.canonical,
      "og:locale": next === "en" ? "en_US" : "pt_BR",
    }))
      document.querySelector('meta[property="' + key + '"]').content = value;
    document.querySelector("meta[name=description]").content = meta.description;
    const json = document.querySelector('script[type="application/ld+json"]');
    json.textContent = JSON.stringify({
      ...JSON.parse(json.textContent),
      url: meta.canonical,
      name: meta.title,
      description: meta.description,
      inLanguage: next,
    });
    setLang(next);
  }
  return (
    <Locale.Provider value={forLanguage(lang)}>
      <Shell {...props} switchLanguage={switchLanguage} />
    </Locale.Provider>
  );
}
function Shell({
  accounts,
  debt,
  compare,
  peerDebt,
  payrollState,
  portfolio,
  audits,
  alerts,
  indicator,
  yearFilter,
  path,
  code,
  clocks,
  daily,
  gdp,
  impostometro,
  spending,
  updated,
  start,
  geo,
  switchLanguage,
}) {
  const { lang, pt, tr, names, url, link, codes } = useLocale();

  let [now, N] = useState(start),
    [opened, O] = useState(start),
    [menu, M] = useState(false),
    [feeds, D] = useState({
      clocks,
      daily,
      gdp,
      impostometro,
      spending,
      updated,
    });
  const section =
      researchRoutes[path]?.section || (directory[path] ? "/" : path),
    Content = pages[section],
    active =
      {
        "/efficiency": "/correlation",
        "/history": "/sources",
        "/spending": "/",
        "/nine-to-five": "/",
        "/hidden-tax": "/my-taxes",
      }[section] || section;
  useEffect(() => {
    let begin = Number(sessionStorage.getItem("taxdaq-opened")) || Date.now();
    sessionStorage.setItem("taxdaq-opened", begin);
    O(begin);
    const saved = localStorage.getItem("taxdaq-region");
    if (
      ["/", "/salary", "/debt", "/public-outcomes", "/nine-to-five"].includes(
        path,
      ) &&
      !new URLSearchParams(location.search).has("country") &&
      saved &&
      Object.hasOwn(names, saved) &&
      saved !== code
    ) {
      const target = new URL(location.href);
      target.searchParams.set("country", saved);
      location.replace(path === "/" ? link(saved) : target.href);
    }
    let timer = setInterval(
      () => {
        if (!document.hidden) N(Date.now());
      },
      section === "/" ? 80 : 1500,
    );
    let observed = clocks,
      refreshed = Date.now(),
      busy = false;
    async function updateFeeds() {
      if (document.hidden || busy) return;
      const at = Date.now();
      if (
        at - refreshed < 900000 &&
        !Object.keys(observed).some(
          (k) => +time(at, k).year !== observed[k].year,
        )
      )
        return;
      busy = true;
      try {
        const response = await fetch("/api/feeds?country=" + code, {
          cache: "no-store",
        });
        if (response.ok) {
          const next = await response.json();
          observed = next.clocks;
          refreshed = at;
          D(next);
        }
      } catch {
      } finally {
        busy = false;
      }
    }
    const update = setInterval(updateFeeds, 15000);
    document.addEventListener("visibilitychange", updateFeeds);
    return () => {
      clearInterval(timer);
      clearInterval(update);
      document.removeEventListener("visibilitychange", updateFeeds);
    };
  }, []);
  const showLoans = code === "BR";
  const href = (p) => url(route(p, code));
  return (
    <>
      <header>
        <div className="wrap">
          <a href={href("/")} className="logo">
            <img src="/mark.svg" width="36" height="34" alt="" />
            TAXDAQ
          </a>
          <nav className={menu ? "open" : ""}>
            {Object.entries(nav)
              .filter(([path]) => path !== "/installments" || showLoans)
              .map(([k, t]) => (
                <a
                  key={k}
                  className={k === active ? "active" : ""}
                  href={href(k)}
                >
                  {tr(t)}
                </a>
              ))}
          </nav>
          <div className="preferences">
            <Select
              language
              value={lang}
              set={switchLanguage}
              label={pt ? "Idioma" : "Language"}
              options={{ en: "English", "pt-BR": "Português (Brasil)" }}
              onOpen={() => M(false)}
            />
            <Picker
              code={code}
              // These pages cover Brazil only, so a country choice opens its clock.
              path={section.startsWith("/municipal-") ? "/" : section}
              list={restricted.includes(section) ? supported : codes}
            />
          </div>
          <button
            className="hamburger"
            aria-label={tr("Toggle navigation")}
            onClick={() => M(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <Ticker clocks={feeds.clocks} now={now} />
      <main
        className={
          section === "/installments"
            ? undefined
            : "wrap " + (section === "/" ? "home" : "page")
        }
      >
        {active === "/sources" && (
          <div className="source-tabs" role="group" aria-label={tr("Sources")}>
            {["/sources", "/history"].map((item) => (
              <a
                key={item}
                href={href(item)}
                aria-current={section === item ? "page" : undefined}
              >
                {tr(item === "/sources" ? "Methodology" : "History")}
              </a>
            ))}
          </div>
        )}
        {geo && restricted.includes(section) && geo !== code && (
          <p>
            {tr("No detailed study yet for")} {names[geo].name}
            {tr(". Showing")} {names[code].name}
            {tr(". Choose another profile above.")}
          </p>
        )}
        <Content
          accounts={accounts}
          debt={debt}
          compare={compare}
          peerDebt={peerDebt}
          payrollState={payrollState}
          portfolio={portfolio}
          audits={audits}
          alerts={alerts}
          town={researchRoutes[path]?.town}
          temporary={researchRoutes[path]?.temporary}
          {...feeds}
          indicator={indicator}
          yearFilter={yearFilter}
          code={code}
          now={now}
          opened={opened}
          profile={profiles[code]}
        />
        {profileLinks(section, code, { tr, names, url })}
      </main>
      <footer className="wrap">
        <div>
          <b>TAXDAQ</b> &nbsp; {tr("Follow the money.")}
        </div>
        <div className="footer-links">
          <a href={href("/salary")}>{tr("Calculator")}</a>
          <a href={href("/hidden-tax")}>{tr("Hidden taxes")}</a>
          {showLoans && <a href={href("/installments")}>{tr("Loan X-ray")}</a>}
          <a href={href("/nine-to-five")}>{tr("Public spending, 9 to 5")}</a>
          <a href={href("/efficiency")}>{tr("Government efficiency")}</a>
          <a href={href("/public-outcomes")}>{tr("Public Outcomes")}</a>
          <a href={url("/municipal-audits")}>{tr("Municipal audits")}</a>
          <a href={url("/municipal-alerts")}>{tr("Municipal alerts")}</a>
          <a href={url("/medicine-prices")}>{tr("Medicine prices")}</a>
          <a href={href("/sources")}>{tr("Method & sources")}</a>
          <a href={url("/sitemap")}>{tr("Site map")}</a>
        </div>
        <a
          className="creator"
          href="https://tokens4humanity.com/"
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr("Created by")}
          <span className="tokens" role="img" aria-label="TOKENS4HUMANITY" />
        </a>
      </footer>
    </>
  );
}

function profileLinks(section, code, { tr, names, url }) {
  if (!studies.includes(section) && section !== "/") return null;
  const links =
    section === "/"
      ? profiles[code]
        ? ["/my-taxes", "/hidden-tax"].map((p) => [
            route(p, code),
            routeNames[p],
          ])
        : []
      : supported.map((k) => [route(section, k), names[k].name]);
  if (!links.length) return null;
  return (
    <div className="controls">
      {links.map(([href, t]) => (
        <a key={t} href={url(href)}>
          {tr(t)}
        </a>
      ))}
      {section === "/history" && (
        <a href={url("/history/temporary-taxes-that-became-permanent")}>
          {tr("Temporary Taxes That Became Permanent")}
        </a>
      )}
    </div>
  );
}

function SiteIndex() {
  const { tr, names, url } = useLocale();

  const [q, Q] = useState("");
  const rows = [
    ...Object.entries(routeNames).map(([p, t]) => [p, tr(t)]),
    ...Object.entries(researchRoutes).map(([path, r]) => [
      path,
      r.temporary
        ? tr("Temporary Taxes That Became Permanent")
        : (r.place ?? names[r.code].name) + " · " + tr(routeNames[r.section]),
      r.temporary ? null : r.code,
    ]),
    ...Object.entries(directory).map(([p, k]) => [
      p,
      names[k].name + " " + tr("· Tax data"),
      k,
    ]),
  ];
  const filtered = rows.filter(([path, title, k]) =>
    normalize(title + " " + path + " " + (k ? names[k].iso3 : "")).includes(
      normalize(q),
    ),
  );
  return (
    <>
      <h1>{tr("Site map")}</h1>
      <p>
        {tr(
          "Search by country or topic. Country pages show data availability, including gaps.",
        )}
      </p>
      <input
        type="search"
        aria-label={tr("Search the site map")}
        placeholder={tr("Search countries and topics")}
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      <div className="directory">
        {filtered.map(([p, t, k]) => (
          <a href={url(p)} key={p}>
            {k && <Flag code={k} />} {tr(t)}
          </a>
        ))}
      </div>
      {!filtered.length && <p>{tr("No results for that search.")}</p>}
    </>
  );
}
