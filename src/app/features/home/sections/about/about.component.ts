import { AfterViewInit, Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { ABOUT_SLIDE, ScrollService } from '../../../../core/services/scroll.service';

gsap.registerPlugin(ScrollTrigger);

@Component({
  selector: 'app-about',
  templateUrl: './about.component.html',
  styleUrl: './about.component.scss',
})
export class AboutComponent implements AfterViewInit, OnDestroy {
  private readonly scroll = inject(ScrollService);
  private readonly aboutSection = viewChild.required<ElementRef<HTMLElement>>('aboutSection');
  private readonly textLayer = viewChild.required<ElementRef<HTMLElement>>('textLayer');
  private readonly imageLayer = viewChild.required<ElementRef<HTMLElement>>('imageLayer');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly sprites = viewChild.required<ElementRef<HTMLElement>>('sprites');

  private ctx: gsap.Context | null = null;

  ngAfterViewInit(): void {
    document.addEventListener('st:ready', () => this.initAnimations(), { once: true });
  }

  private initAnimations(): void {
    if (this.ctx || this.scroll.reducedMotion) return;
    const section = this.aboutSection().nativeElement;
    const image = this.imageLayer().nativeElement;

    this.ctx = gsap.context(() => {
      // Si la sección entra de lado, esa ya es su aparición.
      if (!ScrollTrigger.getById(ABOUT_SLIDE)) this.appear(section, image);

      gsap.to(image.querySelector('img'), {
        y: -40,
        ease: 'none',
        scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: 1 },
      });
    });
    // El ancho del texto depende de la tipografía: se mide cuando ya ha cargado.
    void document.fonts.ready.then(() => this.ctx?.add(() => this.catchMetapod()));
  }

  private appear(section: HTMLElement, image: HTMLElement): void {
    gsap
      .timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top 72%',
          toggleActions: 'play none none reset',
        },
      })
      .from(this.textLayer().nativeElement, {
        x: -60,
        opacity: 0,
        duration: 1.2,
        ease: 'power3.inOut',
      })
      .from(
        image,
        { scale: 0.8, rotation: 2, opacity: 0, duration: 1.4, ease: 'power3.out' },
        '-=0.9',
      )
      .from(
        this.title().nativeElement.querySelectorAll('.word'),
        { y: 40, opacity: 0, duration: 0.8, stagger: 0.12, ease: 'power3.out' },
        '-=0.8',
      );
  }

  /** Como en los juegos: el entrenador ve algo, salta la exclamación y sale corriendo. */
  private catchMetapod(): void {
    const sprites = this.sprites().nativeElement;
    const trainer = sprites.querySelector('.sprite-trainer')!;
    const alert = sprites.querySelector('.sprite-alert');
    const metapod = sprites.querySelector('.sprite-pokemon');

    // Sale del extremo izquierdo del texto, así siempre pisa su borde.
    const floor = sprites.parentElement!.getBoundingClientRect();
    const run = trainer.getBoundingClientRect().left - floor.left;
    const duration = run / 230;
    const hops = Math.max(1, Math.round(duration / 0.16)) * 2 - 1; // impar: acaba en el suelo

    gsap.set(trainer, { x: -run });
    gsap
      .timeline({
        scrollTrigger: {
          trigger: sprites,
          // Cuando el panel ya casi ha llegado; si no entra de lado, al asomar.
          start: () => {
            const slide = ScrollTrigger.getById(ABOUT_SLIDE);
            return slide ? slide.end - (slide.end - slide.start) * 0.15 : 'top 75%';
          },
          once: true,
        },
      })
      .fromTo(
        alert,
        { autoAlpha: 0, scale: 0 },
        { autoAlpha: 1, scale: 1, duration: 0.2, ease: 'back.out(3)' },
        ScrollTrigger.getById(ABOUT_SLIDE) ? 0.7 : 1.6,
      )
      .to(trainer, { y: -8, duration: 0.12, ease: 'power2.out', yoyo: true, repeat: 1 }, '<')
      .to(alert, { autoAlpha: 0, duration: 0.1 }, '+=0.5')
      .to(trainer, { x: 0, duration, ease: `steps(${Math.round(run / 16)})` })
      .to(trainer, { y: -5, duration: duration / (hops + 1), yoyo: true, repeat: hops }, '<')
      .to(metapod, { x: 14, duration: 0.35, ease: 'power2.out' }, '-=0.12')
      .to(metapod, { y: -8, duration: 0.17, ease: 'power2.out', yoyo: true, repeat: 1 }, '<');
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
    this.ctx = null;
  }
}
