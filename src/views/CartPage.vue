<script setup>
import { ref, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCart } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'
import { accessPeriodLabel, formatPrice } from '@/stores/format'
import { API } from '@/constants/api'
import { apiFetch } from '@/lib/http'

const route = useRoute()
const router = useRouter()
const { items, total, count, isEmpty, has, setItems } = useCart()
const auth = useAuthStore()

function loginRedirect() {
  router.push({ path: '/login', query: { redirect: route.fullPath } })
}

// Загружает серверную корзину в кэш (setItems → persist → storage-событие
// обновляет соседние вкладки). false при ошибке сети/401 — вызывающий в
// этом случае добирает состояние командой до сервера. 401 разбирает
// apiFetch: single-flight refresh + один повтор, мертва сессия — уже
// уведён на /login.
async function fetchCart() {
  if (!auth.isAuthenticated) return false
  try {
    const res = await apiFetch(API.cart.current)
    if (!res.ok) return false
    setItems((await res.json()).items)
    return true
  } catch {
    /* нет сети — остаёмся на локальном кэше */
    return false
  }
}

// DELETE /api/cart/items: полная очистка одним запросом (clearCart).
// Синхронизация серверной корзины заранее не нужна: сервер чистит свою
// корзину целиком и возвращает пустую — исчезнут и строки, о которых
// локальный кэш не знает (добавлены из другой вкладки/устройства).
const clearing = ref(false)

async function apiClearCart() {
  if (clearing.value) return
  if (!auth.isAuthenticated) {
    loginRedirect()
    return
  }
  clearing.value = true
  try {
    const res = await apiFetch(API.cart.clear, {
      method: 'DELETE',
    })
    if (res.status === 401) {
      // Сессия мертва — apiFetch уже уводит на /login (тост не нужен);
      // иначе сеть: удаление не подтверждено, локальный кэш не трогаем
      if (auth.isAuthenticated) showToast('Не удалось очистить корзину', 'info')
      return
    }
    if (!res.ok) {
      showToast('Не удалось очистить корзину', 'info')
      return
    }
    setItems((await res.json()).items)
    showToast('Корзина очищена')
  } catch {
    showToast('Не удалось очистить корзину', 'info')
  } finally {
    clearing.value = false
  }
}

// DELETE /api/cart/items/{productID}: поштучное удаление.
// Сначала подтягиваем серверную корзину и шлём DELETE только если товар
// после синхронизации в ней ещё есть; сервер возвращает актуальную корзину,
// записываем её в кэш — storage-событие обновляет соседние вкладки.
const removingId = ref(null)

async function apiRemoveFromCart(productId) {
  if (removingId.value || productId === null || productId === undefined) return
  if (!auth.isAuthenticated) {
    loginRedirect()
    return
  }
  removingId.value = productId
  try {
    // 1) Синхронизация: товар мог уже исчезнуть с сервера (убрали из
    // соседней вкладки) — тогда DELETE дублирует состояние и не нужен.
    if ((await fetchCart()) && !has(productId)) return
    // 2) DELETE /api/cart/items/{productID}
    const res = await apiFetch(API.cart.byProductId(productId), {
      method: 'DELETE',
    })
    if (res.status === 401) {
      // Сессия мертва — apiFetch уже уводит на /login (тост не нужен);
      // иначе сеть: удаление не подтверждено, товар остаётся в кэше
      if (auth.isAuthenticated) showToast('Не удалось удалить товар из корзины', 'info')
      return
    }
    if (res.status === 404) {
      // CART_ITEM_NOT_FOUND: на сервере такого уже нет (например, убрали
      // из другой вкладки) — десинхронизация, пересинхронизируем кэш
      fetchCart()
      return
    }
    if (!res.ok) {
      showToast('Не удалось удалить товар из корзины', 'info')
      return
    }
    const removed = items.find((i) => i.product_id === productId)
    setItems((await res.json()).items)
    showToast(`«${removed?.title ?? 'Товар'}» удалён из корзины`)
  } catch {
    showToast('Не удалось удалить товар из корзины', 'info')
  } finally {
    removingId.value = null
  }
}

// --- Тост-уведомление ---
const toast = ref(null)
let toastTimer = null
function showToast(message, tone = 'success') {
  toast.value = { message, tone }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 2600)
}
onUnmounted(() => clearTimeout(toastTimer))

// «Перейти к оплате» — POST /api/purchase (спека docs/README.md,
// «Покупка»): оплата эмулируется, но записи в базе — как при реальной:
// в одной транзакции открывается доступ (урок → user_lessons,
// курс → user_courses), создаются paid-заказы и корзина очищается
// на сервере. Локальное состояние трогаем только после 200 — иначе
// «купленный» товар может остаться и в корзине, и в библиотеке.
const purchasing = ref(false)

async function handleCheckout() {
  if (purchasing.value || isEmpty.value) return
  purchasing.value = true
  try {
    // 401 разбирает apiFetch: single-flight refresh + один повтор;
    // мертва сессия — уже уведён на /login
    const res = await apiFetch(API.purchase, { method: 'POST' })
    if (res.status === 401) {
      // Сессия мертва — apiFetch уже уводит на /login (тост не нужен);
      // иначе сеть — состояние не меняем, остаёмся на странице корзины
      if (auth.isAuthenticated) showToast('Не удалось оформить покупку', 'info')
      return
    }
    if (res.status === 409) {
      // ALREADY_OWNED: доступ к товару появился между добавлением в
      // корзину и покупкой — покупка не завершена, пересинхронизируемся
      showToast('Некоторые товары уже куплены', 'info')
      fetchCart()
      return
    }
    if (res.status === 400) {
      // CART_EMPTY: на сервере корзина пуста (например, очистили из
      // соседней вкладки) — покупка не проведена, пересинхронизируемся
      showToast('Корзина уже пуста', 'info')
      fetchCart()
      return
    }
    if (!res.ok) {
      showToast('Не удалось оформить покупку', 'info')
      return
    }
    // 200 — PurchaseResult { orders, total }: доступ открыт, корзина
    // очищена сервером. Заказы показываем на экране результата —
    // из них же виден срок доступа каждого товара. Результат кладём
    // в sessionStorage: экран переживает F5, до ухода с него.
    const result = await res.json().catch(() => null)
    sessionStorage.setItem('purchase_result', JSON.stringify(result ?? {}))
    setItems([]) // серверная корзина пуста → кэш; storage-событие
    // обновит соседние вкладки
    router.push('/account/purchase-success')
  } catch {
    showToast('Не удалось оформить покупку', 'info')
  } finally {
    purchasing.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Пустое состояние -->
    <div
      v-if="isEmpty"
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
            d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
          />
        </svg>
      </div>
      <h3 class="text-lg font-bold text-slate-600 mb-2">Корзина пуста</h3>
      <p class="text-sm text-slate-400 mb-6">
        Добавьте уроки или курсы из каталога, чтобы оформить покупку.
      </p>
      <router-link
        to="/products"
        class="inline-block px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
      >
        Перейти в каталог
      </router-link>
    </div>

    <!-- Список уроков в корзине -->
    <template v-else>
      <div class="bg-white rounded-2xl shadow-lg border border-indigo-100 overflow-hidden">
        <div class="p-6 border-b border-indigo-100 flex items-center justify-between">
          <h2 class="text-xl font-black text-slate-600 uppercase tracking-tight">
            Товары в корзине
          </h2>
          <span class="text-sm font-bold text-slate-400">{{ count }} шт.</span>
        </div>

        <ul class="divide-y divide-indigo-100">
          <li
            v-for="item in items"
            :key="item.product_id"
            class="flex items-center gap-4 p-4 lg:p-6 hover:bg-slate-50 transition-colors"
          >
            <!-- Превью -->
            <div
              class="w-20 h-14 lg:w-28 lg:h-20 rounded-lg bg-slate-900 overflow-hidden shrink-0 relative"
            >
              <video
                v-if="item.title_video_url"
                :src="item.title_video_url"
                muted
                class="w-full h-full object-cover opacity-80"
              ></video>
              <img
                v-else-if="item.cover_image_url"
                :src="item.cover_image_url"
                :alt="item.title"
                class="w-full h-full object-cover opacity-90"
              />
              <div v-else class="absolute inset-0 flex items-center justify-center bg-slate-800">
                <svg
                  class="w-6 h-6 text-slate-600"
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
            </div>

            <!-- Название (в корзине показываем тип и срок доступа, описание — на странице товара) -->
            <div class="grow min-w-0">
              <h3 class="font-bold text-slate-700 leading-tight line-clamp-2">
                {{ item.title }}
              </h3>
              <div class="flex items-center gap-2 mt-1.5">
                <span class="text-xs text-slate-400">
                  {{ item.product_type === 'course' ? 'Курс' : 'Урок' }}
                </span>
                <span
                  class="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-50 text-slate-500 whitespace-nowrap"
                >
                  {{ accessPeriodLabel(item) }}
                </span>
              </div>
            </div>

            <!-- Цена -->
            <div class="text-base lg:text-lg font-black text-slate-600 whitespace-nowrap">
              {{ formatPrice(item.price) }}
            </div>

            <!-- Удалить -->
            <button
              @click="apiRemoveFromCart(item.product_id)"
              :disabled="removingId === item.product_id"
              class="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors disabled:opacity-60"
              :aria-label="`Удалить ${item.title} из корзины`"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </button>
          </li>
        </ul>
      </div>

      <!-- Итого -->
      <div class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-6 lg:p-8">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div class="text-sm font-bold text-slate-400 uppercase tracking-widest">Итого</div>
            <div class="text-3xl font-black text-slate-600 mt-1">{{ formatPrice(total) }}</div>
          </div>
          <div class="flex gap-3">
            <button
              @click="apiClearCart"
              :disabled="clearing"
              class="px-5 py-3 border-2 border-slate-300 text-slate-500 font-bold rounded-lg hover:border-red-400 hover:text-red-500 transition-all duration-300 disabled:opacity-60"
            >
              {{ clearing ? 'Очистка…' : 'Очистить' }}
            </button>
            <button
              @click="handleCheckout"
              :disabled="purchasing"
              class="px-8 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300 shadow-md disabled:opacity-60"
            >
              {{ purchasing ? 'Оформление…' : 'Перейти к оплате' }}
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Тост -->
    <div
      v-if="toast"
      role="status"
      aria-live="polite"
      class="fixed bottom-6 right-4 md:right-6 z-50 flex items-center gap-3 max-w-xs md:max-w-sm px-4 py-3 rounded-xl shadow-xl border bg-white text-slate-700 text-sm font-bold"
      :class="toast.tone === 'success' ? 'border-amber-300' : 'border-indigo-100'"
    >
      <span
        class="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
        :class="
          toast.tone === 'success' ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-500'
        "
      >
        <svg
          v-if="toast.tone === 'success'"
          class="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path>
        </svg>
        <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          ></path>
        </svg>
      </span>
      <span>{{ toast.message }}</span>
    </div>
  </div>
</template>
