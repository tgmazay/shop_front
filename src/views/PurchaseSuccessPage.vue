<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { formatPrice } from '@/stores/format'

// Экран результата покупки (docs/openapi.yaml, PurchaseResult):
// POST /api/purchase вернул { orders, total } — показываем, что куплено
// и сколько оплачено. Данные — из sessionStorage (CartPage кладёт их до
// перехода), поэтому F5 не теряет экран; покинули — стираем.
const router = useRouter()

const result = ref(null)
const hasResult = ref(false)

onMounted(() => {
  try {
    const raw = sessionStorage.getItem('purchase_result')
    if (raw) {
      result.value = JSON.parse(raw)
      hasResult.value = true
    }
  } catch {
    /* повреждённые данные — показываем заглушку */
  }
})

onBeforeUnmount(() => {
  sessionStorage.removeItem('purchase_result')
})

const orders = computed(() => result.value?.orders ?? [])
const total = computed(() => {
  const value = Number(result.value?.total)
  return Number.isFinite(value) ? value : null
})
</script>

<template>
  <div class="space-y-6">
    <div class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-8 lg:p-12 text-center">
      <div
        class="inline-flex items-center justify-center w-20 h-20 rounded-full bg-green-100 text-green-600 mb-5"
      >
        <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <h2 class="text-2xl font-black text-slate-600 uppercase tracking-tight mb-2">
        Покупка оформлена
      </h2>
      <p class="text-sm text-slate-400 mb-8">
        Доступ открыт — материалы уже в вашей библиотеке
      </p>

      <!-- Список оформленных заказов -->
      <ul v-if="hasResult && orders.length > 0" class="text-left divide-y divide-indigo-100 mb-8">
        <li
          v-for="order in orders"
          :key="order.order_id"
          class="flex items-center justify-between gap-4 py-4"
        >
          <div class="min-w-0">
            <p class="font-bold text-slate-700 leading-tight line-clamp-2">{{ order.title }}</p>
            <p class="text-xs text-slate-400 mt-1">
              {{ order.product_type === 'course' ? 'Курс' : 'Урок' }}
            </p>
          </div>
          <span class="text-base font-black text-slate-600 whitespace-nowrap">
            {{ formatPrice(order.amount) }}
          </span>
        </li>
      </ul>

      <!-- Итог -->
      <div
        v-if="total !== null"
        class="flex items-center justify-between gap-4 max-w-sm mx-auto mb-8 px-5 py-4 bg-slate-50 border border-slate-200 rounded-xl"
      >
        <span class="text-sm font-bold text-slate-400 uppercase tracking-widest">Оплачено</span>
        <span class="text-2xl font-black text-slate-600">{{ formatPrice(total) }}</span>
      </div>

      <div class="flex flex-col sm:flex-row items-center justify-center gap-3">
        <router-link
          to="/account/library"
          class="w-full sm:w-auto px-8 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300 shadow-md"
        >
          Перейти в библиотеку
        </router-link>
        <button
          @click="router.push('/products')"
          class="w-full sm:w-auto px-8 py-3 border-2 border-slate-300 text-slate-500 font-bold rounded-lg hover:border-slate-500 hover:text-slate-600 transition-all duration-300"
        >
          В каталог
        </button>
      </div>
    </div>

    <!-- Результат утерян (например, открыта страница напрямую) -->
    <div
      v-if="!hasResult"
      class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-10 text-center"
    >
      <h3 class="text-lg font-bold text-slate-600 mb-2">Данные покупки не найдены</h3>
      <p class="text-sm text-slate-400 mb-6">
        Попробуйте открыть библиотеку — там все купленные материалы.
      </p>
      <router-link
        to="/account/library"
        class="inline-block px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
      >
        Перейти в библиотеку
      </router-link>
    </div>
  </div>
</template>
