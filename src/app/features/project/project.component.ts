import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { DataService } from '../../core/services/data.service';
import { ScrollService } from '../../core/services/scroll.service';

@Component({
  selector: 'app-project',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './project.component.html',
  styleUrl: './project.component.scss',
})
export class ProjectComponent {
  private readonly data = inject(DataService);
  private readonly scroll = inject(ScrollService);
  private readonly router = inject(Router);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  /** Viene de la dirección. La ruta ya ha comprobado que existe. */
  readonly slug = input.required<string>();
  protected readonly project = computed(() => this.data.getProjectBySlug(this.slug())!);
  protected readonly next = computed(() => this.data.getNextProject(this.project()));

  constructor() {
    let arrived = !!this.router.currentNavigation()?.previousNavigation;
    effect(() => {
      this.scroll.returnTo = 'proyecto-' + this.project().id;
      window.scrollTo(0, 0);
      // Al llegar desde otra página, el lector de pantalla empieza por el título.
      if (arrived) this.heading().nativeElement.focus({ preventScroll: true });
      arrived = true;
    });
  }
}
