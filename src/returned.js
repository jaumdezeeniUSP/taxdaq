// Payments of leniency agreements to the health funds of towns, from
// data/leniency.json. The panel names a fund as "FMS - Town/UF".
const fund = /^FMS - (.+)\/([A-Z]{2})$/;

// The panel drops small words, accents and apostrophes that the other file has.
const key = (name, state) =>
  name
    .normalize("NFD")
    .replace(/[^A-Za-z ]/g, "")
    .toLowerCase()
    .split(" ")
    .filter((word) => word && !/^(da|das|de|do|dos|e)$/.test(word))
    .join("") +
  "/" +
  state;

// One row for each payment, the largest first. `code` is missing when no town
// of that state, or more than one, has the name. The payment is still listed.
export function returned(data, towns) {
  const codes = new Map();
  for (const [code, { name, state }] of Object.entries(towns)) {
    const k = key(name, state);
    codes.set(k, codes.has(k) ? null : code);
  }
  return data.agreements
    .flatMap(({ number, payments }) =>
      payments.flatMap(({ date, to, value }) => {
        const match = data.recipients[to] === "returned" && to.match(fund);
        if (!match) return [];
        const [, name, state] = match;
        const code = codes.get(key(name, state));
        return [
          {
            agreement: number,
            date,
            value,
            state,
            name: code ? towns[code].name : name,
            ...(code && { code }),
          },
        ];
      }),
    )
    .sort((a, b) => b.value - a.value);
}
