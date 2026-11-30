import { computed, reactive } from 'vue'

// Купленные товары — тоже личные данные, поэтому ключ хранения по пользователю.
const STORAGE_PREFIX = 'library:'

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
    // Приватный режим или переполнение хранилища
  }
}

export function useLibrary() {
  const count = computed(() => state.items.length)
  const isEmpty = computed(() => state.items.length === 0)
  const isGuest = computed(() => state.ownerId === null)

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

  function reset() {
    state.ownerId = null
    state.items.splice(0)
  }

  // Ключ товара — product_id (урок или курс).
  function addMany(products) {
    if (!state.ownerId || !Array.isArray(products)) return 0

    let added = 0

    for (const item of products) {
      const key = item?.product_id
      if (key === null || key === undefined || key === '') continue
      if (!state.items.some((i) => i.product_id === key)) {
        state.items.push({ ...item, purchasedAt: new Date().toISOString() })
        added += 1
      }
    }

    if (added > 0) persist()
    return added
  }

  function has(productId) {
    return state.items.some((i) => i.product_id === productId)
  }

  return {
    items: state.items,
    count,
    isEmpty,
    isGuest,
    addMany,
    has,
    loadForUser,
    reset,
  }
}
