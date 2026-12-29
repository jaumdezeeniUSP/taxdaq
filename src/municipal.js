// Towns drawn at random. The page and the Worker share this list.
export const towns = [
  ["sud-mennucci", "Sud Mennucci", "SP"],
  ["ribeira", "Ribeira", "SP"],
  ["ourem", "Ourém", "PA"],
  ["chuvisca", "Chuvisca", "RS"],
  ["camocim", "Camocim", "CE"],
  ["alagoa", "Alagoa", "MG"],
  ["francisco-dantas", "Francisco Dantas", "RN"],
  ["divinesia", "Divinésia", "MG"],
  ["macapa", "Macapá", "AP"],
  ["formosa", "Formosa", "GO"],
];

// The last public step, from the most to the least settled.
const steps = {
  completed: [
    "CONCLUÍDO",
    "PRESTAÇÃO DE CONTAS APROVADA",
    "PRESTAÇÃO DE CONTAS APROVADA COM RESSALVAS",
  ],
  suspended: ["INADIMPLÊNCIA SUSPENSA"],
  overdue: ["INADIMPLENTE", "PRESTAÇÃO DE CONTAS REJEITADA"],
  closed: [
    "ARQUIVADO",
    "BAIXADO",
    "CANCELADO",
    "CONVÊNIO ANULADO",
    "EXCLUÍDO",
    "RESCINDIDO",
  ],
};
export const order = [...Object.keys(steps), "open", "none"];
export function step(status) {
  if (!status) return "none";
  // A word the government adds later is shown as open, never as settled.
  return (
    Object.keys(steps).find((key) => steps[key].includes(status)) ?? "open"
  );
}

function count(items, rows) {
  const total = Object.fromEntries(order.map((key) => [key, 0]));
  for (const item of items)
    total[step(rows[item.agreement]?.status)] += item.findings.length;
  return total;
}

// What one page needs: totals for every town, and the detail of one.
export function view(data, feed, checked, slug) {
  const list = data.towns.map(({ items, ...town }) => ({
    ...town,
    findings: items.reduce((sum, item) => sum + item.findings.length, 0),
    steps: count(items, feed.rows),
  }));
  const where = (agreement) =>
    data.towns
      .filter((town) => town.items.some((i) => i.agreement === agreement))
      .map((town) => town.slug);
  const town = slug && data.towns.find((t) => t.slug === slug);
  return {
    date: feed.date,
    checked,
    since: data.checked,
    list,
    changes: feed.changes
      .map((change) => ({ ...change, towns: where(change.agreement) }))
      .filter((change) => !slug || change.towns.includes(slug)),
    ...(town && {
      items: town.items.map((item) => ({
        ...item,
        ...(item.agreement && {
          record: {
            ...data.agreements[item.agreement],
            ...feed.rows[item.agreement],
          },
        }),
      })),
    }),
  };
}
