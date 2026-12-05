import { createRouter, createWebHistory } from 'vue-router'
import { checkAdminAuth } from '@/composables/useAdminAuth'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/about',
      name: 'about',
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../views/AboutView.vue'),
    },
    {
      path: '/players',
      name: 'players',
      meta: { requiresAdmin: true },
      component: () => import('../views/PlayersView.vue'),
    },
    {
      path: '/seasons',
      name: 'seasons',
      meta: { requiresAdmin: true },
      component: () => import('../views/SeasonsView.vue'),
    },
    {
      path: '/batch-update',
      name: 'batch-update',
      meta: { requiresAdmin: true },
      component: () => import('../views/BatchUpdateView.vue'),
    },
    {
      path: '/admin',
      name: 'admin',
      meta: { requiresAdmin: true },
      component: () => import('../views/AdminView.vue'),
    },
  ],
})

router.beforeEach((to) => {
  if (to.meta.requiresAdmin && !checkAdminAuth()) {
    return {
      path: '/',
      query: { adminLogin: '1', redirect: to.fullPath },
    }
  }
  return true
})

export default router
