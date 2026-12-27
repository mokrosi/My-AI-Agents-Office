import type { Department } from '../shared/types.ts';

export const DEPARTMENTS: Department[] = [
  { id: 'engineering', label: 'Engineering', color: '#4f8cff' },
  { id: 'quality', label: 'Quality', color: '#2fbf71' },
  { id: 'review', label: 'Review', color: '#f2a93b' },
  { id: 'devops', label: 'DevOps', color: '#b56bff' },
  { id: 'maintenance', label: 'Maintenance', color: '#ff6b7a' },
];

export function departmentColor(id: string): string {
  return DEPARTMENTS.find((d) => d.id === id)?.color ?? '#8a94a8';
}

export function departmentLabel(id: string): string {
  return DEPARTMENTS.find((d) => d.id === id)?.label ?? id;
}
