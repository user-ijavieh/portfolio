import { AfterViewInit, Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { ABOUT_SLIDE, ScrollService } from '../../core/services/scroll.service';

import { AboutComponent } from './sections/about/about.component';
import { ContactComponent } from './sections/contact/contact.component';
import { ExperienceComponent } from './sections/experience/experience.component';
import { IntroComponent } from './sections/intro/intro.component';
import { SkillsComponent } from './sections/skills/skills.component';
import { WorksComponent } from './sections/works/works.component';

gsap.registerPlugin(ScrollTrigger);

/** Pantallas de scroll que tarda «Sobre mí» en entrar. */
const SLIDE_SCROLL = 1;
/** Desde este ancho, la intro y Experiencia comparten mapa. */
const WIDE = '(min-width: 900px)';

@Component({
  selector: 'app-home',
  imports: [
    IntroComponent,
    ExperienceComponent,
    AboutComponent,
    WorksComponent,
    SkillsComponent,
    ContactComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements AfterViewInit, OnDestroy {
  private readonly scroll = inject(ScrollService);
  private readonly route = inject(ActivatedRoute);

  private readonly intro = viewChild.required(IntroComponent);
  private readonly experience = viewChild.required(ExperienceComponent);
  private readonly experienceStage = viewChild.required<ElementRef<HTMLElement>>('experienceStage');
  private readonly aboutStage = viewChild.required<ElementRef<HTMLElement>>('aboutStage');
  private readonly aboutPanel = viewChild.required<ElementRef<HTMLElement>>('aboutPanel');

  private readonly wide = window.matchMedia(WIDE);
  private slide?: gsap.Context;

  ngAfterViewInit(): void {
    this.build();
    // Los pins ya existen: las secciones pueden iniciar sus propios ScrollTrigger.
    ScrollTrigger.refresh();
    document.dispatchEvent(new CustomEvent('st:ready'));
    ScrollTrigger.refresh();
    this.wide.addEventListener('change', this.rebuild);

    // Al volver de un proyecto, o al entrar con #seccion, se empieza ya ahí.
    const target = this.route.snapshot.fragment ?? this.scroll.returnTo;
    this.scroll.returnTo = null;
    if (target) this.scroll.jumpTo(target);
    else window.scrollTo(0, 0);
  }

  /** En el orden de la página, que es como ScrollTrigger mide las posiciones. */
  private build(): void {
    if (this.scroll.reducedMotion) return;
    const { map } = this.intro();
    if (!map) return;
    const joined = this.wide.matches;
    this.experienceStage().nativeElement.classList.toggle('is-joined', joined);
    this.experience().open(joined ? map : null);
    this.aboutStage().nativeElement.classList.add('slides');
    this.intro().pin(joined ? this.experience().journeyElement : null);
    this.experience().fly();
    this.slideAbout();
  }

  /** Al cruzar el ancho que cambia el reparto del mapa, o si se pierde el relieve. */
  protected readonly rebuild = (): void => {
    this.slide?.revert();
    this.aboutStage().nativeElement.classList.remove('slides');
    this.experience().close();
    this.intro().unpin();
    this.experienceStage().nativeElement.classList.remove('is-joined');
    this.build();
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  };

  /** «Sobre mí» entra desde la derecha y tapa el mapa, que se queda quieto detrás. */
  private slideAbout(): void {
    const stage = this.aboutStage().nativeElement;
    const panel = this.aboutPanel().nativeElement;
    this.slide = gsap.context(() => {
      gsap
        .timeline({
          defaults: { ease: 'none', duration: 0.9 },
          scrollTrigger: {
            id: ABOUT_SLIDE,
            trigger: stage,
            start: 'top top',
            end: () => `+=${window.innerHeight * SLIDE_SCROLL}`,
            pin: true,
            scrub: 0.4,
            // Que nadie se quede con el panel a medias.
            snap: { snapTo: 1, duration: { min: 0.2, max: 0.6 }, delay: 0.08, ease: 'power2.out' },
          },
        })
        .fromTo(panel, { xPercent: 100 }, { xPercent: 0 }, 0)
        // El texto y la foto llegan un poco por detrás del panel.
        .from(panel.querySelector('.about-text-layer'), { x: '5vw' }, 0)
        .from(panel.querySelector('.about-image-layer'), { x: '14vw' }, 0)
        .to({}, { duration: 0.1 });
    });
  }

  ngOnDestroy(): void {
    this.wide.removeEventListener('change', this.rebuild);
    this.slide?.revert();
  }
}
