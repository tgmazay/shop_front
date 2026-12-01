import { computed, reactive } from 'vue'

// Корзина привязана к авторизованному пользователю.
// Гость корзиной не пользуется: add() вернёт ошибку unauthorized.
const STORAGE_PREFIX = 'cart:'

const state = reactive({
  items: [],
  ownerId: null,
})

function storageKey(userId) {
  return `${STORAGE_PREFIX}${userId}`
}

function readItems(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function persist() {
  if (!state.ownerId) return

  try {
    localStorage.setItem(storageKey(state.ownerId), JSON.stringify(state.items))
  } catch {
    // Приватный режим или переполнение хранилища — работаем только в памяти
  }
}

// Две открытые вкладки одной учётки: запись в localStorage в одной вкладке
// приходит в соседние как событие storage — подхватываем свежий список.
// Событие не приходит в вкладку, которая сама писала: её стор и так актуален.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!state.ownerId) return
    // e.key === null — хранилище очищено целиком, считаем корзину пустой
    if (e.key !== null && e.key !== storageKey(state.ownerId)) return
    state.items.splice(0, state.items.length, ...readItems(state.ownerId))
  })
}

export function useCart() {
  const total = computed(() => state.items.reduce((sum, item) => sum + Number(item.price ?? 0), 0))
  const count = computed(() => state.items.length)
  const isEmpty = computed(() => state.items.length === 0)
  const isGuest = computed(() => state.ownerId === null)

  // Вызывается auth-стором при входе/восстановлении сессии
  function loadForUser(userId) {
    if (userId === null || userId === undefined) {
      reset()
      return
    }

    const id = String(userId)
    if (state.ownerId === id) return

    state.ownerId = id
    state.items.splice(0, state.items.length, ...readItems(id))
  }

  // Выход из аккаунта: чистим память, сохранённая корзина остаётся на диске
  function reset() {
    state.ownerId = null
    state.items.splice(0)
  }

  // Товар — любой product_id (урок или курс), ключ — product_id.
  function add(item) {
    if (!state.ownerId) return { ok: false, reason: 'unauthorized' }

    const key = item?.product_id
    if (key === null || key === undefined || key === '') return { ok: false, reason: 'invalid' }

    if (state.items.some((i) => i.product_id === key)) {
      return { ok: false, reason: 'duplicate' }
    }

    state.items.push({ ...item })
    persist()
    return { ok: true }
  }

  function remove(productId) {
    const idx = state.items.findIndex((i) => i.product_id === productId)
    if (idx !== -1) {
      state.items.splice(idx, 1)
      persist()
    }
  }

  function clear() {
    state.items.splice(0)
    persist()
  }

  function has(productId) {
    return state.items.some((i) => i.product_id === productId)
  }

  // Полная замена содержимого: синхронизация с серверной корзиной
  // (ответы GET /api/cart и PUT /api/cart/items/{productID}).
  function setItems(items) {
    const list = Array.isArray(items) ? items : []
    state.items.splice(0, state.items.length, ...list.map((i) => ({ ...i })))
    persist()
  }

  return {
    items: state.items,
    total,
    count,
    isEmpty,
    isGuest,
    add,
    remove,
    clear,
    has,
    setItems,
    loadForUser,
    reset,
  }
}
