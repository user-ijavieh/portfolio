import { Component } from '@angular/core';

@Component({
  selector: 'app-skills',
  templateUrl: './skills.component.html',
  styleUrl: './skills.component.scss',
})
export class SkillsComponent {
  skillCategories = [
    { title: 'Lenguajes', skills: ['TypeScript', 'Python', 'Java', 'C++'] },
    { title: 'Frontend', skills: ['Angular', 'React'] },
    { title: 'Backend', skills: ['Node.js', 'NestJS', '.NET', 'MCP'] },
    { title: 'Bases de datos', skills: ['PostgreSQL', 'MongoDB'] },
    { title: 'Herramientas', skills: ['Docker', 'Git', 'Azure'] },
  ];
}
