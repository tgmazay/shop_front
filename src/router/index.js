import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

// Страницы подгружаются лениво: каждая — в отдельном чанке, стартовый
// бандл не тащит весь сайт.
const routes = [
  { path: '/', component: () => import('@/pages/HomePage.vue') },
  { path: '/about', component: () => import('@/pages/AboutMePage.vue') },
  { path: '/club', component: () => import('@/pages/ClubPage.vue') },
  { path: '/login', component: () => import('@/pages/LoginPage.vue'), meta: { guestOnly: true } },
  {
    path: '/register',
    component: () => import('@/pages/RegisterPage.vue'),
    meta: { guestOnly: true },
  },
  { path: '/forgotpassword', component: () => import('@/pages/ForgotPasswordPage.vue') },
  { path: '/changepassword', component: () => import('@/pages/ChangePasswordPage.vue') },
  {
    path: '/products/:id',
    name: 'product',
    component: () => import('@/pages/ProductInfoPage.vue'),
  },
  { path: '/products', component: () => import('@/pages/ProductsPage.vue') },
  // Старые адреса уроков перенаправляем на товары
  { path: '/lessoninfo/:id', redirect: (to) => `/products/${to.params.id}` },
  { path: '/lessons', redirect: '/products' },
  {
    path: '/docs/:slug',
    name: 'legal-document',
    component: () => import('@/pages/LegalDocumentPage.vue'),
  },
  {
    path: '/account',
    component: () => import('@/views/AccountLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/account/profile' },
      { path: 'profile', component: () => import('@/views/ProfilePage.vue') },
      { path: 'library', component: () => import('@/views/LibraryPage.vue') },
      { path: 'cart', component: () => import('@/views/CartPage.vue') },
      {
        path: 'purchase-success',
        component: () => import('@/views/PurchaseSuccessPage.vue'),
      },
    ],
  },
  // Старые ссылки на отдельный layout ведём в профиль
  { path: '/account/layout', redirect: '/account/profile' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  // Приложение монтируется до восстановления сессии: защищённые роуты
  // ждут вердикт (ограничен старт-бюджетом), чтобы не срезать
  // повторного пользователя на логин, пока refresh ещё в пути
  if (to.meta.requiresAuth && !auth.isInitialized) {
    await auth.waitReady()
  }

  // Личный кабинет, корзина и библиотека доступны только после входа
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  // Пока пользователь не вышел из аккаунта, вход и регистрация недоступны
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { path: '/account/profile' }
  }

  return true
})

export default router
