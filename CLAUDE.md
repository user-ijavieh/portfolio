# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

All commands use Angular CLI with npm package manager:

```bash
npm start            # Start dev server at http://localhost:4200 (rebuilds on file changes)
npm run build        # Production build with optimizations and hashing
npm test             # Run unit tests with Vitest
npm run watch        # Watch mode for development builds
```

Run a specific test file with Vitest:
```bash
npm test -- src/path/to/file.spec.ts
```

## Architecture Overview

This is an Angular 21 portfolio website with an editorial design aesthetic, featuring scroll-driven animations as a core design pattern.

### Directory Structure

```
src/app/
├── core/                    # Services and shared business logic
│   ├── services/
│   │   ├── animation.service.ts  # GSAP/ScrollTrigger animation management
│   │   ├── scroll.service.ts     # In-page navigation (aware of the sideways works entrance)
│   │   ├── theme.service.ts      # Dark/light theme
│   │   └── data.service.ts       # Project content and data
│   └── models/
│       └── project.model.ts      # Project data structure
├── features/
│   └── home/                # Main landing page feature
│       ├── sections/        # Page sections (intro, works, about, etc.)
│       │   ├── intro/       # Hero: Tenerife relief in contour lines (WebGL2)
│       │   ├── works/       # Project showcase
│       │   ├── about/
│       │   ├── experience/
│       │   └── contact/
│       └── home.component.ts # Main orchestrator for scroll animations
│   └── project/             # Page of each project (/proyectos/:slug)
├── shared/                  # Reusable components and directives
│   ├── terrain/             # Tenerife relief: data, WebGL2 renderer, places
│   ├── components/
│   │   ├── navigation/
│   │   └── footer/
│   └── directives/
│       └── scroll-reveal.directive.ts
└── styles/
    └── _tokens.scss        # Design tokens and global styles
```

### Key Architectural Patterns

**AnimationService** (`core/services/animation.service.ts`):
- Centralized GSAP animation and ScrollTrigger management
- Pre-built reveal variants: `fadeUp`, `fadeLeft`, `fadeRight`, `scaleIn`, `clipReveal`, `staggerChildren`
- Lifecycle methods: `killAll()`, `removeTrigger()` for cleanup
- Use when adding scroll-triggered animations to components

**Terrain** (`shared/terrain/`), used by the intro and by Experience:
- `terrain-renderer.ts`: raw WebGL2, no dependencies. GSAP animates `renderer.state`; set `renderer.shot` for a custom camera
- `public/data/tenerife.bin` and `tenerife.ts` are generated: run `node scripts/build-terrain.mjs`
- `places.ts`: places marked on the map (lon/lat)
- Portrait screens (`TALL`, `renderer.tall`; in SCSS `orientation: portrait`): `renderer.room` is the free space above the text, measured by the intro, and `fit()` makes the island fill it. `Shot.floor` is where the text starts: the map fades out there and nothing is drawn below
- Map colors come from the `--map-*` tokens and must be hex
- Elevation data: EU-DEM (Copernicus) and GMTED2010 (USGS). Keep the on-page credit

**ExperienceComponent**: the career told as a flight over the island, scrubbed by scroll
- It has no map of its own. It flies over the intro's canvas, which stays pinned behind it, through `renderer.director`. `.home-container` must keep `overflow-x: clip` or its sticky parts break
- Landscape: text on the left, map on the right. Portrait: map on top, text below, held still while it is read (`.stop` is taller than its sticky `.stop-frame`). `measure()` finds the room each text leaves. The title is sticky and fades in place: it must never scroll across the island
- On phones `svh` stays the same when the browser bar hides, so the extra height is handed to the map as `--lift` (`onResize`)
- Without WebGL2, without the data, or with reduced motion it is a plain list

**ProjectComponent** (`features/project/`): content comes from `data.service.ts`. `facts`, `before`, `after` and `credit` are optional: a project without them shows only what he did and the stack. `credit` names what others built. The card image morphs into the page image through a shared `view-transition-name` (the slug). `ScrollService.returnTo` brings the reader back to the card

**Share preview**: static Open Graph tags in `index.html`, with an absolute URL to `public/images/compartir.jpg`

**IntroComponent** (`features/home/sections/intro/`):
- Text is plain HTML, visible on load. No click-to-enter, no video, no AI-generated media
- Without WebGL2, or if the download fails, only the text remains
- With `prefers-reduced-motion` there is no pin: map and route are shown finished
- `legends.ts`: hidden easter eggs, only on click. The Teide wakes Rayquaza; the sea alternates Groudon (a new island) and Kyogre. They drive `renderer.effects`, computed in the shader. Never two at once, none with reduced motion, and the GIFs load on demand

**HomeComponent** (`features/home/home.component.ts`):
- Order: intro, experience, about, works, skills, contact. The nav list follows the same order (skills has no entry)
- `build()` creates the pins in page order: intro, flight, about slide. `rebuild()` redoes it when the screen is rotated or if the relief is lost
- About slides in from the right (ScrollTrigger id `about-slide`) over the map. Experience ends with one spare screen (`.stop:last-child`) that keeps the last place still meanwhile; the `.about-stage.slides` margin depends on it
- After the pins exist, it dispatches `st:ready`: about, works and contact wait for it before creating their ScrollTriggers
- `MAP_SCROLL` (intro.component.ts) and the `.experience-stage.is-joined` margin (home.component.scss) must stay in step
- ScrollTriggers inside About must take their start from the `about-slide` trigger, see `about.component.ts`

**Standalone Components**:
All components use Angular 14+ standalone pattern (no NgModules)
- `imports: [...]` for dependencies instead of module declarations
- Standalone services with `providedIn: 'root'`

**Theme**: `index.html` sets `<html data-theme>` before first paint (saved choice, else the system preference). Use the color tokens; never hardcode colors.

**Design Tokens** (`src/styles/_tokens.scss`):
Referenced by `stylePreprocessorOptions.includePaths` in `angular.json`
Import tokens with: `@import 'tokens';`

## Animation & Scroll Interaction Strategy

The portfolio uses scroll-driven pin + wipe transitions:

1. **Intro**: pinned for 1.3 screens. The camera goes up to a map view and a sample route is drawn
2. **Experience**: on the same map, the camera flies down to each place while the texts pass
3. **About**: slides in from the right over the map, for one screen. From there on, normal scroll

4. **Content Sections**: the other sections (works, skills, contact)
   - Use `AnimationService.reveal()` with ScrollTrigger
   - Called in `AfterViewInit` lifecycle
   - ScrollTrigger.refresh() is called in HomeComponent after the intro pin to recalculate positions

5. **GSAP Dependencies**: 
   - ScrollTrigger plugin is auto-registered in animation.service.ts and home.component.ts
   - Always register before using: `gsap.registerPlugin(ScrollTrigger);`

## Build Configuration

**Style Processing**:
- Global styles: `src/styles.scss`
- SCSS include path: `src/styles/` (allows `@import 'tokens'`)
- Component styles default to SCSS via `angular.json` schematics

**Assets**:
- Public assets: `public/` folder (e.g., videos, images, config files)
- Src assets: `src/assets/`

**Production Build**:
- Output: `dist/` directory
- Bundle budgets: 500kB initial, 1MB max per component styles
- Output hashing enabled for cache busting

## Testing

Tests use **Vitest** (not Jasmine):
- Test files: `*.spec.ts`
- Configuration: `tsconfig.spec.json`
- JSDOM for DOM simulation. `src/test-setup.ts` stubs what it lacks (matchMedia, IntersectionObserver, fonts). There is no WebGL2, so tests see the no-map fallback
- `app.routes.spec.ts` renders the real pages; `scroll.service.spec.ts` covers the jumps through pinned sections
- Run all: `npm test`
- Run specific file: `npm test -- src/path/to/file.spec.ts`

## TypeScript Configuration

Strict mode is enforced with these notable settings:
- `noImplicitOverride`: Require `override` keyword in class inheritance
- `noPropertyAccessFromIndexSignature`: Strict property access
- `strictTemplates`: Strict Angular template type checking

## Deployment & Hosting

- Dev server supports Cloudflare tunnel: `.trycloudflare.com` (allowedHosts in angular.json)
- Standalone Angular app (no hybrid or server-side rendering)

## Performance Considerations

- GSAP animations use `scrub: 1.2` for scroll-linked performance
- The intro only draws a frame when something changes (`TerrainRenderer.invalidate()`)
- ScrollTrigger.refresh() required after major DOM changes (intro pin setup)
- Standalone components reduce bundle overhead
