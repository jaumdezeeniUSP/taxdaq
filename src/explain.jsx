import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, X } from "lucide-react";
import { useLocale } from "./locale.js";
import { External } from "./common.jsx";
import { lossSign } from "./quotes.jsx";
import { evaluate } from "./explain.js";

// A quiet button that opens the arithmetic behind one figure, with the source
// of every input. `get` runs on click, so live figures stay still while open.
export function Explain({ title, get }) {
  const { pt } = useLocale();
  const [of, open] = useState(null);
  const label = (pt ? "Como calculamos: " : "How we calculate: ") + title;
  return (
    <>
      <button
        className="sal-info"
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        onClick={() => open(get())}
      >
        <Info size={15} aria-hidden="true" />
      </button>
      {of &&
        createPortal(
          <Calculation title={title} of={of} close={() => open(null)} />,
          document.body,
        )}
    </>
  );
}

function Calculation({ title, of, close }) {
  const { tr, pt, num, money, magnitude, url } = useLocale();
  const { steps, notes, unit, cur, method, live, loss } = of;
  const dialog = useRef(null);
  useEffect(() => dialog.current.showModal(), []);
  const value = of.value ?? (steps.length ? evaluate(steps) : null);
  const show = ({ value, unit }) => {
    if (unit === "share") {
      const v = value * 100;
      // Keep the digits a source publishes, such as 15.058%.
      const digits = Math.abs(v * 100 - Math.round(v * 100)) < 1e-7 ? 2 : 3;
      return num(v, digits) + "%";
    }
    if (unit === "factor") return num(value, 4);
    if (unit === "count") return num(value);
    if (unit === "points") return num(value, 2);
    const size = Math.abs(value);
    return (
      (value < 0 ? "−" : "") +
      ((size >= 1e6 && magnitude(size, cur, 2)) || money(size, cur, 2))
    );
  };
  const result = {
    share: () => num(value * 100, of.digits ?? 2) + "%",
    count: () => num(value),
    days: () => num(value) + " " + tr("days"),
    points: () => num(value, of.digits ?? 2),
  }[unit];
  return (
    <dialog
      ref={dialog}
      className="sal-audit explain"
      aria-label={title}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close();
      }}
      onClose={close}
    >
      <div>
        <div className="audit-header">
          <span>
            {pt ? "Como calculamos" : "How we calculate"}
            {live && (pt ? " · no momento do clique" : " · when you clicked")}
          </span>
          <button
            type="button"
            aria-label={tr("Close")}
            onClick={() => dialog.current.close()}
          >
            <X size={19} />
          </button>
        </div>
        <h2>{title}</h2>
        <dl className="audit-rows">
          {steps.map((step, i) => (
            <div key={i} className={step.op === "=" ? "subtotal" : undefined}>
              <dt>
                <i>{step.op ?? "\u00a0"}</i>
                <span>
                  {step.label}
                  {step.link && (
                    <small>
                      <External href={step.link[1]}>
                        {tr(step.link[0])}
                      </External>
                    </small>
                  )}
                </span>
              </dt>
              <dd>{show(step)}</dd>
            </div>
          ))}
          {value != null && (
            <div className="audit-result">
              <dt>{pt ? "Resultado" : "Result"}</dt>
              <dd>
                {loss && lossSign(value)}
                {result ? result() : money(value, cur, 2)}
              </dd>
            </div>
          )}
        </dl>
        {notes.map(({ text, links }) => (
          <p key={text}>
            {text}
            {links?.map(([name, href]) => (
              <React.Fragment key={href}>
                {" "}
                <External href={href}>{tr(name)}</External>
              </React.Fragment>
            ))}
          </p>
        ))}
        {method && (
          <footer>
            <a href={url(method)}>
              {pt ? "Metodologia completa" : "Full method"} →
            </a>
          </footer>
        )}
      </div>
    </dialog>
  );
}
