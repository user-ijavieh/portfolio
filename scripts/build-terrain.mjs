// Genera el relieve de Tenerife que usa la intro.
//
//   node scripts/build-terrain.mjs [carpeta-de-teselas]
//
// Fuente: Terrain Tiles (AWS Open Data), que para esta zona sirve EU-DEM
// (Copernicus) y GMTED2010 (USGS). Las teselas se guardan en la carpeta indicada
// o en la temporal del sistema; al repo solo van los dos ficheros de salida:
//
//   public/data/tenerife.bin                            alturas (gzip, Int16 en deltas)
//   src/app/shared/terrain/tenerife.ts   medidas, cumbre y ruta
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const TILES = process.argv[2] ?? path.join(os.tmpdir(), 'tenerife-tiles');
const ZOOM = 11;
const BOUNDS = { west: -17.03, east: -15.98, south: 27.9, north: 28.69 };
const WIDTH = 720;
const HEIGHT_UNIT = 2; // metros por paso
const SEA_UNIT = 0.25; // celdas por paso

// ── Mercator ────────────────────────────────────────────────────────────────
const WORLD = 2 ** ZOOM * 256;
const lonToPx = (lon) => ((lon + 180) / 360) * WORLD;
const latToPx = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * WORLD;

const px0 = lonToPx(BOUNDS.west);
const py0 = latToPx(BOUNDS.north);
const scale = (lonToPx(BOUNDS.east) - px0) / WIDTH;
const HEIGHT = Math.round((latToPx(BOUNDS.south) - py0) / scale);
const toGrid = (lon, lat) => [(lonToPx(lon) - px0) / scale, (latToPx(lat) - py0) / scale];
const cellMeters = (scale * 40075016.686 * Math.cos((28.29 * Math.PI) / 180)) / WORLD;

// ── Teselas ─────────────────────────────────────────────────────────────────
function decodePng(buf) {
  let w, h, channels;
  const idat = [];
  for (let p = 8; p < buf.length;) {
    const size = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + size);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] || ![2, 6].includes(data[9]))
        throw new Error('PNG no soportado');
      channels = data[9] === 2 ? 3 : 4;
    } else if (type === 'IDAT') idat.push(data);
    p += 12 + size;
  }
  const stride = w * channels;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const o = y * stride + i;
      const a = i >= channels ? out[o - channels] : 0;
      const b = y ? out[o - stride] : 0;
      const c = y && i >= channels ? out[o - stride - channels] : 0;
      let v = raw[y * (stride + 1) + 1 + i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const e = a + b - c;
        const [da, db, dc] = [Math.abs(e - a), Math.abs(e - b), Math.abs(e - c)];
        v += da <= db && da <= dc ? a : db <= dc ? b : c;
      }
      out[o] = v & 255;
    }
  }
  return { channels, data: out };
}

const tiles = new Map();
async function loadTile(x, y) {
  const file = path.join(TILES, `${x}_${y}.png`);
  if (!fs.existsSync(file)) {
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  tiles.set(`${x}_${y}`, decodePng(fs.readFileSync(file)));
}

fs.mkdirSync(TILES, { recursive: true });
const pending = [];
for (let x = px0 >> 8; x <= (px0 + WIDTH * scale) >> 8; x++)
  for (let y = py0 >> 8; y <= (py0 + HEIGHT * scale) >> 8; y++) pending.push(loadTile(x, y));
await Promise.all(pending);

function sample(x, y) {
  const { channels, data } = tiles.get(`${x >> 8}_${y >> 8}`);
  const i = ((y & 255) * 256 + (x & 255)) * channels;
  return data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
}

// ── Malla ───────────────────────────────────────────────────────────────────
const land = new Float32Array(WIDTH * HEIGHT);
let peak = 0;
for (let y = 0; y < HEIGHT; y++) {
  for (let x = 0; x < WIDTH; x++) {
    let sum = 0;
    let n = 0;
    for (let j = Math.floor(py0 + y * scale); j < py0 + (y + 1) * scale; j++)
      for (let i = Math.floor(px0 + x * scale); i < px0 + (x + 1) * scale; i++, n++)
        sum += sample(i, j);
    const at = y * WIDTH + x;
    land[at] = Math.max(0, sum / n);
    if (land[at] > land[peak]) peak = at;
  }
}

// Solo la isla: descarta islotes y ruido inundando desde la cumbre.
const island = new Uint8Array(land.length);
for (const stack = [peak]; stack.length;) {
  const at = stack.pop();
  if (island[at] || land[at] < 1) continue;
  island[at] = 1;
  stack.push(at - 1, at + 1, at - WIDTH, at + WIDTH);
}

// En el mar guardamos la distancia a la costa (en celdas, negativa).
const INF = 1e6;
const dist = Float32Array.from(island, (v) => (v ? 0 : INF));
const relax = (at, x, y, dx, dy) => {
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= WIDTH || ny >= HEIGHT) return;
  dist[at] = Math.min(dist[at], dist[ny * WIDTH + nx] + Math.hypot(dx, dy));
};
const NEAR = [
  [-1, 0],
  [0, -1],
  [-1, -1],
  [1, -1],
  [-2, -1],
  [-1, -2],
  [1, -2],
  [2, -1],
];
for (let y = 0; y < HEIGHT; y++)
  for (let x = 0; x < WIDTH; x++) for (const [dx, dy] of NEAR) relax(y * WIDTH + x, x, y, dx, dy);
for (let y = HEIGHT - 1; y >= 0; y--)
  for (let x = WIDTH - 1; x >= 0; x--)
    for (const [dx, dy] of NEAR) relax(y * WIDTH + x, x, y, -dx, -dy);

const units = new Int16Array(land.length);
for (let i = 0; i < land.length; i++)
  units[i] = island[i]
    ? Math.max(1, Math.round(land[i] / HEIGHT_UNIT))
    : -Math.round(dist[i] / SEA_UNIT);

// ── Ruta de ejemplo: camino de menor coste sobre el relieve ─────────────────
const STOPS = [
  [-16.262, 28.462], // Santa Cruz
  [-16.372, 28.352], // Candelaria
  [-16.411, 28.312], // Güímar
  [-16.576, 28.119], // Granadilla
  [-16.716, 28.055], // Los Cristianos
  [-16.725, 28.122], // Adeje
  [-16.813, 28.182], // Playa San Juan
  [-16.838, 28.243], // Los Gigantes
];

function cheapestPath(from, to) {
  const start = Math.round(from[1]) * WIDTH + Math.round(from[0]);
  const goal = Math.round(to[1]) * WIDTH + Math.round(to[0]);
  const cost = new Float64Array(land.length).fill(Infinity);
  const prev = new Int32Array(land.length).fill(-1);
  const heap = [[0, start]];
  cost[start] = 0;
  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i && heap[(i - 1) >> 1][0] > heap[i][0]) {
      const p = (i - 1) >> 1;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [c, at] = pop();
    if (at === goal) break;
    if (c > cost[at]) continue;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const to = at + dy * WIDTH + dx;
        if (to === at || !island[to]) continue;
        const run = Math.hypot(dx, dy);
        const slope = Math.abs(land[to] - land[at]) / (run * cellMeters);
        const shore =
          dist[to + 2] || dist[to - 2] || dist[to + 2 * WIDTH] || dist[to - 2 * WIDTH] ? 2 : 0;
        const next = c + run * (1 + 60 * slope * slope + land[to] / 900 + shore);
        if (next < cost[to]) {
          cost[to] = next;
          prev[to] = at;
          push([next, to]);
        }
      }
    }
  }
  if (cost[goal] === Infinity) throw new Error(`sin camino hasta ${to}`);
  const out = [];
  for (let at = goal; at !== -1; at = prev[at]) out.push([at % WIDTH, Math.floor(at / WIDTH)]);
  return out.reverse();
}

const nearestLand = ([gx, gy]) => {
  let best = null;
  for (let y = Math.floor(gy) - 12; y <= gy + 12; y++)
    for (let x = Math.floor(gx) - 12; x <= gx + 12; x++) {
      const d = Math.hypot(x - gx, y - gy);
      if (island[y * WIDTH + x] && (!best || d < best[2])) best = [x, y, d];
    }
  if (!best) throw new Error(`parada en el mar: ${gx},${gy}`);
  return best;
};
const stops = STOPS.map(([lon, lat]) => nearestLand(toGrid(lon, lat)));
const cells = [stops[0].slice(0, 2)];
const stopIndex = [0];
for (let i = 1; i < stops.length; i++) {
  cells.push(...cheapestPath(stops[i - 1], stops[i]).slice(1));
  stopIndex.push(cells.length - 1);
}
// Suaviza los escalones de la malla y deja un punto cada tres celdas, sin mover las paradas.
const smooth = cells.map((p, i) => {
  if (stopIndex.includes(i)) return p;
  const near = cells.slice(Math.max(0, i - 3), i + 4);
  return [0, 1].map((k) => near.reduce((s, q) => s + q[k], 0) / near.length);
});
const route = [];
const routeStops = [];
smooth.forEach((p, i) => {
  const stop = stopIndex.includes(i);
  if (!stop && i % 3) return;
  if (stop) routeStops.push(route.length);
  route.push(p.map((v) => +v.toFixed(1)));
});

for (const [x, y] of route)
  if (!island[Math.round(y) * WIDTH + Math.round(x)])
    throw new Error(`la ruta pisa el mar en ${x},${y}`);

// ── Salida ──────────────────────────────────────────────────────────────────
const deltas = new Int16Array(units.length);
for (let y = 0; y < HEIGHT; y++)
  for (let x = 0; x < WIDTH; x++) {
    const at = y * WIDTH + x;
    deltas[at] = units[at] - (x ? units[at - 1] : 0);
  }
// Primero todos los bytes bajos y luego los altos: comprime bastante mejor.
const bytes = new Uint8Array(deltas.buffer);
const planes = new Uint8Array(bytes.length);
for (let i = 0; i < deltas.length; i++) {
  planes[i] = bytes[2 * i];
  planes[deltas.length + i] = bytes[2 * i + 1];
}
const bin = zlib.gzipSync(planes, { level: 9 });
fs.writeFileSync(path.join(ROOT, 'public/data/tenerife.bin'), bin);
fs.writeFileSync(
  path.join(ROOT, 'src/app/shared/terrain/tenerife.ts'),
  `// Generado por scripts/build-terrain.mjs. No editar a mano.
export const TENERIFE = {
  url: 'data/tenerife.bin',
  width: ${WIDTH},
  height: ${HEIGHT},
  /** Metros que mide el lado de una celda. */
  cellMeters: ${cellMeters.toFixed(2)},
  /** Metros por cada unidad de altura guardada. */
  heightUnit: ${HEIGHT_UNIT},
  /** En el mar (valores negativos), celdas hasta la costa por unidad. */
  seaUnit: ${SEA_UNIT},
  /** Límites en grados (proyección Mercator). */
  bounds: { west: ${BOUNDS.west}, east: ${BOUNDS.east}, north: ${BOUNDS.north} },
  /** Celda de la cumbre del Teide. */
  summit: [${peak % WIDTH}, ${Math.floor(peak / WIDTH)}] as [number, number],
  /** Ruta de ejemplo en celdas: x, y, x, y… */
  // prettier-ignore
  route: [${route.flat().join(', ')}],
  /** Índices de los puntos de la ruta que son paradas. */
  stops: [${routeStops.join(', ')}],
};
`,
);
console.log({
  WIDTH,
  HEIGHT,
  cellMeters,
  peak: land[peak],
  KB: Math.round(bin.length / 1024),
  points: route.length,
  routeStops,
});
