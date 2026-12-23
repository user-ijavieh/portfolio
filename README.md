# Portfolio de Javier Remedios

![El relieve de Tenerife en curvas de nivel, con el nombre de Javier Remedios](public/images/compartir.jpg)

Portfolio de un desarrollador fullstack, contado sobre el relieve real de Tenerife.

**[Ver la web](https://user-ijavieh.github.io/portfolio/)**

## Qué tiene

- **Un mapa hecho con código.** La isla se dibuja en curvas de nivel con WebGL2, a partir de datos de elevación. Con el cursor se ve más detalle y la altitud de cada punto.
- **La trayectoria es un vuelo.** Al bajar, la cámara va de un lugar a otro mientras se lee cada puesto.
- **Una página por proyecto.** La captura de la tarjeta crece hasta ser la de su página.
- **Modo claro y oscuro.** El oscuro es el mapa de noche; el claro, un mapa topográfico impreso.
- **Algún secreto.** El mapa responde a quien curiosea.
- **Para todo el mundo.** Se maneja con teclado, respeta a quien pide menos movimiento y se lee igual si el mapa no carga.

Está hecho con Angular 21, TypeScript, GSAP y SCSS. El mapa no usa ninguna librería.

## Ponerlo en marcha

Hace falta Node 20.19, 22.12 o 24 en adelante.

```bash
npm ci
npm start
```

La web queda en <http://localhost:4200> y se recarga al guardar.

| Comando          | Qué hace                                   |
| ---------------- | ------------------------------------------ |
| `npm start`      | Arranca la web en local                    |
| `npm test`       | Pasa los tests                             |
| `npm run build`  | Genera la versión de producción            |
| `npm run deploy` | Genera la web y la publica en GitHub Pages |

`npm run deploy` usa PowerShell, así que solo funciona en Windows. Subir cambios a `main` no publica la web.

## Cambiar el contenido

| Para cambiar…                   | Edita                                                               |
| ------------------------------- | ------------------------------------------------------------------- |
| Los proyectos y sus páginas     | `src/app/core/services/data.service.ts`                             |
| Los puestos de la trayectoria   | `src/app/features/home/sections/experience/experience.component.ts` |
| Los lugares del mapa            | `src/app/shared/terrain/places.ts`                                  |
| Las tecnologías                 | `src/app/features/home/sections/skills/skills.component.ts`         |
| «Sobre mí»                      | `src/app/features/home/sections/about/about.component.html`         |
| Los colores y la tipografía     | `src/styles/_tokens.scss`                                           |
| El texto al compartir el enlace | `src/index.html`                                                    |

Las capturas van en `public/images/projects/`, a unos 1600 × 750 píxeles.

Para añadir un puesto en un sitio nuevo hay que darlo de alta en `places.ts`, con sus coordenadas, y decir en `ANGLES` (`experience.component.ts`) desde dónde lo mira la cámara.

## Cómo está organizado

```
src/app/
├── core/                  Datos, tema y desplazamiento por la página
├── features/
│   ├── home/              Portada
│   │   └── sections/      intro, experience, about, works, skills y contact
│   └── project/           Página de cada proyecto
└── shared/
    ├── components/        Cabecera
    └── terrain/           El mapa: datos, motor WebGL2 y lugares
scripts/build-terrain.mjs  Genera los datos del relieve
```

Los detalles de las animaciones y lo que hay que respetar al tocarlas están en [CLAUDE.md](CLAUDE.md).

## El relieve

Los datos ya vienen generados en `public/data/tenerife.bin` (unos 120 KB). Solo hace falta repetirlo para cambiar la zona, la resolución o la ruta de ejemplo:

```bash
node scripts/build-terrain.mjs
```

## Créditos

- Relieve: EU-DEM (Copernicus) y GMTED2010 (USGS), servidos por [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/).
- Los personajes de Pokémon son de Nintendo, Creatures y GAME FREAK, y aparecen como guiño. Los sprites de Groudon, Kyogre y Rayquaza vienen de [PokeAPI](https://github.com/PokeAPI/sprites).

## Contacto

- Correo: [jremedioscolmenares@gmail.com](mailto:jremedioscolmenares@gmail.com)
- GitHub: [user-ijavieh](https://github.com/user-ijavieh)
- LinkedIn: [javier-remedios](https://www.linkedin.com/in/javier-remedios/)

El código y el contenido son de uso personal.
