import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface MiniApp {
  id: string;
  name: string;
  icon: string;
  description: string;
  component: LazyExoticComponent<ComponentType>;
}

// To add a mini app: create src/apps/<id>/ with a default-exported component and register it here.
export const MINI_APPS: MiniApp[] = [
  {
    id: 'review-radar',
    name: 'Review Radar',
    icon: '🗺️',
    description: 'Find places whose reviews mention your keywords',
    component: lazy(() => import('./apps/review-radar/ReviewRadar')),
  },
];
