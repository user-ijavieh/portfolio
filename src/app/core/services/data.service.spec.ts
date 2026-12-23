import { DataService } from './data.service';

describe('DataService', () => {
  const data = new DataService();
  const projects = data.getProjects();

  it('encuentra cada proyecto por su dirección, sin repetidos', () => {
    expect(new Set(projects.map((p) => p.slug)).size).toBe(projects.length);
    for (const project of projects) {
      expect(project.slug).toMatch(/^[a-z0-9-]+$/);
      expect(data.getProjectBySlug(project.slug)).toBe(project);
    }
    expect(data.getProjectBySlug('no-existe')).toBeUndefined();
  });

  it('encadena los proyectos y vuelve al primero', () => {
    expect(data.getNextProject(projects[0])).toBe(projects[1]);
    expect(data.getNextProject(projects[projects.length - 1])).toBe(projects[0]);
  });
});
