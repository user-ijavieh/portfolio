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
      year: '2025–2026',
      description:
        'Inventario, recetas, pedidos y planificación semanal para el economato de un centro de formación profesional, con un asistente de IA que responde con sus datos.',
      image: 'images/projects/SmartEconomato.jpeg',
      facts: [
        { label: 'Mi papel', value: 'Responsable del frontend' },
        { label: 'Equipo', value: 'Cuatro personas, tres en el frontend y una en el backend' },
        { label: 'Duración', value: 'De octubre de 2025 a mayo de 2026' },
        { label: 'Para', value: 'CIFP Virgen de Candelaria' },
      ],
      before: [
        {
          title: 'El encargo',
          text: [
            'Un profesor del CIFP Virgen de Candelaria quería dejar de llevar el economato en papel. Apenas empezaban a usar una hoja de Excel y nos pidieron un gestor de inventario.',
            'Era un proyecto de clase con un cliente de verdad y quisimos llevarlo más lejos. Además del inventario, permite crear recetas, planificar las clases de la semana y preparar los pedidos.',
          ],
        },
        {
          title: 'Quién puede hacer qué',
          text: [
            'El jefe del economato administra la aplicación: da permisos, autoriza los movimientos y genera los pedidos. Los profesores planifican sus clases y deciden qué puede hacer cada alumno. Los alumnos consultan lo que queda, ven recetas y crean las suyas.',
          ],
        },
      ],
      work: [
        'Lideré el frontend: repartí el trabajo entre dos compañeros y revisé lo que hacían.',
        'Desarrollé la interfaz en Angular.',
        'Integré el asistente de IA y diseñé el MCP que lo conecta con el sistema.',
        'Implementé la comunicación en tiempo real con WebSockets.',
      ],
      credit:
        'El backend, en Spring Boot, es de un compañero. También el registro de movimientos, que no se puede alterar porque cada apunte queda encadenado al anterior, como los commits de Git. El acceso por roles y el despliegue con Docker y Nginx, que se instala con un solo ejecutable, los hicimos entre varios.',
      after: [
        {
          title: 'El asistente',
          text: [
            'Responde cuánto queda de un producto sin tener que abrir el inventario. También crea recetas con lo que hay, sugiere cambios y ayuda a planificar los pedidos.',
            'Tiene los mismos permisos que la persona que pregunta. Si un alumno necesita algo que no queda, le recomienda avisar a su profesor, pero no hace el pedido por él.',
          ],
        },
        {
          title: 'Lo más difícil',
          text: [
            'Saber qué había que construir. Entrevistábamos a alumnos del centro que hacían de clientes, no a los profesores. Los requisitos llegaban a medias, a veces se contradecían y tuvimos que suponer muchas cosas.',
            'Volvíamos a preguntar. Si no había respuesta, les enseñábamos una solución y la adaptábamos a lo que nos decían.',
          ],
        },
        {
          title: 'Un tanque por Venecia',
          text: [
            'Es lo que hicimos: demasiada máquina para el problema que había. Fue a propósito, porque queríamos ver hasta dónde llegábamos.',
            'Fue mi primer proyecto real con Angular, que solo había probado en PokeApi. Aprendí a organizar una aplicación en componentes y a conectar una IA por MCP.',
          ],
        },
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
