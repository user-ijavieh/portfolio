/** Un apartado de la página del proyecto, con sus párrafos. */
export interface ProjectNote {
  title: string;
  text: string[];
}

export interface Project {
  id: string;
  /** Dirección de su página: /proyectos/<slug> */
  slug: string;
  title: string;
  category: string;
  year: string;
  description: string;
  image: string;
  /** Datos sueltos de la ficha: papel, equipo, duración… */
  facts?: { label: string; value: string }[];
  /** Lo que se lee antes de "Qué hice". */
  before?: ProjectNote[];
  /** Lo que hizo Javier en el proyecto, un punto por párrafo. */
  work: string[];
  /** Lo que hicieron otros, para no atribuírselo. */
  credit?: string;
  /** Lo que se lee después de "Qué hice". */
  after?: ProjectNote[];
  stack: string[];
}
