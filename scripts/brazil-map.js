// Rebuilds data/brazil-map.json, one SVG path for each state, from the IBGE
// map. Usage: node scripts/brazil-map.js
import { writeFileSync } from "node:fs";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";

const source =
  "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=UF&formato=application/json&qualidade=minima";
const states = {
  11: "RO",
  12: "AC",
  13: "AM",
  14: "RR",
  15: "PA",
  16: "AP",
  17: "TO",
  21: "MA",
  22: "PI",
  23: "CE",
  24: "RN",
  25: "PB",
  26: "PE",
  27: "AL",
  28: "SE",
  29: "BA",
  31: "MG",
  32: "ES",
  33: "RJ",
  35: "SP",
  41: "PR",
  42: "SC",
  43: "RS",
  50: "MS",
  51: "MT",
  52: "GO",
  53: "DF",
};
const response = await fetch(source);
if (!response.ok) throw Error("IBGE map " + response.status);
const map = await response.json();
const shapes = feature(map, Object.values(map.objects)[0]);
// Rings in the other order would paint the whole globe except the state.
const area = (ring) =>
  ring.reduce((sum, [x, y], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    return sum + x * b - a * y;
  }, 0);
for (const { geometry } of shapes.features)
  for (const polygon of geometry.type === "Polygon"
    ? [geometry.coordinates]
    : geometry.coordinates)
    polygon.forEach((ring, i) => {
      if (area(ring) > 0 === (i === 0)) ring.reverse();
    });
// Small ocean islands far to the east would shrink the mainland.
const box = {
  type: "MultiPoint",
  coordinates: [
    [-74, 5.3],
    [-34.7, -33.8],
  ],
};
const draw = geoPath(
  geoMercator().fitExtent(
    [
      [4, 4],
      [596, 596],
    ],
    box,
  ),
).digits(1);
const paths = Object.fromEntries(
  shapes.features
    .map((f) => [states[f.properties.codarea], draw(f)])
    .sort(([a], [b]) => a.localeCompare(b)),
);
if (Object.keys(paths).length !== 27 || paths.undefined)
  throw Error("Unexpected states");
writeFileSync("data/brazil-map.json", JSON.stringify(paths, null, 1) + "\n");
