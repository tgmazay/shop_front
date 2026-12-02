<script setup>
import { useRoute } from 'vue-router'
import { useUser } from '@/stores/user'
import { useCart } from '@/stores/cart'

const route = useRoute()
const { state: user, providerLabel, initials } = useUser()
const { count: cartCount } = useCart()

const navItems = [
  { to: '/account/profile', label: 'Профиль' },
  { to: '/account/cart', label: 'Корзина' },
  { to: '/account/library', label: 'Библиотека' },
]
</script>

<template>
  <div class="min-h-screen bg-slate-50 font-sans text-slate-900">
    <div class="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 lg:py-10">
      <!-- Заголовок -->
      <div class="mb-6 lg:mb-10">
        <h1 class="text-3xl lg:text-4xl font-black text-slate-600 uppercase tracking-tight">
          Личный кабинет
        </h1>
        <p class="text-slate-500 mt-1">Управляйте профилем, покупками и доступом к урокам</p>
      </div>

      <div class="flex flex-col lg:flex-row gap-6 lg:gap-8">
        <!-- Сайдбар -->
        <aside class="lg:w-64 shrink-0">
          <!-- Карточка пользователя -->
          <div
            class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-5 mb-4 flex items-center gap-4"
          >
            <div
              class="w-12 h-12 rounded-full bg-slate-600 text-white flex items-center justify-center text-lg font-black shrink-0 overflow-hidden"
            >
              <img
                v-if="user.social.avatar"
                :src="user.social.avatar"
                alt=""
                class="w-full h-full object-cover"
              />
              <template v-else>{{ initials }}</template>
            </div>
            <div class="min-w-0">
              <div class="font-bold text-slate-700 truncate">{{ user.social.name }}</div>
              <div class="text-xs text-slate-400 truncate">{{ providerLabel }}</div>
            </div>
          </div>

          <!-- Навигация -->
          <nav
            class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-2 flex lg:flex-col gap-1 overflow-x-auto"
          >
            <router-link
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              class="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-colors whitespace-nowrap"
              :class="
                route.path === item.to
                  ? 'bg-slate-600 text-white shadow-md'
                  : 'text-slate-600 hover:bg-slate-50'
              "
            >
              <!-- Иконка Профиль -->
              <svg
                v-if="item.to === '/account/profile'"
                class="w-5 h-5 shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              <!-- Иконка Корзина -->
              <svg
                v-else-if="item.to === '/account/cart'"
                class="w-5 h-5 shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
              <!-- Иконка Библиотека -->
              <svg
                v-else
                class="w-5 h-5 shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                />
              </svg>

              <span>{{ item.label }}</span>

              <!-- Бейдж количества для корзины -->
              <span
                v-if="item.to === '/account/cart' && cartCount > 0"
                class="ml-auto inline-flex items-center justify-center w-5 h-5 text-[10px] font-black rounded-full"
                :class="
                  route.path === item.to ? 'bg-amber-500 text-white' : 'bg-slate-600 text-white'
                "
              >
                {{ cartCount }}
              </span>
            </router-link>
          </nav>
        </aside>

        <!-- Контент -->
        <main class="grow min-w-0">
          <router-view />
        </main>
      </div>
    </div>
  </div>
</template>
