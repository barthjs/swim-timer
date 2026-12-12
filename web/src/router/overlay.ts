import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import OverlayLayout from '@/layouts/OverlayLayout.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/overlays',
    component: OverlayLayout,
    children: [
      {
        path: ':layout',
        name: 'overlay',
        meta: {
          titleKey: 'overlays.title',
          titleParams: (route) => ({
            layout: String(route.params.layout),
          }),
        },
        component: async () => import('@/pages/overlays/LayoutOverlay.vue'),
      },
    ],
  },
];

/**
 * Only knows the overlay of a layout. An unknown path renders nothing,
 * since no fallback page makes sense in a video.
 */
export const overlayRouter = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});
