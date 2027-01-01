import { normalize, parseEnglishAmount, parseReal } from "./locale.js";

// Fewer different buyers than this and the page says the evidence is thin.
export const enoughBuyers = 10;
export const regions = {
  N: ["North", "Norte"],
  NE: ["Northeast", "Nordeste"],
  CO: ["Central-West", "Centro-Oeste"],
  SE: ["Southeast", "Sudeste"],
  S: ["South", "Sul"],
};
const forms = {
  comprimido: ["tablet", "comprimido"],
  capsula: ["capsule", "cápsula"],
  dragea: ["coated tablet", "drágea"],
  frasco: ["bottle", "frasco"],
  "frasco-ampola": ["vial", "frasco-ampola"],
  ampola: ["ampoule", "ampola"],
  bisnaga: ["tube", "bisnaga"],
  tubo: ["tube", "tubo"],
  bolsa: ["bag", "bolsa"],
  seringa: ["syringe", "seringa"],
  tubete: ["cartridge", "tubete"],
  sache: ["sachet", "sachê"],
  envelope: ["sachet", "envelope"],
  embalagem: ["package", "embalagem"],
  flaconete: ["small bottle", "flaconete"],
  pote: ["jar", "pote"],
  supositorio: ["suppository", "supositório"],
  pastilha: ["lozenge", "pastilha"],
};

export function unitName(unit, pt) {
  const [form, ...content] = unit.split(" ");
  const name = forms[form.toLowerCase()]?.[pt ? 1 : 0] ?? form.toLowerCase();
  const size = content.join(" ").replace(" mcl", " µl");
  return size ? name + (pt ? " de " : " of ") + size : name;
}

export function read(data) {
  return data.medicines.map((row) => {
    const [code, unit, name, logs, slope, seen, usual] = row;
    const [buyers, purchases, latest, ceiling, records] = row.slice(7);
    return {
      id: code + "-" + normalize(unit).replaceAll(" ", "-"),
      ...{ code, unit, name, logs, slope, seen, usual },
      ...{ buyers, purchases, latest, records },
      ceiling: ceiling && {
        low: ceiling[0],
        high: ceiling[1],
        products: ceiling[2],
      },
      key: key(name + " " + unit),
    };
  });
}

// Portuguese and English names of a medicine mostly differ in spelling:
// simvastatin and sinvastatina, amoxicillin and amoxicilina.
const other = {
  acetaminophen: "paracetamol",
  albuterol: "salbutamol",
  aspirin: "acetilsalicilico",
  aas: "acetilsalicilico",
  saline: "cloreto sodio",
  penicillin: "benzilpenicilina",
  adrenalina: "epinefrina",
  adrenaline: "epinefrina",
  noradrenalina: "norepinefrina",
  isofana: "nph",
};
// English names of salts. A cut ending finds both forms in the catalog.
const englishSalts = {
  hydrochloride: "cloridrato",
  dihydrochloride: "dicloridrato",
  hydrobromide: "bromidrato",
  chloride: "cloreto",
  bromide: "brometo",
  tartrate: "tartarato",
  ferrous: "ferroso",
  sodium: "sodi",
  potassium: "potassi",
  calcium: "calci",
  magnesium: "magnesi",
  hcl: "cloridrato",
};
const names = new Map(Object.entries({ ...other, ...englishSalts }));
const links = /^(de|do|da|dos|das|e|com|of|and|with)$/;
// Salts, metals and water, as key() writes them. Alone they name no medicine.
const salt =
  /^((hemi|mono|di|bi|tri)?(cloridrat|bromidrat|hidrobromet|maleat|besilat|mesilat|tosilat|sulfat|sucinat|tartarat|hidrogenotartarat|fumarat|citrat|fosfat|acetat|nitrat|oxalat|xinafoat|furoat|propionat|pidolat|lactat|gluconat|pamoat|benzoat|carbonat|cloret|bromet)o?|(di)?(sodi|potasi|calci|magnesi)[oc]?|zinco?)$/;
const water = /dratad[oa]?$|^(hemi|mono|di|tri)$/;
const phrases = Object.entries({
  "soro fisiologico": "cloreto sodio 0,9",
  "penicilina g": "benzilpenicilina",
  "penicillin g": "benzilpenicilina",
  "vitamin[a]? c": "acido ascorbico",
  "vitamin[a]? e": "racealfatocoferol",
}).map(([from, to]) => [new RegExp(`\\b${from}\\b`), to]);
export function key(text) {
  return normalize(text)
    .replace(/(\d)[.,](\d{1,2})(?!\d)/g, "$1,$2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z]{4})(\d)/g, "$1 $2")
    .replace(/[a-z]+/g, (word) =>
      word
        .replace(/ph/g, "f")
        .replace(/th/g, "t")
        .replace(/ch/g, "c")
        .replace(/y/g, "i")
        .replace(/w/g, "v")
        .replace(/k/g, "c")
        .replace(/m(?=[^aeioumpb])/g, "n")
        .replace(/(.)\1+/g, "$1"),
    );
}

// A comma stays only inside a number: "0,5" is one word, "3350," is not.
const tokens = (text) =>
  text
    .replace(/,(?!\d)/g, " ")
    .split(/[^a-z0-9,]+/)
    .filter(Boolean);

function terms(text) {
  let plain = normalize(text).replace(/\s+/g, " ").trim();
  for (const [from, to] of phrases) plain = plain.replace(from, to);
  const words = tokens(
    key(plain.replace(/[a-z]+/g, (word) => names.get(word) ?? word)),
  );
  // The catalog writes "metformina cloridrato", people write
  // "cloridrato de metformina".
  const named = words.filter((w) => !links.test(w));
  // An ending can differ: omeprazole, omeprazol.
  return (named.length ? named : words).map((w) =>
    w.length > 5 ? w.replace(/[aeo]$/, "") : w,
  );
}

function matching(list, words) {
  if (!words.length) return [];
  const main = words.filter((w) => /^[a-z]/.test(w) && !salt.test(w));
  const starts = (m) =>
    (main.length ? main : words).some((w) => m.key.startsWith(w));
  return list
    .filter((m) => {
      const own = tokens(m.key);
      return words.every((w) =>
        own.some((o) => (/^\d/.test(w) ? o === w : o.startsWith(w))),
      );
    })
    .sort(
      (a, b) =>
        starts(b) - starts(a) ||
        // The medicine alone before its combinations with others.
        a.key.includes("asociad") - b.key.includes("asociad") ||
        b.buyers - a.buyers,
    );
}

// Often the catalog leaves the water or the salt out. If the full name finds
// nothing, look without them. Another salt can be another medicine, so the page
// has to say when the salt was left out.
export function lookup(list, text, limit = 8) {
  const words = terms(text);
  const dry = words.filter((w) => !water.test(w));
  const bare = dry.filter((w) => !salt.test(w));
  for (const [tried, noSalt] of [
    [words, false],
    [dry, false],
    [bare.some((w) => /^[a-z]{3}/.test(w)) ? bare : [], true],
  ]) {
    const found = matching(list, tried).slice(0, limit);
    if (found.length) return { found, noSalt };
  }
  return { found: [], noSalt: false };
}

// A name can match two parts of a combination: "maleato de timolol" is not
// timolol with brinzolamide.
export const combined = (medicine) => /assoc|\+/i.test(medicine.name);

export const search = (list, text, limit) => lookup(list, text, limit).found;

// The middle half of prices for this quantity. Outside the quantities seen we
// use the nearest one seen, because nothing supports a wider guess.
export function range(medicine, quantity, step = 0) {
  const [least, most] = medicine.seen;
  const used = Math.min(most, Math.max(least, quantity));
  const [low, middle, high] = medicine.logs.map((v) =>
    Math.exp(v + medicine.slope * Math.log(used) + step),
  );
  return { low, middle, high, used, clamped: used !== quantity };
}

export const thin = (medicine) => medicine.buyers < enoughBuyers;

// The list of ceilings can miss a product. If normal prices are above every
// ceiling we found, the ceiling says nothing about one price.
export function ceilingHolds(medicine, fair) {
  if (!medicine.ceiling) return false;
  const usual = range(medicine, medicine.usual).middle;
  return Math.max(fair.middle, usual) <= medicine.ceiling.high;
}

// No price has thousands after a zero, so "0.069" is a decimal in both languages.
export function priceTyped(text, pt) {
  const plain = text.replace("R$", "").trim();
  if (/^0[.,]\d+$/.test(plain)) return Number(plain.replace(",", "."));
  return (pt ? parseReal : parseEnglishAmount)(plain);
}

// Where a price falls. Ten times the middle is more often a box than a unit.
export function place(price, { low, middle, high }, ceiling) {
  if (!(price > 0)) return null;
  if (price >= 10 * middle || price <= middle / 10) return "unit";
  if (ceiling && price > ceiling.high)
    return price >= low && price <= high ? "ceiling inside" : "ceiling";
  return price < low ? "below" : price > high ? "above" : "inside";
}

export const unitCount = (n, pt, num) =>
  num(n) + (pt ? " unidade" : " unit") + (n === 1 ? "" : "s");

const sizes = [
  [10, "under 10 units", ["under 10 units", "menos de 10 unidades"]],
  [100, "10 to 99 units", ["10 to 99 units", "10 a 99 unidades"]],
  [500, "100 to 499 units", ["100 to 499 units", "100 a 499 unidades"]],
];
const noSeller = (study) =>
  study["no seller"]["other items, matched by text (added after a review)"];
export const unsold = (study, from) =>
  noSeller(study)["by estimate"].find(
    (r) => r["estimate over reference"][0] === from,
  ).unsold;
export const bySize = (study) =>
  study["by size and kind of purchase (added after a review)"];

// Every warning about this range. The page shows them and the copied text
// carries them, so the purchase file never says more than the screen.
export function warnings(medicine, quantity, fair, study, { pt, num }) {
  const t = (en, br) => (pt ? br : en);
  const percent = (share) => num(100 * share) + "%";
  const real = bySize(study);
  const found = [];
  if (fair.clamped)
    found.push(
      t(
        `Few purchases had ${unitCount(quantity, pt, num)}. The range is for ${unitCount(fair.used, pt, num)}, the nearest we can support.`,
        `Quase ninguém comprou ${unitCount(quantity, pt, num)}. A faixa vale para ${unitCount(fair.used, pt, num)}, a quantidade mais próxima que os dados sustentam.`,
      ),
    );
  if (thin(medicine))
    found.push(
      t(
        `Thin evidence: only ${medicine.buyers} buyers. Look for other prices too.`,
        `Poucos dados: só ${medicine.buyers} compradores. Procure também outros preços.`,
      ),
    );
  const size = sizes.find(([limit]) => quantity < limit);
  if (size)
    found.push(
      t(
        `Small purchases: with ${size[2][0]}, ${percent(real[size[1]].above)} of real prices were above the range, not 25%. In direct purchases (no auction) under 500 units, ${percent(real["direct, under 500 units"].above)} were.`,
        `Compra pequena: com ${size[2][1]}, ${percent(real[size[1]].above)} dos preços reais ficaram acima da faixa, e não 25%. Na dispensa de licitação com menos de 500 unidades, foram ${percent(real["direct, under 500 units"].above)}.`,
      ),
    );
  else
    found.push(
      t(
        `In direct purchases (no auction) of 500 units or more, ${percent(real["direct, 500 units or more"].above)} of real prices were above the range, not 25%.`,
        `Na dispensa de licitação com 500 unidades ou mais, ${percent(real["direct, 500 units or more"].above)} dos preços reais ficaram acima da faixa, e não 25%.`,
      ),
    );
  if (medicine.ceiling && !ceilingHolds(medicine, fair))
    found.push(
      t(
        "The middle price is above the highest legal ceiling we found. We may have missed a product. Check the exact product in the CMED list.",
        "O preço mediano está acima do maior teto legal que encontramos. Pode faltar um produto na nossa busca. Confira o produto exato na lista da CMED.",
      ),
    );
  found.push(
    t(
      `Estimates just below the middle price found no seller in ${percent(unsold(study, 0.75))} of cases. At 1.25 to 1.5 times the middle, ${percent(unsold(study, 1.25))}. This is not proof of cause. An estimate made only from official price systems cannot be above their median (IN 65/2021, art. 6, § 6).`,
      `Com valor estimado pouco abaixo da mediana, ${percent(unsold(study, 0.75))} dos itens ficaram desertos ou fracassados. Entre 1,25 e 1,5 vez a mediana, ${percent(unsold(study, 1.25))}. Isso não prova a causa. Valor estimado só com sistemas oficiais de preços não pode passar da mediana deles (IN 65/2021, art. 6º, § 6º).`,
    ),
  );
  return found;
}

// The text for the purchase file. The quantity is the one the range is for.
export function copied(medicine, quantity, region, data, study, say) {
  const { pt, num, price, date } = say;
  const t = (en, br) => (pt ? br : en);
  const fair = range(medicine, quantity, data.regions[region] ?? 0);
  const count = unitCount(fair.used, pt, num);
  const where = regions[region]
    ? t(
        `, buyer in the ${regions[region][0]}`,
        `, comprador da região ${regions[region][1]}`,
      )
    : "";
  return [
    `${medicine.name} (CATMAT ${medicine.code}), ${unitName(medicine.unit, pt)}.`,
    t(
      `For ${count}${where}, the middle price is ${price(fair.middle)} per unit. Half of the prices are between ${price(fair.low)} and ${price(fair.high)}.`,
      `Para ${count}${where}, o preço mediano é ${price(fair.middle)} por unidade. Metade dos preços fica entre ${price(fair.low)} e ${price(fair.high)}.`,
    ),
    t(
      `Based on ${num(medicine.purchases)} items bought by ${num(medicine.buyers)} public buyers, from ${date(data.from)} to ${date(data.to)}. The latest is from ${date(medicine.latest)}.`,
      `Base: ${num(medicine.purchases)} itens comprados por ${num(medicine.buyers)} compradores públicos, de ${date(data.from)} a ${date(data.to)}. O mais recente é de ${date(medicine.latest)}.`,
    ),
    t("Warnings:", "Avisos:"),
    ...warnings(medicine, quantity, fair, study, say),
    t(
      "The price is adjusted for quantity and region. Sources: Compras.gov.br and Banco de Preços em Saúde. Check the original records before you use it.",
      "Preço ajustado por quantidade e região. Fontes: Compras.gov.br e Banco de Preços em Saúde. Confira os registros originais antes de usar.",
    ),
  ].join(" ");
}

// A tablet can cost four cents, so small prices need more digits.
export const digits = (value) => (value < 1 ? 4 : 2);

export const recordLink = (id) =>
  "https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=" +
  id;
export const rowsLink = (code) =>
  "https://dadosabertos.compras.gov.br/modulo-pesquisa-preco/1.1_consultarMaterial_CSV?pagina=1&tamanhoPagina=500&tipo=codigoItemCatalogo&codigo=" +
  code;
