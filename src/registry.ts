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
  {
    id: 'shelf-math',
    name: 'Shelf Math',
    icon: '🛒',
    description: 'Snap shelf labels and see what is really cheaper per kg, litre or item',
    component: lazy(() => import('./apps/shelf-math/ShelfMath')),
  },
  {
    id: 'body-burn',
    name: 'BodyBurn',
    icon: '🔥',
    description: 'No-equipment home workouts for weight loss, on your own weekly schedule',
    component: lazy(() => import('./apps/body-burn/BodyBurn')),
  },
  {
    id: 'booth-scout',
    name: 'Booth Scout',
    icon: '🧭',
    description: 'I/ITSEC 2026 hall map: your topics, daily booth routes, notes and visited flags',
    component: lazy(() => import('./apps/booth-scout/BoothScout')),
  },
];
