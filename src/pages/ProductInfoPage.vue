<script setup>
// ============================================================
//  ProductInfoPage.vue — «Подробнее о товаре» (урок или курс)
//
//  Роут (router/index.js):
//  { path: '/products/:id', name: 'product',
//    component: () => import('@/pages/ProductInfoPage.vue') }
//
//  Данные (docs/openapi.yaml, «Товары»):
//  - product_type=lesson: product.lesson — превью (видео, картинка);
//  - product_type=course: product.course — поток, программа, модули
//    и уроки с drip-расписанием (unlocks_at = starts_at + unlock_days).
// ============================================================
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCart } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'
import { API } from '@/constants/api'
import { apiFetch } from '@/lib/http'
import { accessPeriodLabel } from '@/stores/format'

const route = useRoute()
const router = useRouter()
const { items, has, setItems } = useCart()
const auth = useAuthStore()

const pageRef = ref(null)
const detailsRef = ref(null)

const product = ref(null)
const related = ref([])
const loading = ref(true)
const error = ref(null)

// --- Тип товара ---
const isCourse = computed(() => product.value?.product_type === 'course')
const isLesson = computed(() => !isCourse.value)

// --- Превью урока (product_type=lesson) ---
const videoUrl = computed(() =>
  isLesson.value ? product.value?.lesson?.title_video_url || '' : '',
)
const posterUrl = computed(
  () => product.value?.lesson?.title_image_url || product.value?.cover_image_url || '',
)

// --- Курс (product_type=course, полный ответ «товар по ID») ---
const course = computed(() => (isCourse.value ? (product.value?.course ?? null) : null))
const courseModules = computed(() => course.value?.modules ?? [])
const courseStartsAt = computed(
  () => course.value?.starts_at || product.value?.course_starts_at || '',
)
const courseStartsAtLabel = computed(() =>
  courseStartsAt.value
    ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date(courseStartsAt.value),
      )
    : '',
)
const unlockDaysLabel = (n) =>
  n > 0
    ? `открывается через ${n} ${plural(n, ['день', 'дня', 'дней'])} после старта`
    : 'открывается в день старта'

const plural = (n, [one, few, many]) => {
  const abs = Math.abs(Number(n) || 0) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last > 1 && last < 5) return few
  if (last === 1) return one
  return many
}

// --- Контент платформы (fallback, если API не прислал свои поля) ---
const DEFAULT_INCLUDES = [
  'Видеоурок в высоком качестве',
  'Доступ к уроку навсегда',
  'Список продуктов и реквизита',
  'Схема композиции к уроку',
  'Просмотр на любом устройстве',
]
const STEPS = [
  {
    n: '01',
    title: 'Смотрите',
    text: 'Подробная съёмка процесса: от выбора продуктов и реквизита до финального кадра.',
  },
  {
    n: '02',
    title: 'Повторяете',
    text: 'Работаете по схеме «Геометрия тарелки»: композиция, свет и детали — по понятным правилам.',
  },
  {
    n: '03',
    title: 'Применяете',
    text: 'Переносите приёмы на свои проекты: меню, упаковка, реклама и социальные сети.',
  },
]
const FAQ = [
  {
    q: 'Как я получу доступ после оплаты?',
    a: 'Сразу после оплаты доступ откроется автоматически — товар появится в вашем личном кабинете, ссылку продублируем на почту. Ждать подтверждения не нужно.',
  },
  {
    q: 'Доступ ограничен по времени?',
    a: 'Нет. Это разовая покупка: материал остаётся в вашем кабинете. Для урока — навсегда, для курса — весь поток по drip-расписанию. Без подписок и продлений.',
  },
  {
    q: 'Подойдёт ли материал новичку?',
    a: 'Да. Всё построено по методике «Геометрия тарелки»: интуитивные приёмы разложены на понятные правила композиции, света и работы с реквизитом. Опыт съёмки не требуется.',
  },
  {
    q: 'Можно ли смотреть с телефона или планшета?',
    a: 'Конечно. Плеер адаптирован под любые устройства: смотрите дома на большом экране или повторяйте шаги прямо на съёмочной площадке со смартфона.',
  },
  {
    q: 'Что делать, если останутся вопросы?',
    a: 'Напишите в поддержку — поможем разобраться с материалом. А для регулярной обратной связи и разборов ваших работ есть закрытое сообщество Plate Geometry Club.',
  },
]
const STUDENT_AVATARS = [
  'https://static.tildacdn.com/tild3438-3166-4839-b137-653339613136/IMG_5596.JPG',
  'https://static.tildacdn.com/tild3462-3935-4431-b361-623732353162/photo_2024-05-23_14-.jpg',
  'https://static.tildacdn.com/tild6134-6238-4564-b334-663663366262/000001.jpg',
  'https://static.tildacdn.com/tild3865-3763-4135-b164-666436626438/IMG_3458.jpg',
]
const AUTHOR = {
  name: 'Наталья Цыганова',
  photo:
    'https://optim.tildacdn.com/tild3735-6561-4335-b739-333064303966/-/resize/840x/-/format/webp/039.jpg.webp',
  bio: 'Фудстилист и фудфотограф. С 2013 года создаёт образы для рекламных кампаний брендов и ресторанов, сотрудничает с российскими и международными агентствами. Автор методики «Геометрия тарелки».',
}

// --- Хелперы ---
function toList(v) {
  if (Array.isArray(v)) return v.filter(Boolean)
  if (typeof v === 'string')
    return v
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
  return []
}

const paragraphs = computed(() => {
  if (!product.value) return []
  return toList(product.value.description)
})
const priceLabel = computed(() =>
  product.value && Number(product.value.price) > 0 ? formatPrice(product.value.price) : 'Бесплатно',
)
// Срок доступа (Product.access_type / access_period_days)
const accessPeriod = computed(() => accessPeriodLabel(product.value))
const errorTitle = computed(() =>
  error.value?.includes('не найден') ? 'Товар не найден' : 'Что-то пошло не так',
)

// Состав блока «что входит» в карточке покупки
const purchaseIncludes = computed(() => {
  if (!product.value) return []
  if (isCourse.value) {
    const parts = []
    if (course.value?.curriculum?.title) parts.push(`Программа: ${course.value.curriculum.title}`)
    if (courseStartsAtLabel.value) parts.push(`Старт потока: ${courseStartsAtLabel.value}`)
    if (product.value.module_count) {
      parts.push(
        `${product.value.module_count} ${plural(product.value.module_count, ['модуль', 'модуля', 'модулей'])}`,
      )
    }
    if (product.value.lesson_count) {
      parts.push(
        `${product.value.lesson_count} ${plural(product.value.lesson_count, ['урок', 'урока', 'уроков'])}`,
      )
    }
    parts.push('Уроки открываются по drip-расписанию')
    parts.push('Просмотр на любом устройстве')
    return parts
  }
  return DEFAULT_INCLUDES
})

// --- Загрузка товара (с защитой от гонки при быстрой смене id) ---
let productReq = 0
async function fetchProduct() {
  const req = ++productReq
  loading.value = true
  error.value = null
  product.value = null
  try {
    const res = await fetch(API.products.byId(route.params.id))
    if (req !== productReq) return
    if (res.status === 404) throw new Error('not-found')
    if (!res.ok) throw new Error('bad-response')
    product.value = await res.json()
    document.title = `${product.value.title} — VideoLessons`
  } catch (e) {
    if (req !== productReq) return
    error.value =
      e?.message === 'not-found'
        ? 'Этот товар не найден или снят с публикации.'
        : 'Не удалось загрузить товар. Проверьте соединение и попробуйте ещё раз.'
  } finally {
    if (req === productReq) loading.value = false
  }
}

async function fetchRelated() {
  const id = String(route.params.id)
  related.value = []
  try {
    // Сетка: 5 плашек в ряд на десктопе (≥1024px) и 2×2 на мобильных.
    // Запрашиваем на одну штуку больше: текущий товар тоже может попасть в
    // выдачу, и после его исключения должно остаться ровно нужное число.
    const isMobile = window.innerWidth < 1024
    const count = isMobile ? 4 : 5
    const res = await fetch(`${API.products.list}?type=lesson&page=1&pageSize=${count + 1}`)
    if (!res.ok) return
    const data = await res.json()
    if (id !== String(route.params.id)) return
    related.value = (Array.isArray(data.items) ? data.items : [])
      .filter((x) => String(x.product_id) !== id)
      .slice(0, count)
      .map((x) => ({
        product_id: x.product_id,
        product_type: 'lesson',
        title: x.title ?? 'Видеоурок',
        price: Number(x.price) || 0,
        lesson_id: x.lesson?.lesson_id ?? null,
        title_video_url: x.lesson?.title_video_url ?? '',
        cover_image_url: x.cover_image_url ?? x.lesson?.title_image_url ?? '',
      }))
  } catch {
    /* похожие товары — некритичный блок */
  }
}

// --- Корзина: серверное хранилище (docs/openapi.yaml, «Корзина») ---
// Локальный стор — кэш серверной корзины: состояние всегда приводится
// в соответствие с Cart, который присылает сервер. Ключ — product_id.
const inCart = computed(() => (product.value ? has(product.value.product_id) : false))
const adding = ref(false)

// Все запросы корзины идут через apiFetch (src/lib/http.js): токен из
// auth-стора, credentials: 'include' и стандартная реакция на 401
// (single-flight refresh + один повтор + редирект на /login, если сессия мертва).

// Схема CartItem несёт description и title_video_url (openapi, «Корзина»).
// Подтяжка по product_id через GET /api/products/{id} оставлена фолбэком
// на старые ответы сервера без этих полей: как только бэкенд начнёт их
// присылать (всегда, пустая строка — если у товара их нет), запросы
// перестанут уходить.
const enrichedIds = new Set()

function needsEnrichment(item) {
  return (
    !enrichedIds.has(item.product_id) &&
    (item.description === undefined || item.title_video_url === undefined)
  )
}

function applyProductFields(item, p) {
  return {
    ...item,
    description: p.description ?? item.description ?? '',
    title_video_url: p.lesson?.title_video_url ?? item.title_video_url ?? '',
    cover_image_url: p.cover_image_url ?? item.cover_image_url ?? '',
  }
}

async function enrichItem(item) {
  if (!needsEnrichment(item)) return
  // Товар текущей страницы уже загружен — дополнительный запрос не нужен
  if (product.value && String(product.value.product_id) === String(item.product_id)) {
    const idx = items.findIndex((i) => i.product_id === item.product_id)
    if (idx !== -1) items[idx] = applyProductFields(items[idx], product.value)
    enrichedIds.add(item.product_id)
    return
  }
  try {
    const res = await fetch(API.products.byId(item.product_id))
    if (!res.ok) return
    const p = await res.json()
    const idx = items.findIndex((i) => i.product_id === item.product_id)
    if (idx === -1) return // товар за время запроса убрали из корзины
    items[idx] = applyProductFields(items[idx], p)
    enrichedIds.add(item.product_id)
  } catch {
    /* некритично: превью корзины покажет обложку */
  }
}

// Приводим кэш к серверной корзине, затем дозаполняем недостающие поля.
async function syncCartFromServer(cart) {
  if (!cart || !Array.isArray(cart.items)) return
  // Товар ушёл из корзины — при повторном добавлении поля подтянем заново
  const serverIds = new Set(cart.items.map((i) => i.product_id))
  for (const id of enrichedIds) {
    if (!serverIds.has(id)) enrichedIds.delete(id)
  }
  const localById = new Map(items.map((i) => [i.product_id, i]))
  setItems(
    cart.items.map((item) => ({
      ...localById.get(item.product_id),
      ...item,
    })),
  )
  await Promise.all(items.map(enrichItem))
  setItems([...items]) // персистим обогащённый кэш
}

// Загружает серверную корзину и запускает приведение локального кэша
// к ней (syncCartFromServer, обогащение — фоном). Возвращает распарсенный
// Cart — вызывающий проверяет именно его, а не стор: кэш к моменту ответа
// ещё не обязан догнать запрос (setItems внутри syncCartFromServer догоняет
// его синхронно, но это неявное требование, ломающееся при любом await).
// null — нет сессии или ошибка: вызывающий добирает состояние командой.
async function fetchCart() {
  if (!auth.isAuthenticated) return null
  try {
    // 401 разбирает apiFetch: refresh + один повтор; мертва сессия —
    // уже уведён на /login
    const res = await apiFetch(API.cart.current)
    if (!res.ok) return null
    const cart = await res.json()
    syncCartFromServer(cart)
    return cart
  } catch {
    /* нет сети — остаёмся на локальном кэше */
    return null
  }
}

// PUT /api/cart/items/{productID}: идемпотентен, строку собирает сервер
async function apiAddToCart(item) {
  const id = item?.product_id
  if (id === null || id === undefined || adding.value) return
  if (!auth.isAuthenticated) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  adding.value = true
  try {
    // Сначала синхронизация: товар мог уже попасть в серверную корзину
    // (добавлен из соседней вкладки) — тогда PUT дублирует состояние и не нужен.
    // Проверяем серверный Cart напрямую, а не кэш стора: не зависит от
    // того, синхронно ли кэш обновился к моменту возврата fetchCart.
    const serverCart = await fetchCart()
    if (serverCart?.items?.some((i) => String(i.product_id) === String(id))) {
      showToast('Этот товар уже в корзине', 'info')
      return
    }
    if (!auth.isAuthenticated) {
      // Сессия умерла во время синхронизации (refresh вернул 401) —
      // идти на сервер бессмысленно
      router.push({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    const res = await apiFetch(API.cart.byProductId(id), {
      method: 'PUT',
    })
    if (res.status === 401) {
      // Refresh не выдал токен: либо сессия мертва (apiFetch уже уводит
      // на /login — тост не нужен), либо сеть (остаёмся на локальном кэше)
      if (auth.isAuthenticated) showToast('Не удалось добавить товар в корзину', 'info')
      return
    }
    if (res.status === 409) {
      // ALREADY_OWNED: урок уже куплен или пользователь уже в потоке
      showToast('Доступ к этому товару уже есть', 'info')
      return
    }
    if (!res.ok) {
      showToast('Не удалось добавить товар в корзину', 'info')
      return
    }
    syncCartFromServer(await res.json())
    showToast(`«${item.title}» добавлен в корзину`)
  } catch {
    showToast('Не удалось добавить товар в корзину', 'info')
  } finally {
    adding.value = false
  }
}

function addToCart() {
  if (product.value) apiAddToCart(product.value)
}

function relatedCard(item) {
  apiAddToCart(item)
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

// --- Поделиться ---
async function shareProduct() {
  const url = window.location.href
  const title = product.value?.title ?? 'Товар'
  try {
    if (navigator.share) {
      await navigator.share({ title, url })
      return
    }
    await navigator.clipboard.writeText(url)
    showToast('Ссылка на товар скопирована')
  } catch (e) {
    if (e?.name !== 'AbortError') showToast('Не удалось поделиться ссылкой', 'info')
  }
}

// --- Форматирование и мелкая навигация ---
function formatPrice(price) {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(Number(price) || 0)
}

const faqOpen = ref(0)
function toggleFaq(i) {
  faqOpen.value = faqOpen.value === i ? -1 : i
}

function scrollToDetails() {
  detailsRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function goToCart() {
  router.push('/account/cart')
}

// ============================================================
//  Видеоплеер (только для товаров типа lesson)
// ============================================================

const heroRef = ref(null)
const playerRef = ref(null)
const videoRef = ref(null)

const playing = ref(false)
const started = ref(false)
const muted = ref(true)
const volume = ref(0.8)
const currentTime = ref(0)
const duration = ref(0)
const buffering = ref(false)
const videoFailed = ref(false)
const isFullscreen = ref(false)
const uiActive = ref(true)
const speeds = [1, 1.25, 1.5, 2, 0.75]
const speedIndex = ref(0)
let uiTimer = null

const progress = computed(() =>
  duration.value > 0 ? (currentTime.value / duration.value) * 100 : 0,
)
const isEnded = computed(() => duration.value > 0 && currentTime.value >= duration.value - 0.3)
const speedLabel = computed(() => `${String(speeds[speedIndex.value]).replace('.', ',')}×`)
const durationLabel = computed(() =>
  duration.value ? `${Math.round(duration.value / 60)} мин` : isLesson.value ? 'Видеоурок' : 'Курс',
)
const seekStyle = computed(() => ({
  background: `linear-gradient(to right, #f59e0b 0%, #f59e0b ${progress.value}%, rgba(255,255,255,0.18) ${progress.value}%, rgba(255,255,255,0.18) 100%)`,
}))
const volumeStyle = computed(() => {
  const p = muted.value ? 0 : volume.value * 100
  return { background: `linear-gradient(to right, #e2e8f0 ${p}%, rgba(255,255,255,0.18) ${p}%)` }
})

function formatTime(s) {
  if (!Number.isFinite(s)) return '0:00'
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

function pokeUi() {
  uiActive.value = true
  clearTimeout(uiTimer)
  if (playing.value)
    uiTimer = setTimeout(() => {
      uiActive.value = false
    }, 2600)
}

async function playVideo() {
  const v = videoRef.value
  if (!v || videoFailed.value) return
  if (!started.value) {
    // первый клик — жест пользователя, включаем звук
    muted.value = false
    v.muted = false
    v.volume = volume.value
  }
  try {
    await v.play()
  } catch {
    /* браузер отклонил — пользователь нажмёт ещё раз */
  }
}
function pauseVideo() {
  videoRef.value?.pause()
}
function togglePlay() {
  if (playing.value) pauseVideo()
  else playVideo()
}

function onPlay() {
  playing.value = true
  started.value = true
  buffering.value = false
  pokeUi()
}
function onPause() {
  playing.value = false
  uiActive.value = true
  clearTimeout(uiTimer)
}
function onTime() {
  const v = videoRef.value
  if (v) currentTime.value = v.currentTime
}
function onMeta() {
  const v = videoRef.value
  if (!v) return
  duration.value = v.duration || 0
  v.volume = volume.value
  v.muted = muted.value
  v.playbackRate = speeds[speedIndex.value]
}
function onEnded() {
  playing.value = false
  uiActive.value = true
}
function onWaiting() {
  buffering.value = true
}
function onPlaying() {
  buffering.value = false
}
function onVideoError() {
  videoFailed.value = true
  playing.value = false
  buffering.value = false
}

function onSeekInput(e) {
  const v = videoRef.value
  if (!v || !duration.value || videoFailed.value) return
  const t = (Number(e.target.value) / 100) * duration.value
  v.currentTime = t
  currentTime.value = t
  pokeUi()
}
function seekBy(delta) {
  const v = videoRef.value
  if (!v || !duration.value || videoFailed.value) return
  const t = Math.min(Math.max(currentTime.value + delta, 0), Math.max(duration.value - 0.25, 0))
  v.currentTime = t
  currentTime.value = t
  playVideo()
  pokeUi()
}
function setVolume(e) {
  volume.value = Number(e.target.value)
  const v = videoRef.value
  if (v) {
    v.volume = volume.value
    v.muted = volume.value === 0
    muted.value = v.muted
  }
}
function toggleMute() {
  muted.value = !muted.value
  const v = videoRef.value
  if (v) v.muted = muted.value
  if (!muted.value && volume.value === 0) {
    volume.value = 0.8
    if (v) v.volume = 0.8
  }
}
function cycleSpeed() {
  speedIndex.value = (speedIndex.value + 1) % speeds.length
  const v = videoRef.value
  if (v) v.playbackRate = speeds[speedIndex.value]
}
async function toggleFullscreen() {
  const el = playerRef.value
  if (!el) return
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (el.requestFullscreen) await el.requestFullscreen()
    else videoRef.value?.webkitEnterFullscreen?.() // iOS Safari
  } catch {
    /* fullscreen может быть запрещён — не критично */
  }
}
function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
}

function onPlayerKey(e) {
  const tag = e.target?.tagName
  if (tag === 'BUTTON' || tag === 'INPUT') return
  const k = e.key.toLowerCase()
  if (k === ' ' || k === 'k') {
    e.preventDefault()
    togglePlay()
  } else if (k === 'arrowright') {
    e.preventDefault()
    seekBy(5)
  } else if (k === 'arrowleft') {
    e.preventDefault()
    seekBy(-5)
  } else if (k === 'm') toggleMute()
  else if (k === 'f') toggleFullscreen()
}

// --- Превью похожих уроков по hover ---
function relatedHover(e, on) {
  const v = e.currentTarget.querySelector('video')
  if (!v) return
  if (on) v.play().catch(() => {})
  else {
    v.pause()
    v.currentTime = 0
  }
}

// --- Reveal-анимации при скролле ---
let revealObserver = null
const prefersReducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function setupReveal() {
  revealObserver?.disconnect()
  if (prefersReducedMotion || !('IntersectionObserver' in window)) return
  const els = pageRef.value?.querySelectorAll('[data-reveal]') ?? []
  els.forEach((el) => el.classList.add('reveal'))
  revealObserver = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue
        const el = en.target
        el.classList.add('revealed')
        revealObserver?.unobserve(el)
        const clean = () => {
          el.classList.remove('reveal', 'revealed')
          el.style.transitionDelay = ''
          el.removeEventListener('transitionend', clean)
        }
        el.addEventListener('transitionend', clean)
      }
    },
    { threshold: 0.1, rootMargin: '0px 0px -30px 0px' },
  )
  els.forEach((el) => revealObserver.observe(el))
}

// --- Мобильная панель покупки: появляется, когда шапка ушла вверх ---
const showBuyBar = ref(false)
let barObserver = null
function setupBuyBar() {
  barObserver?.disconnect()
  const el = heroRef.value
  if (!el || !('IntersectionObserver' in window)) return
  barObserver = new IntersectionObserver(
    ([en]) => {
      showBuyBar.value = !en.isIntersecting && en.boundingClientRect.top < 0
    },
    { threshold: 0 },
  )
  barObserver.observe(el)
}

function resetPlayer() {
  videoRef.value?.pause()
  clearTimeout(uiTimer)
  playing.value = false
  started.value = false
  currentTime.value = 0
  duration.value = 0
  videoFailed.value = false
  buffering.value = false
  muted.value = true
  volume.value = 0.8
  speedIndex.value = 0
  uiActive.value = true
}

watch(product, async (val) => {
  resetPlayer()
  if (!val) {
    showBuyBar.value = false
    barObserver?.disconnect()
    revealObserver?.disconnect()
    return
  }
  await nextTick()
  setupReveal()
  setupBuyBar()
})

watch(
  () => route.params.id,
  (id, old) => {
    if (!id || id === old) return
    window.scrollTo(0, 0)
    faqOpen.value = 0
    fetchProduct()
    fetchRelated()
  },
)

let prevTitle = ''
onMounted(() => {
  prevTitle = document.title
  fetchProduct()
  fetchRelated()
  fetchCart()
  document.addEventListener('fullscreenchange', onFullscreenChange)
})
onUnmounted(() => {
  videoRef.value?.pause()
  revealObserver?.disconnect()
  barObserver?.disconnect()
  clearTimeout(uiTimer)
  clearTimeout(toastTimer)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  if (prevTitle) document.title = prevTitle
})
</script>

<template>
  <div ref="pageRef" class="min-h-screen bg-slate-50 font-sans text-slate-900 pb-20 lg:pb-0">
    <!-- ===== СОСТОЯНИЕ: ЗАГРУЗКА ===== -->
    <div v-if="loading">
      <section class="bg-white">
        <div class="max-w-[1600px] mx-auto px-3 md:px-6 py-6 md:py-10">
          <div class="h-4 w-64 max-w-full bg-slate-200 rounded animate-pulse mb-6"></div>
          <div
            class="mx-auto w-full max-w-[106.668vh] aspect-video rounded-2xl bg-slate-200 animate-pulse flex items-center justify-center"
          >
            <div class="w-20 h-20 rounded-full bg-slate-300"></div>
          </div>
          <div class="mt-8 space-y-3 max-w-2xl">
            <div class="h-8 md:h-12 bg-slate-200 rounded animate-pulse w-3/4"></div>
            <div class="h-4 bg-slate-200 rounded animate-pulse w-1/2"></div>
          </div>
        </div>
      </section>
      <section class="max-w-[1600px] mx-auto px-3 md:px-6 py-8 grid lg:grid-cols-3 gap-6 md:gap-8">
        <div class="lg:col-span-2 space-y-6">
          <div
            v-for="i in 3"
            :key="i"
            class="bg-white rounded-2xl border border-indigo-100 p-6 md:p-8 animate-pulse"
          >
            <div class="h-6 bg-slate-200 rounded w-1/3 mb-5"></div>
            <div class="h-4 bg-slate-200 rounded w-full mb-2"></div>
            <div class="h-4 bg-slate-200 rounded w-5/6 mb-2"></div>
            <div class="h-4 bg-slate-200 rounded w-2/3"></div>
          </div>
        </div>
        <div class="bg-white rounded-2xl border border-indigo-100 p-8 animate-pulse h-96"></div>
      </section>
    </div>

    <!-- ===== СОСТОЯНИЕ: ОШИБКА ===== -->
    <div v-else-if="error" class="min-h-[80vh] flex items-center justify-center px-6">
      <div class="text-center max-w-md">
        <div
          class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-100 text-red-600 mb-4"
        >
          <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            ></path>
          </svg>
        </div>
        <h2 class="text-xl md:text-2xl font-black text-slate-600 mb-2 uppercase tracking-tight">
          {{ errorTitle }}
        </h2>
        <p class="text-sm md:text-base text-slate-500 mb-6">{{ error }}</p>
        <div class="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            @click="fetchProduct"
            class="px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300 text-sm uppercase tracking-wide"
          >
            Попробовать снова
          </button>
          <RouterLink
            to="/products"
            class="px-6 py-3 border-2 border-slate-300 text-slate-600 font-bold rounded-lg hover:border-slate-600 transition-all duration-300 text-sm uppercase tracking-wide"
          >
            Ко всем товарам
          </RouterLink>
        </div>
      </div>
    </div>
    <!-- ===== КОНТЕНТ ===== -->
    <template v-else-if="product">
      <!-- ШАПКА: ВИДЕО / ОБЛОЖКА КУРСА -->
      <section ref="heroRef" class="relative bg-white overflow-hidden">
        <div class="relative max-w-[1600px] mx-auto px-3 md:px-6 pt-4 md:pt-6 pb-12 md:pb-16">
          <!-- Хлебные крошки + поделиться -->
          <nav class="flex items-center justify-between gap-3" aria-label="Хлебные крошки">
            <div
              class="flex items-center gap-2 min-w-0 text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-500"
            >
              <RouterLink to="/" class="hover:text-amber-600 transition-colors shrink-0"
                >Главная</RouterLink
              >
              <span class="shrink-0 text-slate-300">/</span>
              <RouterLink to="/products" class="hover:text-amber-600 transition-colors shrink-0"
                >Каталог</RouterLink
              >
              <span class="shrink-0 text-slate-300">/</span>
              <span class="truncate text-slate-700">{{ product.title }}</span>
            </div>
            <button
              @click="shareProduct"
              class="hidden sm:flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:border-amber-500 hover:text-amber-600 transition-colors shrink-0"
            >
              <svg
                class="w-4 h-4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
                ></path>
              </svg>
              Поделиться
            </button>
          </nav>

          <!-- Плеер (урок) -->
          <div
            v-if="isLesson"
            ref="playerRef"
            tabindex="0"
            role="region"
            aria-label="Видеоплеер"
            @click="togglePlay"
            @keydown="onPlayerKey"
            class="relative group/player mx-auto w-full max-w-[106.668vh] mt-5 md:mt-6 aspect-video rounded-2xl overflow-hidden bg-slate-900 select-none"
          >
            <video
              ref="videoRef"
              :src="videoUrl"
              :poster="posterUrl || undefined"
              preload="metadata"
              playsinline
              class="w-full h-full object-contain"
              @play="onPlay"
              @pause="onPause"
              @timeupdate="onTime"
              @loadedmetadata="onMeta"
              @ended="onEnded"
              @waiting="onWaiting"
              @playing="onPlaying"
              @error="onVideoError"
            ></video>
            <!-- Ошибка видео -->
            <div
              v-if="videoFailed"
              class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-400"
            >
              <svg class="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                  d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
              <p class="text-sm">Видео временно недоступно</p>
            </div>

            <!-- Спиннер буферизации -->
            <div
              v-else-if="buffering && playing"
              class="absolute inset-0 flex items-center justify-center bg-slate-900/30"
            >
              <svg class="animate-spin w-12 h-12 text-white" fill="none" viewBox="0 0 24 24">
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
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                ></path>
              </svg>
            </div>

            <!-- Большая кнопка Play (до первого запуска) -->
            <button
              v-else-if="!started && !playing"
              @click.stop="playVideo"
              class="absolute inset-0 flex items-center justify-center"
              aria-label="Смотреть видео"
            >
              <span
                class="w-16 h-16 md:w-20 md:h-20 rounded-full bg-amber-500/90 backdrop-blur flex items-center justify-center shadow-2xl group-hover/player:scale-105 transition-transform duration-300"
              >
                <svg
                  class="w-7 h-7 md:w-8 md:h-8 text-white ml-1"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </button>

            <!-- Полупрозрачный Play по центру во время паузы -->
            <button
              v-else-if="!playing && !isEnded"
              @click.stop="playVideo"
              class="absolute inset-0 flex items-center justify-center bg-slate-900/20"
              aria-label="Продолжить"
            >
              <span
                class="w-14 h-14 rounded-full bg-white/90 flex items-center justify-center shadow-xl"
              >
                <svg class="w-6 h-6 text-slate-800 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </button>

            <!-- Реплей после завершения -->
            <button
              v-else-if="isEnded"
              @click.stop="onSeekInput({ target: { value: 0 } })"
              class="absolute inset-0 flex items-center justify-center bg-slate-900/40"
              aria-label="Смотреть заново"
            >
              <span
                class="w-14 h-14 rounded-full bg-white/90 flex items-center justify-center shadow-xl"
              >
                <svg
                  class="w-6 h-6 text-slate-800"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
              </span>
            </button>

            <!-- Нижняя панель управления -->
            <div
              :class="[
                'absolute inset-x-0 bottom-0 px-3 md:px-4 pb-2.5 md:pb-3 pt-10 bg-linear-to-t from-slate-950/85 to-transparent transition-opacity duration-300 z-10',
                uiActive || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none',
              ]"
              @click.stop
            >
              <!-- Скримббар -->
              <input
                type="range"
                min="0"
                max="100"
                step="0.1"
                class="pg-range w-full h-1"
                :style="seekStyle"
                :value="currentTime"
                :disabled="!duration || videoFailed"
                @input="onSeekInput"
                aria-label="Перемотка"
              />
              <div class="flex items-center gap-2 md:gap-4 mt-2">
                <button
                  @click="togglePlay"
                  class="text-white hover:text-amber-400 transition-colors"
                  :aria-label="playing ? 'Пауза' : 'Смотреть'"
                >
                  <svg
                    v-if="playing"
                    class="w-5 h-5 md:w-6 md:h-6"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
                  </svg>
                  <svg v-else class="w-5 h-5 md:w-6 md:h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </button>

                <span class="text-white/80 text-xs tabular-nums min-w-19">
                  {{ formatTime(currentTime) }} / {{ formatTime(duration) }}
                </span>

                <div class="flex-1"></div>

                <!-- Громкость -->
                <div class="hidden sm:flex items-center gap-2">
                  <button
                    @click="toggleMute"
                    class="text-white/80 hover:text-white transition-colors"
                    :aria-label="muted ? 'Включить звук' : 'Выключить звук'"
                  >
                    <svg
                      v-if="muted"
                      class="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.922 3.663 12 4.109 12 5.232V18.767c0 1.123-1.078 1.569-1.907.853L5.586 15z"
                      />
                      <path stroke-linecap="round" d="M16 9l5 6m0-6l-5 6" />
                    </svg>
                    <svg
                      v-else
                      class="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.922 3.663 12 4.109 12 5.232v13.536c0 1.123-1.078 1.569-1.907.853L5.586 15z"
                      />
                    </svg>
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    :value="muted ? 0 : volume"
                    class="pg-range pg-range--thin w-16"
                    :style="volumeStyle"
                    @input="setVolume"
                    aria-label="Громкость"
                  />
                </div>

                <!-- Скорость -->
                <button
                  @click="cycleSpeed"
                  class="text-white/80 hover:text-white text-xs font-bold tabular-nums transition-colors"
                  aria-label="Скорость воспроизведения"
                >
                  {{ speedLabel }}
                </button>

                <!-- Полноэкранный режим -->
                <button
                  @click="toggleFullscreen"
                  class="text-white/80 hover:text-white transition-colors"
                  :aria-label="isFullscreen ? 'Свернуть' : 'На весь экран'"
                >
                  <svg
                    v-if="isFullscreen"
                    class="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M9 9L4 4m0 0v5m0-5h5m7 11l5 5m0 0v-5m0 5h-5"
                    />
                  </svg>
                  <svg
                    v-else
                    class="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <!-- Обложка (курс) -->
          <div
            v-else
            class="relative mx-auto mt-5 md:mt-6 w-full max-w-[106.668vh] aspect-video rounded-2xl overflow-hidden bg-slate-900"
          >
            <img
              :src="product.cover_image_url || posterUrl"
              :alt="product.title"
              class="w-full h-full object-cover"
            />
            <div
              class="absolute top-0 inset-x-0 p-3 md:p-5 flex items-start justify-between gap-2 bg-linear-to-b from-black/70 to-transparent pointer-events-none"
            >
              <span
                class="px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-[9px] md:text-[10px] font-black uppercase tracking-widest shadow-md"
                >Курс</span
              >
              <span
                v-if="courseStartsAtLabel"
                class="px-2.5 py-1 rounded bg-white/10 backdrop-blur border border-white/15 text-white text-[9px] md:text-[10px] font-bold uppercase tracking-widest"
              >
                Старт: {{ courseStartsAtLabel }}
              </span>
            </div>
          </div>

          <!-- Заголовок и мета -->
          <div class="mt-6 md:mt-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div class="min-w-0 max-w-3xl">
              <p
                class="text-amber-600 text-[10px] md:text-xs font-black uppercase tracking-[0.3em] mb-2"
              >
                {{ isCourse ? 'Каталог • Курс' : 'Каталог • Видеоурок' }}
              </p>
              <h1
                class="text-3xl md:text-5xl text-slate-600 uppercase tracking-tight leading-[1.05] wrap-break-words"
              >
                {{ product.title }}
              </h1>
              <div class="flex flex-wrap gap-2 mt-4 md:mt-5">
                <span
                  v-if="isLesson"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600"
                >
                  <svg
                    class="w-3.5 h-3.5 text-amber-600"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="12" cy="12" r="9"></circle>
                    <path stroke-linecap="round" d="M12 7v5l3 2"></path>
                  </svg>
                  {{ durationLabel }}
                </span>
                <span
                  v-if="isCourse && courseStartsAtLabel"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600"
                >
                  <svg
                    class="w-3.5 h-3.5 text-amber-600"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <rect x="3" y="4" width="18" height="17" rx="2"></rect>
                    <path stroke-linecap="round" d="M3 9h18M8 2v4M16 2v4"></path>
                  </svg>
                  Старт: {{ courseStartsAtLabel }}
                </span>
                <span
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600"
                >
                  <span class="text-amber-600 font-black text-sm leading-none">∞</span>
                  {{ isCourse ? 'Доступ на весь поток' : 'Доступ навсегда' }}
                </span>
              </div>
            </div>
            <div class="shrink-0 flex flex-col items-start lg:items-end gap-4">
              <div class="flex items-center gap-3">
                <div class="flex -space-x-3">
                  <img
                    v-for="(a, i) in STUDENT_AVATARS"
                    :key="i"
                    :src="a"
                    alt=""
                    class="w-9 h-9 rounded-full object-cover ring-2 ring-white"
                  />
                </div>
                <div>
                  <div class="flex items-center gap-0.5">
                    <svg
                      v-for="i in 5"
                      :key="i"
                      class="w-3.5 h-3.5 text-amber-400"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
                      ></path>
                    </svg>
                  </div>
                  <p class="text-[11px] text-slate-500 font-medium mt-0.5">
                    500+ выпускников • 98% довольных
                  </p>
                </div>
              </div>
              <button
                @click="scrollToDetails"
                class="flex items-center gap-2 px-5 py-3 rounded-lg border-2 border-slate-300 text-sm font-bold uppercase tracking-wide text-slate-600 hover:border-slate-600 hover:text-white transition-colors"
              >
                Подробности и покупка
                <svg
                  class="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M19 14l-7 7m0 0l-7-7m7 7V3"
                  ></path>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>
      <!-- ===== ПОДРОБНОСТИ + ПОКУПКА ===== -->
      <section
        ref="detailsRef"
        class="relative py-8 md:py-12 bg-slate-50 overflow-hidden scroll-mt-24"
      >
        <div
          class="relative max-w-[1600px] mx-auto px-3 md:px-6 grid lg:grid-cols-3 gap-6 md:gap-8 items-start"
        >
          <!-- Левая колонка: текст с подробностями -->
          <div class="lg:col-span-2 space-y-6 md:space-y-8 order-2 lg:order-1">
            <!-- Об уроке -->
            <article
              data-reveal
              class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-8"
            >
              <p class="text-xs font-black text-amber-600 uppercase tracking-widest mb-1">
                О товаре
              </p>
              <h2 class="text-2xl md:text-3xl text-slate-600 mb-4 uppercase tracking-tight">
                {{ isCourse ? 'Об курсе' : 'Об уроке' }}
              </h2>
              <template v-if="paragraphs.length">
                <p
                  v-for="(p, i) in paragraphs"
                  :key="i"
                  class="text-[15px] md:text-base text-slate-600 leading-relaxed mb-4 last:mb-0"
                >
                  {{ p }}
                </p>
              </template>
              <p v-else class="text-[15px] md:text-base text-slate-600 leading-relaxed">
                Подробное описание скоро появится. А пока посмотрите превью — оно показывает уровень
                съёмки и подачи материала.
              </p>

              <div class="border-t-2 border-dashed border-indigo-100 my-6"></div>

              <h3 class="text-sm font-black text-slate-600 uppercase tracking-widest mb-4">
                Как проходит обучение
              </h3>
              <div class="grid sm:grid-cols-3 gap-3">
                <div
                  v-for="s in STEPS"
                  :key="s.n"
                  class="bg-slate-50 border border-slate-200 rounded-lg p-4 hover:border-amber-400 hover:bg-amber-50/50 transition-colors duration-300"
                >
                  <div class="text-3xl font-black text-amber-500/50 mb-1">{{ s.n }}</div>
                  <div class="text-sm font-bold text-slate-700 mb-1">{{ s.title }}</div>
                  <p class="text-xs text-slate-500 leading-relaxed">{{ s.text }}</p>
                </div>
              </div>
            </article>

            <!-- Программа курса: модули и уроки по drip-расписанию -->
            <article
              v-if="isCourse && courseModules.length"
              data-reveal
              class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-8"
            >
              <h2 class="text-2xl md:text-3xl text-slate-600 mb-2 uppercase tracking-tight">
                Программа курса
              </h2>
              <p
                v-if="course?.curriculum?.description"
                class="text-[15px] md:text-base text-slate-600 leading-relaxed mb-5"
              >
                {{ course.curriculum.description }}
              </p>
              <ol class="space-y-4">
                <li
                  v-for="m in courseModules"
                  :key="m.module_id"
                  class="border border-indigo-100 rounded-xl p-4 md:p-5"
                >
                  <div class="flex flex-wrap items-baseline gap-2 mb-3">
                    <span class="text-amber-600 text-xs font-black uppercase tracking-widest">
                      Модуль {{ m.sort_order }}
                    </span>
                    <h3 class="text-base md:text-lg font-black text-slate-700">{{ m.title }}</h3>
                  </div>
                  <ul class="space-y-2">
                    <li
                      v-for="l in m.lessons"
                      :key="l.lesson_id"
                      class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3 text-sm"
                    >
                      <span class="font-medium text-slate-700">
                        {{ l.sort_order }}. {{ l.title }}
                      </span>
                      <span
                        class="shrink-0 text-[11px] font-bold uppercase tracking-wide text-slate-400"
                      >
                        {{ unlockDaysLabel(l.unlock_days) }}
                      </span>
                    </li>
                  </ul>
                </li>
              </ol>
            </article>
            <!-- Автор -->
            <article
              data-reveal
              class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-8"
            >
              <div class="flex flex-col sm:flex-row gap-5">
                <img
                  :src="AUTHOR.photo"
                  :alt="AUTHOR.name"
                  class="w-20 h-20 md:w-28 md:h-28 rounded-xl object-cover border-2 border-slate-200 shrink-0"
                />
                <div class="min-w-0">
                  <p class="text-[10px] font-black text-amber-600 uppercase tracking-[0.3em] mb-1">
                    Автор
                  </p>
                  <h3 class="text-xl md:text-2xl font-black text-slate-600 mb-2">
                    {{ AUTHOR.name }}
                  </h3>
                  <p class="text-sm text-slate-600 leading-relaxed mb-3">{{ AUTHOR.bio }}</p>
                  <RouterLink
                    to="/products"
                    class="inline-flex items-center gap-2 text-sm font-bold text-amber-600 hover:text-amber-700 transition-colors"
                  >
                    Ко всем товарам
                    <svg
                      class="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M17 8l4 4m0 0l-4 4m4-4H3"
                      ></path>
                    </svg>
                  </RouterLink>
                </div>
              </div>
            </article>

            <!-- FAQ -->
            <article
              data-reveal
              class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-8"
            >
              <h2 class="text-2xl md:text-3xl text-slate-600 mb-2 uppercase tracking-tight">
                Вопросы и ответы
              </h2>
              <div v-for="(f, i) in FAQ" :key="i" class="border-b border-indigo-100 last:border-0">
                <button
                  @click="toggleFaq(i)"
                  class="w-full flex items-center justify-between gap-4 py-4 text-left"
                  :aria-expanded="faqOpen === i"
                >
                  <span class="text-sm md:text-base font-bold text-slate-700">{{ f.q }}</span>
                  <svg
                    class="w-5 h-5 text-amber-600 shrink-0 transition-transform duration-300"
                    :class="faqOpen === i && 'rotate-180'"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"></path>
                  </svg>
                </button>
                <div
                  class="grid transition-all duration-300 ease-out"
                  :class="
                    faqOpen === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  "
                >
                  <div class="overflow-hidden">
                    <p class="pb-4 text-sm text-slate-500 leading-relaxed">{{ f.a }}</p>
                  </div>
                </div>
              </div>
            </article>
          </div>
          <!-- Правая колонка: покупка (на мобильных — сразу под шапкой) -->
          <aside class="lg:sticky lg:top-24 space-y-4 order-1 lg:order-2" data-reveal>
            <div
              class="bg-white rounded-2xl border-2 border-slate-200 shadow-xl shadow-slate-200/60"
            >
              <div class="p-5 md:p-7">
                <p class="text-xs font-black text-amber-600 uppercase tracking-widest mb-2">
                  Разовая покупка
                </p>
                <div class="flex flex-wrap items-end gap-x-3 gap-y-1">
                  <span class="text-4xl font-black text-slate-600">{{ priceLabel }}</span>
                </div>
                <p class="text-xs text-slate-500 mt-1">
                  {{
                    isCourse
                      ? 'Один платёж — доступ на весь поток'
                      : 'Один платёж — доступ к уроку'
                  }}
                </p>
                <!-- Срок доступа: навсегда или на N дней (Product.access_type) -->
                <span
                  v-if="accessPeriod"
                  class="inline-flex items-center gap-1.5 mt-3 px-2.5 py-1.5 rounded-md bg-amber-50 text-amber-700 text-xs font-bold"
                >
                  <svg
                    class="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    ></path>
                  </svg>
                  {{ accessPeriod }}
                </span>

                <div class="border-t-2 border-dashed border-indigo-100 my-5"></div>

                <ul class="space-y-2.5 mb-6">
                  <li
                    v-for="(item, i) in purchaseIncludes"
                    :key="i"
                    class="flex items-start gap-2.5 text-sm text-slate-700 font-medium"
                  >
                    <svg
                      class="w-5 h-5 text-amber-500 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2.5"
                        d="M5 13l4 4L19 7"
                      ></path>
                    </svg>
                    {{ item }}
                  </li>
                </ul>

                <!-- КНОПКА «В КОРЗИНУ» / ПЛАШКА «УЖЕ В КОРЗИНЕ» -->
                <button
                  v-if="!inCart"
                  type="button"
                  @click="addToCart"
                  :disabled="adding"
                  class="w-full py-4 px-6 rounded-lg font-bold uppercase tracking-wide text-sm flex items-center justify-center gap-2.5 transition-all duration-300 bg-slate-600 text-white hover:bg-amber-600 shadow-lg hover:-translate-y-0.5"
                >
                  <svg
                    class="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6"
                    ></path>
                  </svg>
                  В корзину
                </button>
                <!-- Ненажимаемая плашка: товар уже в корзине -->
                <div
                  v-else
                  class="w-full py-4 px-6 rounded-lg font-bold uppercase tracking-wide text-sm flex items-center justify-center gap-2.5 bg-green-600 text-white select-none"
                >
                  <svg
                    class="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path>
                  </svg>
                  Уже в корзине
                </div>

                <button
                  v-if="inCart"
                  @click="goToCart"
                  class="w-full mt-3 py-3.5 rounded-lg border-2 border-slate-600 text-slate-600 font-bold uppercase tracking-wide text-sm hover:bg-slate-600 hover:text-white transition-all duration-300"
                >
                  Перейти в корзину →
                </button>

                <div class="grid grid-cols-3 gap-2 mt-6 text-center">
                  <div class="flex flex-col items-center gap-1.5">
                    <svg
                      class="w-5 h-5 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                      ></path>
                    </svg>
                    <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400"
                      >Безопасная оплата</span
                    >
                  </div>
                  <div class="flex flex-col items-center gap-1.5">
                    <svg
                      class="w-5 h-5 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M13 10V3L4 14h7v7l9-11h-7z"
                      ></path>
                    </svg>
                    <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400"
                      >Доступ сразу</span
                    >
                  </div>
                  <div class="flex flex-col items-center gap-1.5">
                    <svg
                      class="w-5 h-5 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
                      ></path>
                    </svg>
                    <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400"
                      >Любые устройства</span
                    >
                  </div>
                </div>
              </div>
            </div>

            <button
              @click="shareProduct"
              class="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 hover:border-amber-500 hover:text-amber-600 text-xs font-bold uppercase tracking-widest transition-colors"
            >
              <svg
                class="w-4 h-4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
                ></path>
              </svg>
              Поделиться
            </button>
          </aside>
        </div>
      </section>
      <!-- ===== ПОХОЖИЕ УРОКИ ===== -->
      <section v-if="related.length" class="py-8 md:py-12 bg-slate-100 border-t border-indigo-100">
        <div class="max-w-[1600px] mx-auto px-3 md:px-6">
          <div class="flex flex-wrap items-end justify-between gap-3 mb-6" data-reveal>
            <div>
              <p class="text-xs font-black text-amber-600 uppercase tracking-widest mb-1">
                Продолжите обучение
              </p>
              <h2 class="text-2xl md:text-4xl text-slate-600 uppercase tracking-tight">
                Похожие уроки
              </h2>
            </div>
            <RouterLink
              to="/products"
              class="inline-flex items-center gap-2 text-sm font-bold text-amber-600 hover:text-amber-700 uppercase tracking-wide transition-colors"
            >
              Все товары
              <svg
                class="w-4 h-4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M17 8l4 4m0 0l-4 4m4-4H3"
                ></path>
              </svg>
            </RouterLink>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-6">
            <article
              v-for="r in related"
              :key="r.product_id"
              data-reveal
              tabindex="0"
              class="group cursor-pointer bg-white rounded-lg md:rounded-xl border border-indigo-100 overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              @click="router.push(`/products/${r.product_id}`)"
              @keydown.enter="router.push(`/products/${r.product_id}`)"
              @mouseenter="relatedHover($event, true)"
              @mouseleave="relatedHover($event, false)"
            >
              <div class="relative aspect-video bg-slate-900 overflow-hidden">
                <video
                  v-if="r.title_video_url"
                  :src="r.title_video_url"
                  muted
                  loop
                  playsinline
                  preload="metadata"
                  class="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity duration-500"
                ></video>
                <div v-else-if="r.cover_image_url" class="absolute inset-0">
                  <img
                    :src="r.cover_image_url"
                    alt=""
                    class="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity duration-500"
                  />
                </div>
                <div
                  v-else
                  class="absolute inset-0 flex items-center justify-center text-slate-600"
                >
                  <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.5"
                      d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                    ></path>
                  </svg>
                </div>
                <span
                  class="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-900/80 backdrop-blur text-white text-[8px] font-black uppercase tracking-widest pointer-events-none"
                  >Видео</span
                >
              </div>
              <div class="p-3 md:p-5">
                <h3
                  class="text-sm md:text-base font-black text-slate-600 group-hover:text-amber-600 transition-colors leading-tight line-clamp-2"
                >
                  {{ r.title }}
                </h3>
                <div
                  class="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-dashed border-indigo-100"
                >
                  <span class="text-sm md:text-lg font-black text-slate-600">{{
                    formatPrice(r.price)
                  }}</span>
                  <button
                    type="button"
                    @click.stop="relatedCard(r)"
                    :disabled="has(r.product_id) || adding"
                    class="px-2.5 py-2 text-[9px] md:text-[10px] font-bold uppercase tracking-widest rounded-lg transition-all duration-300 disabled:cursor-default"
                    :class="
                      has(r.product_id)
                        ? 'bg-slate-200 text-slate-500'
                        : 'bg-slate-600 text-white hover:bg-amber-600'
                    "
                  >
                    {{ has(r.product_id) ? '✓ В корзине' : 'В корзину' }}
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>
    </template>
    <!-- ===== МОБИЛЬНАЯ ПАНЕЛЬ ПОКУПКИ ===== -->
    <div
      v-if="product"
      class="lg:hidden fixed bottom-0 inset-x-0 z-40 transition-transform duration-300"
      :class="showBuyBar ? 'translate-y-0' : 'translate-y-full'"
      :aria-hidden="!showBuyBar"
    >
      <div
        class="bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-3 flex items-center gap-3"
        style="padding-bottom: calc(0.75rem + env(safe-area-inset-bottom))"
      >
        <div class="shrink-0">
          <div class="text-lg font-black text-slate-600 leading-none">{{ priceLabel }}</div>
          <span class="text-[9px] text-slate-400 uppercase tracking-widest font-bold">{{
            isCourse ? 'доступ на весь поток' : 'доступ навсегда'
          }}</span>
        </div>
        <button
          v-if="!inCart"
          type="button"
          @click="addToCart"
          :disabled="adding"
          class="grow py-3 rounded-lg font-bold uppercase text-xs tracking-widest transition-all duration-300 bg-slate-600 text-white hover:bg-amber-600 shadow-lg"
        >
          В корзину
        </button>
        <!-- Ненажимаемая плашка: товар уже в корзине -->
        <div
          v-else
          class="grow py-3 rounded-lg font-bold uppercase text-xs tracking-widest text-center bg-green-600 text-white select-none"
        >
          Уже в корзине
        </div>
        <button
          v-if="inCart"
          @click="goToCart"
          class="shrink-0 w-11 h-11 rounded-lg border border-slate-300 text-slate-600 flex items-center justify-center hover:border-amber-500 hover:text-amber-600 transition-colors"
          aria-label="Перейти в корзину"
        >
          <svg
            class="w-5 h-5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
          >
            <circle cx="9" cy="21" r="1"></circle>
            <circle cx="20" cy="21" r="1"></circle>
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6"
            ></path>
          </svg>
        </button>
      </div>
    </div>

    <!-- ===== ТОСТ ===== -->
    <div class="fixed bottom-24 lg:bottom-6 right-4 md:right-6 z-50 pointer-events-none">
      <transition name="pg-toast">
        <div
          v-if="toast"
          role="status"
          aria-live="polite"
          class="pointer-events-auto flex items-center gap-3 max-w-xs md:max-w-sm px-4 py-3 rounded-xl shadow-xl border text-sm font-bold"
          :class="
            toast.tone === 'success'
              ? 'bg-white text-slate-700 border-amber-300'
              : 'bg-white text-slate-700 border-indigo-100'
          "
        >
          <span
            class="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
            :class="
              toast.tone === 'success'
                ? 'bg-amber-100 text-amber-600'
                : 'bg-slate-100 text-slate-500'
            "
          >
            <svg
              v-if="toast.tone === 'success'"
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2.5"
                d="M5 13l4 4L19 7"
              ></path>
            </svg>
            <svg
              v-else
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              ></path>
            </svg>
          </span>
          <span>{{ toast.message }}</span>
        </div>
      </transition>
    </div>
  </div>
</template>

<style scoped>
/* Ползунки плеера: перемотка и громкость */
.pg-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  border: none;
  padding: 0;
  outline: none;
  cursor: pointer;
}
.pg-range--thin {
  height: 4px;
}
.pg-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  border: 3px solid #f59e0b;
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.5);
  transition: transform 0.15s ease;
}
.pg-range:hover::-webkit-slider-thumb {
  transform: scale(1.25);
}
.pg-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  border: 3px solid #f59e0b;
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.5);
}
.pg-range::-moz-range-track {
  background: transparent;
}
.pg-range:focus-visible {
  box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.6);
}

/* Reveal-анимации при скролле */
.reveal {
  opacity: 0;
  transform: translateY(24px);
  transition:
    opacity 0.6s ease,
    transform 0.6s ease;
}
.reveal.revealed {
  opacity: 1;
  transform: none;
}

/* Тост */
.pg-toast-enter-active,
.pg-toast-leave-active {
  transition: all 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}
.pg-toast-enter-from,
.pg-toast-leave-to {
  opacity: 0;
  transform: translateY(14px) scale(0.96);
}
</style>
