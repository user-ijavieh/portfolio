export interface Project {
  id: string;
  /** Dirección de su página: /proyectos/<slug> */
  slug: string;
  title: string;
  category: string;
  year: string;
  description: string;
  image: string;
  /** Lo que hizo Javier en el proyecto, un punto por párrafo. */
  work: string[];
  stack: string[];
}
