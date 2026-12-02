<script setup>
import { onMounted, ref } from 'vue'
import { API } from '@/constants/api'
import { apiFetch } from '@/lib/http'
import { describeAccess, formatDate, formatPrice } from '@/stores/format'

// Библиотека теперь на стороне сервера (docs/openapi.yaml):
//   GET /api/my/lessons — уроки, доступные прямо сейчас (прямые + drip из курсов);
//   GET /api/my/orders — история paid-заказов с состоянием доступа.
// Оба — пагинированные: page/pageSize (макс. 100, по умолчанию 20).
const PAGE_SIZE = 20

const tab = ref('lessons') // 'lessons' | 'orders'

// --- Уроки ---
const lessons = ref([])
const lessonsPage = ref(0)
const lessonsLoading = ref(false)
const lessonsLoaded = ref(false)
const lessonsError = ref(false)
const lessonsHasMore = ref(false)

async function loadLessons(append = false) {
  if (lessonsLoading.value) return
  lessonsLoading.value = true
  if (!append) {
    lessons.value = []
    lessonsError.value = false
  }

  try {
    lessonsPage.value += 1
    const res = await apiFetch(
      `${API.my.lessons}?page=${lessonsPage.value}&pageSize=${PAGE_SIZE}`,
    )
    if (res.status === 401) return // сессия мертва — apiFetch уже уводит на логин
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const data = await res.json()
    lessons.value.push(...(data.items ?? []))
    lessonsHasMore.value = lessonsPage.value < (data.pages ?? 1)
    lessonsLoaded.value = true
  } catch {
    lessonsPage.value = Math.max(0, lessonsPage.value - 1)
    if (!append) lessonsError.value = true
  } finally {
    lessonsLoading.value = false
  }
}

// --- Покупки ---
const orders = ref([])
const ordersPage = ref(0)
const ordersLoading = ref(false)
const ordersLoaded = ref(false)
const ordersError = ref(false)
const ordersHasMore = ref(false)

async function loadOrders(append = false) {
  if (ordersLoading.value) return
  ordersLoading.value = true
  if (!append) {
    orders.value = []
    ordersError.value = false
  }

  try {
    ordersPage.value += 1
    const res = await apiFetch(
      `${API.my.orders}?page=${ordersPage.value}&pageSize=${PAGE_SIZE}`,
    )
    if (res.status === 401) return // сессия мертва — apiFetch уже уводит на логин
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const data = await res.json()
    orders.value.push(...(data.items ?? []))
    ordersHasMore.value = ordersPage.value < (data.pages ?? 1)
    ordersLoaded.value = true
  } catch {
    ordersPage.value = Math.max(0, ordersPage.value - 1)
    if (!append) ordersError.value = true
  } finally {
    ordersLoading.value = false
  }
}

// Переключение вкладки: второй список подгружается лениво, при первом открытии
function switchTab(next) {
  if (tab.value === next) return
  tab.value = next
  if (next === 'lessons' && !lessonsLoaded.value && !lessonsLoading.value) loadLessons()
  if (next === 'orders' && !ordersLoaded.value && !ordersLoading.value) loadOrders()
}

onMounted(() => loadLessons())
</script>

<template>
  <div class="space-y-6">
    <!-- Переключатель вкладок -->
    <div
      class="inline-flex items-center gap-1 bg-white rounded-xl shadow-lg border border-indigo-100 p-1.5"
    >
      <button
        type="button"
        @click="switchTab('lessons')"
        class="px-5 py-2.5 rounded-lg text-sm font-bold transition-colors"
        :class="tab === 'lessons' ? 'bg-slate-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'"
      >
        Уроки
      </button>
      <button
        type="button"
        @click="switchTab('orders')"
        class="px-5 py-2.5 rounded-lg text-sm font-bold transition-colors"
        :class="tab === 'orders' ? 'bg-slate-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'"
      >
        Покупки
      </button>
    </div>

    <!-- ============ Вкладка «Уроки» ============ -->
    <div v-show="tab === 'lessons'">
      <!-- Ошибка -->
      <div
        v-if="lessonsError"
        class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-10 text-center"
      >
        <h3 class="text-lg font-bold text-slate-600 mb-2">Не удалось загрузить уроки</h3>
        <p class="text-sm text-slate-400 mb-6">Проверьте соединение и попробуйте ещё раз.</p>
        <button
          @click="loadLessons()"
          class="px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
        >
          Повторить
        </button>
      </div>

      <!-- Пустая библиотека -->
      <div
        v-else-if="lessonsLoaded && lessons.length === 0"
        class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-10 lg:p-16 text-center"
      >
        <div
          class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-100 text-slate-400 mb-4"
        >
          <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
            />
          </svg>
        </div>
        <h3 class="text-lg font-bold text-slate-600 mb-2">Библиотека пуста</h3>
        <p class="text-sm text-slate-400 mb-6">
          Купленные уроки и курсы появятся здесь. Загляните в каталог, чтобы выбрать что-нибудь
          интересное.
        </p>
        <router-link
          to="/products"
          class="inline-block px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
        >
          Перейти в каталог
        </router-link>
      </div>

      <!-- Сетка доступных уроков -->
      <template v-else>
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          <div
            v-for="item in lessons"
            :key="item.lesson_id"
            class="group flex flex-col bg-white rounded-xl overflow-hidden border border-indigo-100 shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all duration-300"
          >
            <!-- Превью -->
            <div class="relative aspect-video bg-slate-900 overflow-hidden">
              <video
                v-if="item.title_video_url"
                :src="item.title_video_url"
                muted
                loop
                playsinline
                class="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-700"
              ></video>
              <img
                v-else-if="item.title_image_url"
                :src="item.title_image_url"
                :alt="item.title"
                class="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-all duration-700"
              />
              <div v-else class="absolute inset-0 flex items-center justify-center bg-slate-800">
                <svg
                  class="w-12 h-12 text-slate-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.5"
                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
              </div>

              <!-- Как открыт: прямая покупка или через курс -->
              <div class="absolute top-3 left-3">
                <span
                  class="px-3 py-1 bg-green-600/90 backdrop-blur-sm text-white text-[10px] font-black uppercase tracking-widest rounded shadow-md"
                >
                  {{ item.via_course ? 'Через курс' : 'Куплено' }}
                </span>
              </div>
            </div>

            <!-- Контент -->
            <div class="p-5 grow flex flex-col">
              <h3
                class="text-base font-black text-slate-600 mb-2 group-hover:text-amber-600 transition-colors leading-tight line-clamp-2"
              >
                {{ item.title }}
              </h3>

              <p v-if="item.course" class="text-xs font-bold text-slate-400 mb-2 line-clamp-1">
                Курс: {{ item.course.title }}
              </p>

              <p v-if="item.description" class="text-sm text-slate-500 leading-relaxed line-clamp-2 mb-4">
                {{ item.description }}
              </p>

              <div class="mt-auto flex items-center justify-between gap-3">
                <!-- Срок доступа: бессрочно или обратный отсчёт -->
                <span
                  class="text-xs font-bold px-2.5 py-1 rounded-md"
                  :class="{
                    'text-slate-400 bg-slate-50': describeAccess({ expiresAt: item.expires_at }).tone === 'ok',
                    'text-amber-700 bg-amber-50': describeAccess({ expiresAt: item.expires_at }).tone === 'warn',
                    'text-red-600 bg-red-50': describeAccess({ expiresAt: item.expires_at }).tone === 'expired',
                  }"
                >
                  {{ describeAccess({ expiresAt: item.expires_at }).label }}
                </span>
                <router-link
                  :to="`/products/${item.lesson_id}`"
                  class="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-600 text-white text-sm font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
                >
                  <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Смотреть
                </router-link>
              </div>
            </div>
          </div>
        </div>

        <!-- Показ ещё / загрузка -->
        <div class="mt-6 flex justify-center">
          <button
            v-if="lessonsLoaded && lessonsHasMore"
            @click="loadLessons(true)"
            :disabled="lessonsLoading"
            class="px-8 py-3 border-2 border-slate-300 text-slate-500 font-bold rounded-lg hover:border-slate-500 hover:text-slate-600 transition-all duration-300 disabled:opacity-60"
          >
            {{ lessonsLoading ? 'Загрузка…' : 'Показать ещё' }}
          </button>
        </div>
      </template>
    </div>

    <!-- ============ Вкладка «Покупки» ============ -->
    <div v-show="tab === 'orders'">
      <!-- Ошибка -->
      <div
        v-if="ordersError"
        class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-10 text-center"
      >
        <h3 class="text-lg font-bold text-slate-600 mb-2">Не удалось загрузить покупки</h3>
        <p class="text-sm text-slate-400 mb-6">Проверьте соединение и попробуйте ещё раз.</p>
        <button
          @click="loadOrders()"
          class="px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
        >
          Повторить
        </button>
      </div>

      <!-- Пустая история -->
      <div
        v-else-if="ordersLoaded && orders.length === 0"
        class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-10 lg:p-16 text-center"
      >
        <h3 class="text-lg font-bold text-slate-600 mb-2">Покупок пока не было</h3>
        <p class="text-sm text-slate-400 mb-6">
          Оформленные заказы с суммой и сроком доступа появятся здесь.
        </p>
        <router-link
          to="/products"
          class="inline-block px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
        >
          Перейти в каталог
        </router-link>
      </div>

      <!-- Список заказов -->
      <template v-else>
        <div class="bg-white rounded-2xl shadow-lg border border-indigo-100 overflow-hidden">
          <ul class="divide-y divide-indigo-100">
            <li
              v-for="order in orders"
              :key="order.order_id"
              class="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 p-5 lg:p-6"
            >
              <div class="grow min-w-0">
                <h3 class="font-bold text-slate-700 leading-tight line-clamp-2">
                  {{ order.title }}
                </h3>
                <p class="text-xs text-slate-400 mt-1">
                  {{ order.product_type === 'course' ? 'Курс' : 'Урок' }}
                  · оформлен {{ formatDate(order.created_at) }}
                </p>
              </div>

              <div class="flex items-center gap-4 sm:gap-6 shrink-0">
                <span class="text-base font-black text-slate-600 whitespace-nowrap">
                  {{ formatPrice(order.amount) }}
                </span>

                <!-- Состояние доступа по этому заказу -->
                <span
                  class="text-xs font-bold px-2.5 py-1 rounded-md whitespace-nowrap"
                  :class="{
                    'text-slate-400 bg-slate-50': describeAccess(order.access).tone === 'ok',
                    'text-amber-700 bg-amber-50': describeAccess(order.access).tone === 'warn',
                    'text-red-600 bg-red-50': describeAccess(order.access).tone === 'expired',
                  }"
                >
                  {{ describeAccess(order.access).label }}
                </span>
              </div>
            </li>
          </ul>
        </div>

        <!-- Показ ещё / загрузка -->
        <div class="mt-6 flex justify-center">
          <button
            v-if="ordersLoaded && ordersHasMore"
            @click="loadOrders(true)"
            :disabled="ordersLoading"
            class="px-8 py-3 border-2 border-slate-300 text-slate-500 font-bold rounded-lg hover:border-slate-500 hover:text-slate-600 transition-all duration-300 disabled:opacity-60"
          >
            {{ ordersLoading ? 'Загрузка…' : 'Показать ещё' }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
