# Portfolio Editorial — Jerónimo Remedios

Portfolio personal con estética editorial y animaciones scroll-driven.
Construido con Angular 21 y GSAP.

## ✨ Características

- **Intro WebGL2** — Relieve real de Tenerife en curvas de nivel, con lente de detalle bajo el cursor y una ruta que se dibuja al bajar
- **Scroll-driven animations** — Transiciones cinematográficas con GSAP ScrollTrigger (pin, scrub, snap)
- **Modo oscuro y claro** — El mapa de noche o un mapa topográfico impreso. Sigue la preferencia del sistema y recuerda el cambio
- **Diseño editorial** — Tipografía cuidada y espacio negativo
- **Secciones**: Proyectos, Sobre mí, Experiencia, Contacto
- **5 proyectos reales**: SmartEconomato, Rutas Dinámicas, Asistente Virtual, GastroIA, PokeApi
- **Responsive** con soporte para `prefers-reduced-motion`

## 🛠 Stack

- **Framework**: Angular 21 (standalone components)
- **Animaciones**: GSAP 3 + ScrollTrigger
- **Estilos**: SCSS con design tokens (`src/styles/_tokens.scss`)
- **Testing**: Vitest + JSDOM
- **Build**: Angular CLI (`@angular/build`)

## 🚀 Scripts

```bash
npm start      # Dev server en http://localhost:4200
npm run build  # Build de producción
npm test       # Tests con Vitest
```

## 📁 Estructura

```
src/app/
├── core/              # Modelos y servicios
├── features/home/     # Página principal con secciones
│   ├── sections/
│   │   ├── intro/     # Relieve de Tenerife (WebGL2)
│   │   ├── works/     # Proyectos
│   │   ├── about/
│   │   ├── experience/
│   │   └── contact/
│   └── home.component.ts  # Orchestrator scroll
└── shared/            # Componentes reutilizables
```

## 🎨 Decisiones de diseño

- **Standalone components** sin NgModules
- **AnimationService** centralizado para gestionar ScrollTriggers
- **Design tokens** SCSS para consistencia tipográfica y de color
- **Intro sin vídeos ni imágenes**: el relieve se genera con `node scripts/build-terrain.mjs` a partir de EU-DEM (Copernicus) y GMTED2010 (USGS), servidos por [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
- **Una página por proyecto**, a la que la captura de la tarjeta llega creciendo (View Transitions)
- **La trayectoria es un vuelo** sobre el relieve, de un lugar a otro

## 📬 Contacto

- **Email**: [jremedioscolmenares@gmail.com](mailto:jremedioscolmenares@gmail.com)
- **GitHub**: [github.com/jremedios](https://github.com/jremedios)
- **LinkedIn**: [linkedin.com/in/jremedios](https://linkedin.com/in/jremedios)
- **Ubicación**: Tenerife, Islas Canarias

## 📄 Licencia

Privado — uso personal.
