import { useLocale, normalize } from "./locale.js";
import React, { useState, useRef, useId, useLayoutEffect } from "react";
import {
  Check,
  Languages,
  ChevronDown,
  Search,
  X,
  Info,
  ArrowUpRight,
} from "lucide-react";
import { comparisonPath } from "./comparison.js";
import { slug } from "./model.js";
export function Flag({ code, lazy }) {
  return (
    <img
      className="flag"
      loading={lazy ? "lazy" : undefined}
      alt=""
      width="22"
      height="16"
      src={"/flags/" + code.toLowerCase() + ".svg"}
    />
  );
}
export function Switch({ value, set, options, label }) {
  const { tr } = useLocale();

  return (
    <div className="switch" role="group" aria-label={label || tr("View")}>
      {Object.entries(options)
        .sort(([a], [b]) => Number(b === "today") - Number(a === "today"))
        .map(([v, text]) => (
          <button key={v} aria-pressed={value === v} onClick={() => set(v)}>
            {tr(text)}
          </button>
        ))}
    </div>
  );
}
export function Select({
  value,
  set,
  options,
  label,
  icon,
  language = false,
  onOpen,
}) {
  const { tr } = useLocale();
  const id = useId(),
    root = useRef(null),
    list = useRef(null),
    trigger = useRef(null);
  const items = Object.entries(options).map(([key, text]) => [
    key,
    language ? text : tr(text),
  ]);
  const selected = items.findIndex(([key]) => key === value);
  const [cursor, move] = useState(null);
  const open = cursor !== null;
  const search = useRef({ text: "", at: 0 });
  function show(index = selected) {
    onOpen?.();
    move(index);
  }
  function choose(index) {
    move(null);
    trigger.current.focus({ preventScroll: true });
    set(items[index][0]);
  }
  function keydown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const last = items.length - 1;
    switch (e.key) {
      case "Escape":
        if (!open) return;
        move(null);
        break;
      case "Tab":
        move(null);
        return;
      case "Enter":
      case " ":
        open ? choose(cursor) : show();
        break;
      case "ArrowDown":
        open ? move(Math.min(last, cursor + 1)) : show();
        break;
      case "ArrowUp":
        open ? move(Math.max(0, cursor - 1)) : show();
        break;
      case "Home":
        show(0);
        break;
      case "End":
        show(last);
        break;
      default: {
        if (e.key.length !== 1) return;
        const now = Date.now();
        const text =
          (now - search.current.at < 750 ? search.current.text : "") +
          normalize(e.key);
        search.current = { text, at: now };
        const match = items.findIndex(([, s]) =>
          normalize(String(s)).startsWith(text),
        );
        if (match >= 0) show(match);
      }
    }
    e.preventDefault();
  }
  useLayoutEffect(() => {
    if (!open) {
      search.current.at = 0;
      return;
    }
    const menu = list.current;
    function place() {
      const box = trigger.current.getBoundingClientRect();
      const below = innerHeight - box.bottom - 16,
        above = root.current.getBoundingClientRect().top - 16;
      const flip = below < Math.min(340, menu.scrollHeight) && above > below;
      menu.classList.toggle("above", flip);
      const room = Math.max(90, Math.min(340, flip ? above : below));
      // Fit whole rows when the options share a height, including long year lists.
      const row = menu.firstElementChild.offsetHeight;
      const frame =
        menu.offsetHeight -
        menu.clientHeight +
        2 * menu.firstElementChild.offsetTop;
      menu.style.maxHeight =
        Math.floor((room - frame) / row) * row + frame + "px";
      const align = language ? (box.width - menu.offsetWidth) / 2 : 0;
      menu.style.left =
        Math.max(
          8 - box.left,
          Math.min(align, innerWidth - box.left - menu.offsetWidth - 8),
        ) + "px";
    }
    const outside = (e) => {
      if (!root.current.contains(e.target)) move(null);
    };
    place();
    const current = menu.children[cursor];
    menu.scrollTop =
      current.offsetTop - (menu.clientHeight - current.offsetHeight) / 2;
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("resize", place);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (open)
      list.current.children[cursor].scrollIntoView({ block: "nearest" });
  }, [cursor]);
  return (
    <div ref={root} className={language ? "language-select" : "select"}>
      {!language && (
        <label htmlFor={id}>
          {icon}
          {label}
        </label>
      )}
      <button
        id={id}
        type="button"
        ref={trigger}
        role="combobox"
        aria-label={language ? label + ", " + items[selected][1] : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? id + "-list" : undefined}
        aria-activedescendant={open ? id + "-" + cursor : undefined}
        className={language ? "language" : "select-trigger"}
        onKeyDown={keydown}
        onClick={() => (open ? move(null) : show())}
      >
        {language && <Languages size={17} />}
        {language ? value.toUpperCase() : items[selected][1]}
        <ChevronDown size={language ? 14 : 16} />
      </button>
      {open && (
        <div
          className="dropdown"
          id={id + "-list"}
          role="listbox"
          aria-label={label}
          ref={list}
        >
          {items.map(([key, text], i) => (
            <div
              id={id + "-" + i}
              key={key}
              role="option"
              lang={language ? key : undefined}
              aria-selected={key === value}
              data-value={key}
              className={cursor === i ? "highlight" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => move(i)}
              onClick={() => choose(i)}
            >
              {text}
              {key === value && <Check size={16} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function Picker({ code, list, onChange, path, trigger }) {
  const { tr, names, link, url, codes } = useLocale();

  list ??= codes;
  const ref = useRef(),
    [q, Q] = useState(""),
    [open, O] = useState(false);
  const matches = list.filter((k) =>
    normalize(names[k].name + " " + names[k].iso3 + " " + k).includes(
      normalize(q),
    ),
  );
  function choose(k) {
    ref.current.close();
    if (onChange) onChange(k);
    else {
      localStorage.setItem("taxdaq-region", k);
      const query = new URLSearchParams(location.search);
      const other = query.get("compare");
      location.href =
        path === "/salary" || path === "/debt"
          ? url(
              comparisonPath(
                path,
                k,
                k === other ? code : other,
                query.get("state"),
              ),
            )
          : path === "/" || path.startsWith("/countries/")
            ? link(k)
            : list !== codes
              ? url(path + "/" + slug(k))
              : url(path + "?country=" + k);
    }
  }
  return (
    <>
      <button
        className={trigger ? "start-comparison" : "picker"}
        title={trigger ? undefined : names[code].name}
        onClick={() => {
          Q("");
          O(true);
          ref.current.showModal();
          ref.current.querySelector("input").focus();
        }}
      >
        {trigger || (
          <>
            <Flag code={code} />
            <span>{names[code].name}</span>
            <ChevronDown size={16} />
          </>
        )}
      </button>
      <dialog
        ref={ref}
        onClose={() => O(false)}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="modal">
          <div className="line">
            <h2>{tr("Choose a country")}</h2>
            <button
              aria-label={tr("Close")}
              onClick={() => ref.current.close()}
            >
              <X />
            </button>
          </div>
          <div className="search">
            <Search size={18} />
            <input
              autoComplete="off"
              placeholder={tr("Search countries")}
              value={q}
              onChange={(e) => Q(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches.length) choose(matches[0]);
              }}
            />
          </div>
          <div className="results">
            {open &&
              matches.map((k) => (
                <button
                  key={k}
                  onClick={() => choose(k)}
                  aria-pressed={code === k}
                >
                  <Flag code={k} />
                  {names[k].name}
                </button>
              ))}
            {!matches.length && <p>{tr("No matching country")}</p>}
          </div>
        </div>
      </dialog>
    </>
  );
}
export function External({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <ArrowUpRight size={14} />
    </a>
  );
}
export function Note({ children }) {
  return (
    <div className="note">
      <Info size={16} />
      <div>{children}</div>
    </div>
  );
}
export function SourceList({ items }) {
  const { tr } = useLocale();

  return (
    <div className="sources">
      {items.map(([t, h]) => (
        <a key={t} href={h} target="_blank" rel="noreferrer">
          {tr(t)}
          <ArrowUpRight size={15} />
        </a>
      ))}
    </div>
  );
}
export function More({ code, profile }) {
  const { tr, names } = useLocale();

  return (
    <details>
      <summary>
        {tr("Sources for")} {names[code].name}
      </summary>
      <SourceList items={profile.sources} />
    </details>
  );
}
