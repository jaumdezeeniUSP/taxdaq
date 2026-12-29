// The state of each agreement cited in the audits, from the open file the
// federal government publishes for every agreement in Brazil. The file is a
// ZIP of about 70 MB. It is read as a stream and only the rows we follow are
// kept, so a Worker never holds it in memory.
const page = "https://portaldatransparencia.gov.br/download-de-dados/convenios";
const archive = (stamp) =>
  "https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/convenios/" +
  stamp +
  "_Convenios.zip";

// The file server refuses requests that do not name the client.
const headers = { "User-Agent": "TAXDAQ/1.0 (+https://taxdaq.org/sources)" };

export function latest(html) {
  const days = [
    ...html.matchAll(
      /"ano"\s*:\s*"(\d{4})",\s*"mes"\s*:\s*"(\d\d)",\s*"dia"\s*:\s*"(\d\d)"/g,
    ),
  ].map((m) => m.slice(1).join("-"));
  if (!days.length) throw Error("No date on the open data page");
  return days.sort().at(-1);
}

// Yields the bytes of the first file in a ZIP.
async function* unzip(body) {
  const reader = body.getReader();
  let head = new Uint8Array(0),
    left;
  const source = new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        if (left !== 0) throw Error("The file ended early");
        return controller.close();
      }
      let bytes = value;
      if (left === undefined) {
        const joined = new Uint8Array(head.length + bytes.length);
        joined.set(head);
        joined.set(bytes, head.length);
        head = joined;
        const view = new DataView(joined.buffer);
        const start =
          joined.length < 30
            ? Infinity
            : 30 + view.getUint16(26, true) + view.getUint16(28, true);
        if (joined.length <= start) return controller.enqueue(new Uint8Array());
        const size = view.getUint32(18, true);
        if (
          view.getUint32(0, true) !== 0x04034b50 ||
          view.getUint16(8, true) !== 8 ||
          !size ||
          size === 0xffffffff
        )
          throw Error("Unexpected ZIP format");
        left = size;
        bytes = joined.subarray(start);
      }
      bytes = bytes.subarray(0, left);
      left -= bytes.length;
      controller.enqueue(bytes.slice());
      if (left === 0) {
        controller.close();
        reader.cancel().catch(() => {});
      }
    },
  });
  const output = source
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  for (;;) {
    const { done, value } = await output.read();
    if (done) return;
    yield value;
  }
}

const cells = (line) => line.trim().replace(/^"|"$/g, "").split('";"');
const amount = (text) => Number(text.replaceAll(".", "").replace(",", "."));
const iso = (text) => text.split("/").reverse().join("-") || null;

export async function readAgreements(body, wanted) {
  const numbers = new Set(wanted),
    rows = {},
    decoder = new TextDecoder("latin1");
  let columns,
    rest = "";
  function take(line) {
    if (!columns) {
      const names = cells(line);
      columns = Object.fromEntries(
        Object.entries({
          status: "SITUAÇÃO CONVÊNIO",
          value: "VALOR CONVÊNIO",
          released: "VALOR LIBERADO",
          end: "DATA FINAL VIGÊNCIA",
        }).map(([key, name]) => {
          const index = names.indexOf(name);
          if (index < 0) throw Error("Missing column " + name);
          return [key, index];
        }),
      );
      return;
    }
    const number = line.slice(1, line.indexOf('"', 1));
    if (!numbers.has(number)) return;
    const row = cells(line);
    rows[number] = {
      status: row[columns.status],
      value: amount(row[columns.value]),
      released: amount(row[columns.released]),
      end: iso(row[columns.end]),
    };
  }
  for await (const bytes of unzip(body)) {
    const lines = (rest + decoder.decode(bytes, { stream: true })).split("\n");
    rest = lines.pop();
    lines.forEach(take);
  }
  if (rest) take(rest);
  const missing = wanted.filter(
    (n) => !rows[n]?.status || !Number.isFinite(rows[n].value),
  );
  if (missing.length) throw Error("Agreements not found: " + missing.join(" "));
  return rows;
}

// Every change of status is kept with the date of the file that showed it.
export function merge(old, date, rows) {
  const changes = Object.entries(rows)
    .filter(([n, row]) => old.rows[n] && old.rows[n].status !== row.status)
    .map(([agreement, row]) => ({
      agreement,
      date,
      from: old.rows[agreement].status,
      to: row.status,
    }));
  return { date, rows, changes: [...changes, ...old.changes] };
}

export async function fetchMunicipal(old, wanted, get = fetch) {
  const index = await get(page, {
    headers,
    signal: AbortSignal.timeout(30000),
  });
  if (!index.ok) throw Error("Open data page " + index.status);
  const date = latest(await index.text());
  if (date < old.date) throw Error("Older file than the one already read");
  if (date === old.date && wanted.every((n) => old.rows[n])) return old;
  const file = await get(archive(date.replaceAll("-", "")), { headers });
  if (!file.ok) throw Error("Agreements file " + file.status);
  return merge(old, date, await readAgreements(file.body, wanted));
}
