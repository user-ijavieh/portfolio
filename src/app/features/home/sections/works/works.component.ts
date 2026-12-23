import { Component, AfterViewInit, ElementRef, ViewChild, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { DataService } from '../../../../core/services/data.service';
import { ScrollService } from '../../../../core/services/scroll.service';
import { Project } from '../../../../core/models/project.model';

gsap.registerPlugin(ScrollTrigger);

@Component({
  selector: 'app-works',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './works.component.html',
  styleUrl: './works.component.scss',
})
export class WorksComponent implements AfterViewInit, OnDestroy {
  @ViewChild('worksSection') worksSection!: ElementRef;

  projects: Project[] = [];
  private readonly scroll = inject(ScrollService);
  private ctx: gsap.Context | null = null;

  constructor(private dataService: DataService) {
    this.projects = this.dataService.getProjects();
  }

  ngAfterViewInit(): void {
    document.addEventListener('st:ready', () => this.initAnimations(), { once: true });
  }

  private initAnimations(): void {
    if (this.ctx || !this.worksSection?.nativeElement || this.scroll.reducedMotion) return;

    const section = this.worksSection.nativeElement as HTMLElement;
    const cards = Array.from(section.querySelectorAll<HTMLElement>('.work-card'));

    this.ctx = gsap.context(() => {
      cards.forEach((card) => {
        gsap.from(card, {
          opacity: 0,
          y: 50,
          duration: 0.9,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 88%',
            toggleActions: 'play none none reset',
          },
        });
      });
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }
}
