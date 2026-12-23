import { AfterViewInit, Component, OnDestroy } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { NavigationComponent } from '../../shared/components/navigation/navigation.component';

import { AboutComponent } from './sections/about/about.component';
import { ContactComponent } from './sections/contact/contact.component';
import { ExperienceComponent } from './sections/experience/experience.component';
import { IntroComponent } from './sections/intro/intro.component';
import { WorksComponent } from './sections/works/works.component';

gsap.registerPlugin(ScrollTrigger);

@Component({
  selector: 'app-home',
  imports: [
    NavigationComponent,
    IntroComponent,
    WorksComponent,
    AboutComponent,
    ExperienceComponent,
    ContactComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements AfterViewInit, OnDestroy {
  private frame = 0;

  ngAfterViewInit(): void {
    this.frame = requestAnimationFrame(() => {
      // La intro ya ha creado su pin: recalcula posiciones y avisa a las
      // secciones de que pueden iniciar sus propios ScrollTrigger.
      ScrollTrigger.refresh();
      document.dispatchEvent(new CustomEvent('st:ready'));
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }
}
