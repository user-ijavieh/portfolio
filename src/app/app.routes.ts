import { inject } from '@angular/core';
import { CanActivateFn, ResolveFn, Router, Routes } from '@angular/router';

import { DataService } from './core/services/data.service';

const projectExists: CanActivateFn = (route) =>
  !!inject(DataService).getProjectBySlug(route.params['slug']) || inject(Router).parseUrl('/');

const projectTitle: ResolveFn<string> = (route) =>
  `${inject(DataService).getProjectBySlug(route.params['slug'])?.title}, un proyecto de Javier Remedios`;

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Javier Remedios, desarrollador fullstack',
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'proyectos/:slug',
    title: projectTitle,
    canActivate: [projectExists],
    loadComponent: () =>
      import('./features/project/project.component').then((m) => m.ProjectComponent),
  },
  { path: '**', redirectTo: '' },
];
