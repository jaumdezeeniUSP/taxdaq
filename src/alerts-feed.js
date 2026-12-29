import { amount, download, iso, scan } from "./municipal-feed.js";
import { collector } from "./alerts.js";

// What an agreement is for, as the file prints it. Old rows fill the rest of
// the field with lines and the name of whoever typed them.
const purpose = (text) => {
  const clean = text
    .split("___")[0]
    .replace(/\s+/g, " ")
    .replace(/^[\s-]+/, "")
    .trim();
  return clean.length > 180 ? clean.slice(0, 179).trimEnd() + "…" : clean;
};

export async function fetchAlerts(date, loadOld, names, get) {
  const file = await download(date, get);
  if (!file) return null;
  const found = collector(file.date, await loadOld());
  await scan(
    file.body,
    {
      state: "UF",
      town: "CÓDIGO SIAFI MUNICÍPIO",
      name: "NOME MUNICÍPIO",
      status: "SITUAÇÃO CONVÊNIO",
      purpose: "OBJETO DO CONVÊNIO",
      agency: "NOME ÓRGÃO SUPERIOR",
      kind: "TIPO CONVENENTE",
      released: "VALOR LIBERADO",
      end: "DATA FINAL VIGÊNCIA",
    },
    (number, row, at) => {
      // The column for level of government also calls charities, companies and
      // people "Municipal". Only this one means a town hall.
      if (row[at.kind] !== "Administração Pública Municipal") return;
      // A few rows have no place at all, or print "EX" for abroad.
      if (!/^[A-Z]{2}$/.test(row[at.state]) || row[at.state] === "EX") return;
      const released = amount(row[at.released]);
      if (!Number.isFinite(released)) throw Error("Bad amount in " + number);
      found.take({
        number,
        state: row[at.state],
        town: row[at.town],
        name: names[row[at.town]] ?? row[at.name],
        status: row[at.status],
        purpose: purpose(row[at.purpose]),
        agency: row[at.agency],
        released,
        end: iso(row[at.end]),
      });
    },
  );
  const result = found.finish();
  if (Object.keys(result.index.towns).length < 5000)
    throw Error("Incomplete national file");
  return result;
}
