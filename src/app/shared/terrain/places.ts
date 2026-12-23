export type PlaceId = 'stv' | 'ies' | 'tech';

export interface Place {
  id: PlaceId;
  name: string;
  detail: string;
  lon: number;
  lat: number;
  /**
   * Dónde va la etiqueta: a la derecha del punto si da al mar, o encima. Las de
   * encima se apilan en el orden de la lista, de abajo arriba.
   */
  label: 'above' | 'beside';
}

/** Lugares que se marcan en el mapa de la intro. Para añadir uno basta con sus coordenadas. */
export const PLACES: Place[] = [
  {
    id: 'stv',
    name: 'STV Canarias',
    detail: 'Desarrollador, 2026',
    // Polígono del Valle de Güímar, donde Rutas Dinámicas sitúa la base.
    lon: -16.3639,
    lat: 28.3356,
    label: 'beside',
  },
  {
    id: 'ies',
    name: 'IES Domingo Pérez Minik',
    detail: 'Ciclo superior de DAW, 2024–2026',
    lon: -16.3065,
    lat: 28.4741,
    label: 'above',
  },
  {
    id: 'tech',
    name: 'Tech Universidad',
    detail: 'Becario en PMO desde 2026',
    lon: -16.2982,
    lat: 28.4481,
    label: 'above',
  },
];
