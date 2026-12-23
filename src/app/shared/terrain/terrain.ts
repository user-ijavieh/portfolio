import { TENERIFE } from './tenerife';

/**
 * En el mar la malla guarda la distancia a la costa. La pasamos a una escala
 * parecida a la de los metros para que la costa quede justo en el cero.
 */
export const SEA_SCALE = 10;

/** Alturas en metros; en el mar, distancia a la costa (celdas) × -SEA_SCALE. */
export function decodeTerrain(planes: Uint8Array): Float32Array {
  const { width, height, heightUnit, seaUnit } = TENERIFE;
  const size = width * height;
  if (planes.length !== size * 2) {
    throw new Error(`Relieve incompleto: ${planes.length} bytes`);
  }

  const out = new Float32Array(size);
  let value = 0;
  for (let i = 0; i < size; i++) {
    const delta = ((planes[i] | (planes[size + i] << 8)) << 16) >> 16;
    value = i % width ? value + delta : delta;
    out[i] = value > 0 ? value * heightUnit : value * seaUnit * SEA_SCALE;
  }
  return out;
}

let loading: Promise<Float32Array> | undefined;

/** Descarga el relieve una sola vez, aunque lo pidan varias secciones. */
export function loadTerrain(): Promise<Float32Array> {
  loading ??= fetchTerrain().catch((error) => {
    loading = undefined; // que se pueda reintentar
    throw error;
  });
  return loading;
}

async function fetchTerrain(): Promise<Float32Array> {
  const res = await fetch(new URL(TENERIFE.url, document.baseURI));
  if (!res.ok || !res.body) throw new Error(`Relieve no disponible: ${res.status}`);
  const plain = res.body.pipeThrough(new DecompressionStream('gzip'));
  return decodeTerrain(new Uint8Array(await new Response(plain).arrayBuffer()));
}

/** Altura interpolada en coordenadas de celda. */
export function heightAt(heights: Float32Array, x: number, y: number): number {
  const { width, height } = TENERIFE;
  const cx = Math.min(Math.max(x, 0), width - 1.001);
  const cy = Math.min(Math.max(y, 0), height - 1.001);
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const fx = cx - ix;
  const fy = cy - iy;
  const at = iy * width + ix;
  const top = heights[at] * (1 - fx) + heights[at + 1] * fx;
  const bottom = heights[at + width] * (1 - fx) + heights[at + width + 1] * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Celda de la malla que corresponde a unas coordenadas en grados. */
export function toCell(lon: number, lat: number): [number, number] {
  const { bounds, width } = TENERIFE;
  const mercator = (deg: number) => Math.asinh(Math.tan((deg * Math.PI) / 180));
  const cellsPerDegree = width / (bounds.east - bounds.west);
  return [
    (lon - bounds.west) * cellsPerDegree,
    ((mercator(bounds.north) - mercator(lat)) * cellsPerDegree * 180) / Math.PI,
  ];
}
