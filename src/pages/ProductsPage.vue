<script setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { API } from '@/constants/api'
import { accessPeriodLabel } from '@/stores/format'

// Каталог товаров (docs/openapi.yaml, «Товары»): уроки и курсы.
// GET /api/products?page=&pageSize=[&type=lesson|course]
const products = ref([])
const loading = ref(true)
const error = ref(null)

const router = useRouter()

// Фильтр по типу товара (параметр type из спеки): урок / курс
const TABS = [
  { value: 'lesson', label: 'Уроки' },
  { value: 'course', label: 'Курсы' },
]
const typeFilter = ref('lesson')

// Пагинация
const page = ref(1)
const pageSize = ref(5)
const totalPages = ref(1)
const hasMore = ref(true)
const isLoadingMore = ref(false)

// Управление видео (только товары типа lesson)
const videoRefs = ref({})
const activeVideoId = ref(null)

// Sentinel для infinite scroll
const sentinelRef = ref(null)
let observer = null

const formatPrice = (price) => {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(Number(price) || 0)
}

const isCourse = (product) => product?.product_type === 'course'

const plural = (n, [one, few, many]) => {
  const abs = Math.abs(Number(n) || 0) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last > 1 && last < 5) return few
  if (last === 1) return one
  return many
}

// Превью-медиа товара: у урока — видео, иначе обложка
const previewVideo = (product) => (isCourse(product) ? '' : product?.lesson?.title_video_url || '')

const coverImage = (product) => product?.cover_image_url || product?.lesson?.title_image_url || ''

// Курс в списке: старт потока + объём программы
const courseMeta = (product) => {
  const parts = []
  if (product?.course_starts_at) {
    parts.push(
      'Старт: ' +
        new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(
          new Date(product.course_starts_at),
        ),
    )
  }
  if (product?.module_count) {
    parts.push(`${product.module_count} ${plural(product.module_count, ['модуль', 'модуля', 'модулей'])}`)
  }
  if (product?.lesson_count) {
    parts.push(`${product.lesson_count} ${plural(product.lesson_count, ['урок', 'урока', 'уроков'])}`)
  }
  return parts.join(' • ')
}

const fetchProducts = async (isLoadMore = false) => {
  if (isLoadMore) {
    isLoadingMore.value = true
  } else {
    loading.value = true
  }
  error.value = null

  try {
    const params = new URLSearchParams({
      page: String(page.value),
      pageSize: String(pageSize.value),
      type: typeFilter.value,
    })

    const response = await fetch(`${API.products.list}?${params}`)
    if (!response.ok) throw new Error('Не удалось загрузить каталог')

    const data = await response.json()

    if (isLoadMore) {
      products.value = [...products.value, ...data.items]
    } else {
      products.value = data.items
    }

    totalPages.value = data.pages ?? 1
    if (page.value >= totalPages.value) {
      hasMore.value = false
    }
  } catch (err) {
    console.error('Ошибка при загрузке каталога:', err)
    error.value = 'Произошла ошибка при загрузке. Пожалуйста, попробуйте позже.'
  } finally {
    loading.value = false
    isLoadingMore.value = false
  }
}

const setFilter = (value) => {
  if (value === typeFilter.value) return
  typeFilter.value = value
  page.value = 1
  products.value = []
  hasMore.value = true
  fetchProducts()
}

const loadMore = () => {
  if (isLoadingMore.value || !hasMore.value || loading.value) return
  page.value++
  fetchProducts(true)
}

// --- ЛОГИКА ВИДЕО ---
const setVideoRef = (el, id) => {
  if (el) videoRefs.value[id] = el
}

const toggleVideo = (product) => {
  const id = product?.product_id
  const video = videoRefs.value[id]
  if (!video) return

  if (activeVideoId.value === id) {
    video.pause()
    video.muted = true
    activeVideoId.value = null
  } else {
    if (activeVideoId.value && videoRefs.value[activeVideoId.value]) {
      const prevVideo = videoRefs.value[activeVideoId.value]
      prevVideo.pause()
      prevVideo.muted = true
    }
    video.muted = false
    video.play().catch((e) => console.log('Ошибка воспроизведения:', e))
    activeVideoId.value = id
  }
}

const goProduct = (product) => {
  router.push({ name: 'product', params: { id: product.product_id } })
}

// --- INFINITE SCROLL ---
const disconnectObserver = () => {
  if (observer) {
    observer.disconnect()
    observer = null
  }
}

const setupObserver = () => {
  disconnectObserver()

  const el = sentinelRef.value
  if (!el) return

  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      if (!entry) return
      if (
        entry.isIntersecting &&
        hasMore.value &&
        !isLoadingMore.value &&
        !loading.value &&
        !error.value
      ) {
        loadMore()
      }
    },
    {
      root: null,
      rootMargin: '400px',
      threshold: 0,
    },
  )

  observer.observe(el)
}

watch([sentinelRef, isLoadingMore, hasMore, loading, error], () => {
  nextTick(() => {
    setupObserver()
  })
})

onMounted(async () => {
  await fetchProducts()
})

onUnmounted(() => {
  disconnectObserver()
})
</script>

<template>
  <div class="min-h-screen bg-slate-50 font-sans text-slate-900 relative">
    <!-- Header Section -->
    <section class="pt-6 pb-2 md:pt-12 md:pb-4 lg:pt-16 lg:pb-6 bg-white">
      <div class="max-w-[1600px] mx-auto px-3 md:px-6">
        <div class="text-center max-w-3xl mx-auto mb-4 md:mb-8 lg:mb-12">
          <div class="text-center max-w-3xl mx-auto mb-4 lg:mb-6">
            <h2 class="text-3xl lg:text-5xl text-slate-600 mb-2 uppercase tracking-tight">
              Каталог
            </h2>
            <p class="text-lg text-slate-600">
              Видеоуроки и курсы: от простых композиций до целых потоков программ
            </p>
          </div>

          <!-- Фильтр по типу товара -->
          <div class="flex items-center justify-center gap-2 flex-wrap" role="tablist">
            <button
              v-for="tab in TABS"
              :key="tab.value"
              type="button"
              role="tab"
              :aria-selected="typeFilter === tab.value"
              @click="setFilter(tab.value)"
              class="px-4 py-2 text-[10px] md:text-xs font-black uppercase tracking-widest rounded-full border-2 transition-all duration-300"
              :class="
                typeFilter === tab.value
                  ? 'bg-slate-600 border-slate-600 text-white'
                  : 'bg-white border-slate-200 text-slate-500 hover:border-slate-400'
              "
            >
              {{ tab.label }}
            </button>
          </div>
        </div>
        <!-- Состояние загрузки -->
        <div v-if="loading" class="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-5 gap-2 md:gap-5">
          <div
            v-for="i in 4"
            :key="i"
            class="bg-white rounded-lg md:rounded-xl border border-indigo-100 p-3 md:p-6 animate-pulse"
          >
            <div class="aspect-video bg-slate-200 rounded mb-3 md:mb-6"></div>
            <div class="h-4 md:h-6 bg-slate-200 rounded w-3/4 mb-2 md:mb-4"></div>
            <div class="h-3 md:h-4 bg-slate-200 rounded w-full mb-1 md:mb-2"></div>
            <div class="h-3 md:h-4 bg-slate-200 rounded w-5/6 mb-3 md:mb-6"></div>
            <div class="h-8 md:h-10 bg-slate-200 rounded w-full"></div>
          </div>
        </div>

        <!-- Состояние ошибки -->
        <div v-else-if="error" class="text-center py-8 md:py-12">
          <div
            class="inline-flex items-center justify-center w-12 h-12 md:w-16 md:h-16 rounded-full bg-red-100 text-red-600 mb-3 md:mb-4"
          >
            <svg
              class="w-6 h-6 md:w-8 md:h-8"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              ></path>
            </svg>
          </div>
          <h3 class="text-lg md:text-xl font-bold text-slate-600 mb-2">Что-то пошло не так</h3>
          <p class="text-sm md:text-base text-slate-500 mb-4 md:mb-6">{{ error }}</p>
          <button
            @click="fetchProducts()"
            class="px-5 py-2.5 md:px-6 md:py-3 text-sm md:text-base bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300"
          >
            Попробовать снова
          </button>
        </div>

        <!-- Пустой каталог (например, фильтр «Курсы», а курсов пока нет) -->
        <div v-else-if="products.length === 0" class="text-center py-12 md:py-20">
          <p class="text-slate-400 text-xs md:text-sm uppercase tracking-widest font-bold">
            Пока ничего нет
          </p>
        </div>

        <!-- Сетка товаров: 2 колонки на мобилках, 5 на md и lg -->
        <div v-else class="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-5 gap-2 md:gap-5">
          <article
            v-for="product in products"
            :key="product.product_id"
            class="group relative flex flex-col bg-slate-100 rounded-lg md:rounded-xl overflow-hidden border border-indigo-100 shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all duration-300"
          >
            <!-- Медиа-блок: у урока — превью-видео, у курса (или без видео) — обложка -->
            <div class="relative aspect-video bg-slate-900 overflow-hidden">
              <video
                v-if="previewVideo(product)"
                :ref="(el) => setVideoRef(el, product.product_id)"
                :src="previewVideo(product)"
                muted
                loop
                playsinline
                class="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-700"
                :class="{ 'scale-105': activeVideoId === product.product_id }"
              ></video>
              <img
                v-else-if="coverImage(product)"
                :src="coverImage(product)"
                :alt="product.title"
                loading="lazy"
                class="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-all duration-700"
              />
              <!-- Fallback, если медиа нет -->
              <div v-else class="absolute inset-0 flex items-center justify-center bg-slate-800">
                <svg
                  class="w-10 h-10 md:w-16 md:h-16 text-slate-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.5"
                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                  ></path>
                </svg>
              </div>
              <!-- Кнопка Play/Pause (только у уроков с видео) -->
              <button
                v-if="previewVideo(product)"
                @click.stop.prevent="toggleVideo(product)"
                class="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/10 transition-colors duration-300 w-full h-full"
                :aria-label="activeVideoId === product.product_id ? 'Пауза' : 'Воспроизвести'"
              >
                <div
                  class="w-9 h-9 md:w-14 md:h-14 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow-lg hover:scale-110 hover:bg-amber-500 hover:text-white transition-all duration-300 text-slate-600"
                >
                  <svg
                    v-if="activeVideoId !== product.product_id"
                    class="w-4 h-4 md:w-6 md:h-6 ml-0.5 md:ml-1"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z"></path>
                  </svg>
                  <svg v-else class="w-4 h-4 md:w-6 md:h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path>
                  </svg>
                </div>
              </button>
              <!-- Бейдж типа товара -->
              <div class="absolute top-2 left-2 md:top-4 md:left-4 pointer-events-none">
                <span
                  class="px-1.5 py-0.5 md:px-3 md:py-1 bg-slate-900/80 backdrop-blur-md text-white text-[8px] md:text-[10px] font-black uppercase tracking-widest rounded shadow-md flex items-center gap-1"
                >
                  <svg
                    class="w-2 h-2 md:w-3 md:h-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                    ></path>
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    ></path>
                  </svg>
                  {{ isCourse(product) ? 'Курс' : 'Урок' }}
                </span>
              </div>
            </div>
            <!-- Контент карточки -->
            <div class="p-2.5 md:p-6 lg:p-6 grow flex flex-col">
              <h3
                class="text-base md:text-xl font-black text-slate-600 mb-3 md:mb-3 group-hover:text-amber-600 transition-colors leading-tight line-clamp-3"
              >
                {{ product.title }}
              </h3>
              <p
                class="text-sm md:text-sm text-slate-600 leading-relaxed mb-3 md:mb-3 line-clamp-4 md:line-clamp-4"
              >
                {{ product.description }}
              </p>
              <!-- Курс: старт потока и объём программы -->
              <p
                v-if="isCourse(product) && courseMeta(product)"
                class="text-[10px] md:text-xs font-bold uppercase tracking-wide text-slate-500 mb-3 md:mb-4"
              >
                {{ courseMeta(product) }}
              </p>
              <!-- Футер карточки -->
              <div
                class="mt-auto pt-2 md:pt-4 border-t border-dashed md:border-t-2 border-indigo-100 flex items-center justify-between gap-2 md:gap-4"
              >
                <div class="min-w-0">
                  <div class="text-sm md:text-2xl font-black text-slate-600">
                    {{ formatPrice(product.price) }}
                  </div>
                  <!-- Срок доступа: навсегда или на N дней (Product.access_type) -->
                  <div class="text-[9px] md:text-[11px] font-bold text-slate-400 truncate">
                    {{ accessPeriodLabel(product) }}
                  </div>
                </div>
                <button
                  type="button"
                  @click.stop.prevent="goProduct(product)"
                  class="px-2.5 py-2 md:px-4 md:py-2.5 text-[9px] md:text-xs font-bold uppercase tracking-widest rounded-lg transition-all duration-300 bg-slate-600 text-white hover:bg-amber-600 shrink-0"
                >
                  ПОДРОБНЕЕ
                </button>
              </div>
            </div>
          </article>
        </div>
        <!-- Индикатор подгрузки -->
        <div
          v-if="isLoadingMore"
          class="flex justify-center items-center mt-6 mb-2 md:mt-10 md:mb-4 py-2 md:py-4"
        >
          <div
            class="w-10 h-10 md:w-14 md:h-14 rounded-full bg-white border border-indigo-100 shadow-lg flex items-center justify-center"
          >
            <svg
              class="w-6 h-6 md:w-8 md:h-8 text-amber-600 animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4"
              ></circle>
              <path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
          </div>
        </div>

        <!-- Сообщение, когда всё загружено -->
        <div
          v-if="!loading && !error && products.length > 0 && page >= totalPages"
          class="mt-8 md:mt-12 mb-2 md:mb-4 text-center py-6 md:py-10 border-t border-dashed md:border-t-2 border-indigo-100"
        >
          <div class="inline-flex items-center gap-3 text-slate-400 text-xs md:text-sm uppercase tracking-widest font-bold">
            <span class="w-8 h-px bg-indigo-100"></span>
            Все товары на странице
            <span class="w-8 h-px bg-indigo-100"></span>
          </div>
        </div>

        <!-- Sentinel для IntersectionObserver -->
        <div v-if="hasMore && products.length > 0" ref="sentinelRef" class="h-1"></div>
      </div>
    </section>
  </div>
</template>
