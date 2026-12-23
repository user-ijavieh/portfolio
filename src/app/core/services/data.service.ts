import { Injectable } from '@angular/core';
import { Project } from '../models/project.model';

@Injectable({
  providedIn: 'root',
})
export class DataService {
  private projects: Project[] = [
    {
      id: '01',
      slug: 'smart-economato',
      title: 'SmartEconomato',
      category: 'ERP Full-Stack',
      year: '2025',
      description:
        'Sistema integral de gestión para economato escolar. Inventarios en tiempo real, pedidos, planificación semanal, predicciones con IA y ledger criptográfico.',
      image: 'images/projects/SmartEconomato.jpeg',
      work: [
        'Coordiné el frontend con dos compañeros y revisé su código.',
        'Desarrollé la interfaz del ERP en Angular.',
        'Integré un asistente de IA que responde en tiempo real y diseñé el MCP que lo conecta con el sistema.',
        'Implementé la comunicación en tiempo real con WebSockets.',
        'Diseñé el control de acceso por roles y preparé el despliegue con Docker y Nginx.',
      ],
      stack: ['Angular', 'TypeScript', 'MCP', 'WebSockets', 'Docker', 'Nginx'],
    },
    {
      id: '02',
      slug: 'rutas-dinamicas',
      title: 'Rutas Dinámicas',
      category: 'Optimización logística',
      year: '2026',
      description:
        'Generación inteligente de rutas empresariales mediante IA y conectores MCP. Visualización cartográfica con soporte para Canarias y Baleares.',
      image: 'images/projects/RutasDinamicas.jpeg',
      work: [
        'Implementé el sistema que optimiza las rutas del equipo técnico, con datos que se actualizan en tiempo real.',
        'Llevé las rutas a un mapa con soporte para Canarias y Baleares.',
      ],
      stack: ['MCP'],
    },
    {
      id: '03',
      slug: 'asistente-virtual',
      title: 'Asistente Virtual',
      category: 'Inteligencia artificial',
      year: '2026',
      description:
        'Asistente conversacional empresarial con capacidad de razonamiento sobre datos internos mediante conectores MCP personalizados.',
      image: 'images/projects/AsistenteVirtual.jpeg',
      work: [
        'Desarrollé y desplegué el asistente corporativo a partir de LibreChat.',
        'Diseñé el MCP que conecta los modelos de lenguaje con las herramientas internas de la empresa.',
      ],
      stack: ['LibreChat', 'MCP'],
    },
    {
      id: '04',
      slug: 'gestion-de-cocina-ia',
      title: 'Gestión de Cocina IA',
      category: 'Automatización de procesos',
      year: '2024',
      description:
        'Flujo completo de restaurante con chatbot para pedidos y tablero Kanban en tiempo real para gestión de estados en cocina.',
      image: 'images/projects/GastroIA.jpeg',
      work: [
        'Creé el sistema de pedidos, con un chatbot que entiende lenguaje natural.',
        'Añadí un módulo de visión que lee las comandas y las digitaliza.',
        'Separé los servicios de IA, en Python, de la API de negocio, en PHP, y los orquesté con Docker.',
      ],
      stack: ['Python', 'PHP', 'Docker', 'BART', 'TrOCR', 'EasyOCR'],
    },
    {
      id: '05',
      slug: 'pokeapi',
      title: 'PokeApi',
      category: 'Frontend',
      year: '2024',
      description:
        'Aplicación interactiva para explorar datos de Pokémon. Primer proyecto con Angular, enfocado en el consumo de APIs REST y patrones de estado.',
      image: 'images/projects/PokeApi.jpeg',
      work: [
        'Desarrollé una aplicación de una sola página para explorar datos de Pokémon.',
        'Resolví la carga asíncrona de los datos y el diseño para móvil.',
      ],
      stack: ['Angular', 'TypeScript'],
    },
  ];

  getProjects(): Project[] {
    return this.projects;
  }

  getProjectBySlug(slug: string): Project | undefined {
    return this.projects.find((p) => p.slug === slug);
  }

  /** El que viene después; tras el último, vuelve al primero. */
  getNextProject(project: Project): Project {
    return this.projects[(this.projects.indexOf(project) + 1) % this.projects.length];
  }
}
