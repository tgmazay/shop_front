<script setup>
// ============================================================
//  LessonDetailPage.vue — «Подробнее о товаре» (видеоуроке)
//  ЧАСТЬ 1/4: данные, загрузка, корзина, тост, контент
//
//  Роут (router/index.js):
//  { path: '/lessons/:id', name: 'lesson-detail',
//    component: () => import('@/pages/LessonDetailPage.vue') }
//
//  Переход с карточки в LessonsPage.vue:
//  router.push(`/lessons/${lesson.lesson_id}`)
// ============================================================
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCart } from '@/stores/cart'
import { API } from '@/constants/api'

const route = useRoute()
const router = useRouter()
const { add, has } = useCart()

const pageRef = ref(null)
const detailsRef = ref(null)

const lesson = ref(null)
const related = ref([])
const loading = ref(true)
const error = ref(null)

// --- Контент платформы (fallback, если API не прислал свои поля) ---
const DEFAULT_INCLUDES = [
  'Видеоурок в высоком качестве',
  'Доступ к уроку навсегда',
  'Список продуктов и реквизита',
  'Схема композиции к уроку',
  'Просмотр на любом устройстве',
]
const DEFAULT_REQUIREMENTS = [
  'Камера или смартфон',
  'Базовый набор посуды и фонов',
  'Продукты по списку из урока',
  '1–2 часа на практику',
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
    a: 'Сразу после оплаты урок появится в вашем личном кабинете — ссылку продублируем на почту. Доступ активируется автоматически, ждать подтверждения не нужно.',
  },
  {
    q: 'Доступ к уроку ограничен по времени?',
    a: 'Нет. Это разовая покупка: урок остаётся в вашем кабинете навсегда. Возвращайтесь к нему перед любой съёмкой — без подписок и продлений.',
  },
  {
    q: 'Подойдёт ли урок новичку?',
    a: 'Да. Материал построен по методике «Геометрия тарелки»: интуитивные приёмы разложены на понятные правила композиции, света и работы с реквизитом. Опыт съёмки не требуется.',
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

// --- Нормализация ответа API (бэкенд может присылать только базовые поля) ---
function toList(v) {
  if (Array.isArray(v)) return v.filter(Boolean)
  if (typeof v === 'string')
    return v
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
  return []
}
function normalizeLesson(raw) {
  const l = raw?.lesson ?? raw?.item ?? raw ?? {}
  const price = Number(l.price) || 0
  const oldPrice = Number(l.old_price) || 0
  const chapters = (Array.isArray(l.chapters) ? l.chapters : [])
    .map((c, i) => ({
      time: Number(c?.time ?? c?.start) || 0,
      title: c?.title ?? `Часть ${i + 1}`,
    }))
    .sort((a, b) => a.time - b.time)
  return {
    lesson_id: l.lesson_id ?? l.id ?? String(route.params.id),
    title: l.title ?? 'Видеоурок по фудстайлингу',
    description: l.description ?? '',
    price,
    old_price: oldPrice > price ? oldPrice : null,
    video_url: l.video_url ?? l.title_video_url ?? '',
    poster_url: l.poster_url ?? l.preview_image_url ?? '',
    category: l.category ?? 'Фудстайлинг',
    level: l.level ?? 'Любой уровень',
    duration_label: l.duration ?? '',
    what_you_learn: toList(l.what_you_learn ?? l.features),
    includes: toList(l.includes).length ? toList(l.includes) : DEFAULT_INCLUDES,
    requirements: toList(l.requirements).length ? toList(l.requirements) : DEFAULT_REQUIREMENTS,
    details: toList(l.details ?? l.long_description),
    chapters,
  }
}

const paragraphs = computed(() => {
  if (!lesson.value) return []
  return lesson.value.details.length ? lesson.value.details : toList(lesson.value.description)
})
const priceLabel = computed(() =>
  lesson.value && lesson.value.price > 0 ? formatPrice(lesson.value.price) : 'Бесплатно',
)
const discount = computed(() =>
  lesson.value?.old_price ? Math.round((1 - lesson.value.price / lesson.value.old_price) * 100) : 0,
)
const errorTitle = computed(() =>
  error.value?.includes('не найден') ? 'Урок не найден' : 'Что-то пошло не так',
)

// --- Загрузка урока (с защитой от гонки при быстрой смене id) ---
let lessonReq = 0
async function fetchLesson() {
  const req = ++lessonReq
  loading.value = true
  error.value = null
  lesson.value = null
  try {
    const res = await fetch(`${API.lessons}/${route.params.id}`)
    if (req !== lessonReq) return
    if (res.status === 404) throw new Error('not-found')
    if (!res.ok) throw new Error('bad-response')
    lesson.value = normalizeLesson(await res.json())
    document.title = `${lesson.value.title} — Геометрия тарелки`
  } catch (e) {
    if (req !== lessonReq) return
    error.value =
      e?.message === 'not-found'
        ? 'Этот урок не найден или снят с публикации.'
        : 'Не удалось загрузить урок. Проверьте соединение и попробуйте ещё раз.'
  } finally {
    if (req === lessonReq) loading.value = false
  }
}

async function fetchRelated() {
  const id = String(route.params.id)
  related.value = []
  try {
    const isMobile = window.innerWidth < 1024
    const pageSize = isMobile ? 4 : 5
    const res = await fetch(`${API.lessons}?page=1&pageSize=${pageSize}`)
    if (!res.ok) return
    const data = await res.json()
    if (id !== String(route.params.id)) return
    related.value = (Array.isArray(data.items) ? data.items : [])
      .filter((x) => String(x.lesson_id ?? x.id) !== id)
      .slice(0, pageSize)
      .map((x) => ({
        lesson_id: x.lesson_id ?? x.id,
        title: x.title ?? 'Видеоурок',
        price: Number(x.price) || 0,
        title_video_url: x.title_video_url ?? '',
      }))
  } catch {
    /* похожие уроки — некритичный блок */
  }
}

// --- Корзина (логика как в LessonsPage) ---
const inCart = computed(() => (lesson.value ? has(lesson.value.lesson_id) : false))

function addToCart(item) {
  if (!item) return
  const result = add(item)
  if (result?.reason === 'unauthorized') {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (result?.ok) showToast(`«${item.title}» добавлен в корзину`)
  else showToast('Этот урок уже в корзине', 'info')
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
async function shareLesson() {
  const url = window.location.href
  const title = lesson.value?.title ?? 'Видеоурок'
  try {
    if (navigator.share) {
      await navigator.share({ title, url })
      return
    }
    await navigator.clipboard.writeText(url)
    showToast('Ссылка на урок скопирована')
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
  router.push('/cart')
} // поправь путь, если корзина живёт по другому адресу

// ============================================================
//  ЧАСТЬ 2/4: видеоплеер, главы, reveal-анимации, lifecycle
// ============================================================

// --- ВИДЕОПЛЕЕР ---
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
const durationLabel = computed(
  () =>
    lesson.value?.duration_label ||
    (duration.value ? `${Math.round(duration.value / 60)} мин` : 'Видеоурок'),
)
const seekStyle = computed(() => ({
  background: `linear-gradient(to right, #fbbf24 0%, #f97316 ${progress.value}%, rgba(255,255,255,0.18) ${progress.value}%, rgba(255,255,255,0.18) 100%)`,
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
  playing.value ? pauseVideo() : playVideo()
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
function seekToSeconds(sec) {
  const v = videoRef.value
  if (!v || videoFailed.value) return
  const d = duration.value || v.duration || 0
  const t = Math.min(Math.max(sec, 0), d ? Math.max(d - 0.25, 0) : sec)
  v.currentTime = t
  currentTime.value = t
  playVideo()
}
function seekBy(delta) {
  const v = videoRef.value
  if (!v || videoFailed.value) return
  seekToSeconds(currentTime.value + delta)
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

// --- Главы урока: клик перематывает превью ---
const activeChapter = computed(() => {
  const ch = lesson.value?.chapters ?? []
  let idx = -1
  for (let i = 0; i < ch.length; i++) if (currentTime.value >= ch[i].time - 0.3) idx = i
  return idx
})
const chapterMarkers = computed(() => {
  const ch = lesson.value?.chapters ?? []
  if (!duration.value) return []
  return ch
    .filter((c) => c.time > 0 && c.time < duration.value)
    .map((c) => ({ ...c, left: (c.time / duration.value) * 100 }))
})
function playChapter(i) {
  const ch = lesson.value?.chapters?.[i]
  if (!ch) return
  seekToSeconds(ch.time)
  playerRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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

watch(lesson, async (val) => {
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
    fetchLesson()
    fetchRelated()
  },
)

let prevTitle = ''
onMounted(() => {
  prevTitle = document.title
  fetchLesson()
  fetchRelated()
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
      <section class="bg-slate-950">
        <div class="max-w-[1600px] mx-auto px-3 md:px-6 py-6 md:py-10">
          <div class="h-4 w-64 max-w-full bg-slate-800 rounded animate-pulse mb-6"></div>
          <div
            class="mx-auto w-full max-w-[calc(60vh*1.7778)] aspect-video rounded-2xl bg-slate-800/80 animate-pulse flex items-center justify-center"
          >
            <div class="w-20 h-20 rounded-full bg-slate-700"></div>
          </div>
          <div class="mt-8 space-y-3 max-w-2xl">
            <div class="h-8 md:h-12 bg-slate-800 rounded animate-pulse w-3/4"></div>
            <div class="h-4 bg-slate-800 rounded animate-pulse w-1/2"></div>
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
            @click="fetchLesson"
            class="px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-amber-600 transition-all duration-300 text-sm uppercase tracking-wide"
          >
            Попробовать снова
          </button>
          <RouterLink
            to="/lessons"
            class="px-6 py-3 border-2 border-slate-300 text-slate-600 font-bold rounded-lg hover:border-slate-600 transition-all duration-300 text-sm uppercase tracking-wide"
          >
            Ко всем урокам
          </RouterLink>
        </div>
      </div>
    </div>

    <!-- ===== КОНТЕНТ ===== -->
    <template v-else-if="lesson">
      <!-- ШАПКА: ВИДЕО -->
      <section ref="heroRef" class="relative bg-slate-950 text-white overflow-hidden">
        <div class="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div
            class="absolute -top-40 -left-40 w-[42rem] h-[42rem] rounded-full bg-amber-500/15 blur-3xl pg-drift"
          ></div>
          <div
            class="absolute -bottom-52 -right-32 w-[38rem] h-[38rem] rounded-full bg-orange-600/15 blur-3xl pg-drift-slow"
          ></div>
          <div class="absolute inset-0 pg-grain opacity-[0.06]"></div>
          <div
            class="absolute bottom-0 inset-x-0 h-20 bg-linear-to-b from-transparent to-slate-50"
          ></div>
        </div>

        <div class="relative z-10 max-w-[1600px] mx-auto px-3 md:px-6 pt-4 md:pt-6 pb-12 md:pb-16">
          <!-- Хлебные крошки + поделиться -->
          <nav class="pg-enter flex items-center justify-between gap-3" aria-label="Хлебные крошки">
            <div
              class="flex items-center gap-2 min-w-0 text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400"
            >
              <RouterLink to="/" class="hover:text-amber-400 transition-colors shrink-0"
                >Главная</RouterLink
              >
              <svg
                class="w-3 h-3 shrink-0 text-slate-600"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"></path>
              </svg>
              <RouterLink to="/lessons" class="hover:text-amber-400 transition-colors shrink-0"
                >Уроки</RouterLink
              >
              <svg
                class="w-3 h-3 shrink-0 text-slate-600"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"></path>
              </svg>
              <span class="truncate text-slate-200">{{ lesson.title }}</span>
            </div>
            <button
              @click="shareLesson"
              class="hidden sm:flex items-center gap-2 px-3 py-2 rounded-lg border border-white/15 text-xs font-bold text-slate-300 hover:border-amber-400 hover:text-amber-300 transition-colors shrink-0"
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

          <!-- Плеер: ширина ограничена так, чтобы высота не превышала ~60vh -->
          <div
            ref="playerRef"
            tabindex="0"
            role="region"
            aria-label="Видео-превью урока"
            class="pg-enter relative mx-auto mt-4 md:mt-6 w-full max-w-[calc(60vh*1.7778)] aspect-video bg-black rounded-xl md:rounded-2xl overflow-hidden border border-white/10 shadow-2xl shadow-black/60 outline-none focus-visible:ring-2 focus-visible:ring-amber-400 select-none"
            :style="{ animationDelay: '120ms' }"
            @keydown="onPlayerKey"
            @mousemove="pokeUi"
            @touchstart.passive="pokeUi"
          >
            <video
              v-if="lesson.video_url && !videoFailed"
              ref="videoRef"
              :src="lesson.video_url"
              :poster="lesson.poster_url || undefined"
              :muted="muted"
              preload="metadata"
              playsinline
              class="w-full h-full cursor-pointer"
              :class="isFullscreen ? 'object-contain' : 'object-cover'"
              @click="togglePlay"
              @play="onPlay"
              @pause="onPause"
              @timeupdate="onTime"
              @loadedmetadata="onMeta"
              @ended="onEnded"
              @waiting="onWaiting"
              @playing="onPlaying"
              @error="onVideoError"
            ></video>

            <!-- Fallback, если видео нет или оно не загрузилось -->
            <div
              v-else
              class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900 text-slate-500"
            >
              <img
                v-if="lesson.poster_url"
                :src="lesson.poster_url"
                alt=""
                class="absolute inset-0 w-full h-full object-cover opacity-40"
              />
              <svg
                class="relative w-14 h-14 md:w-20 md:h-20"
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
              <p class="relative text-xs md:text-sm font-bold uppercase tracking-widest">
                {{ videoFailed ? 'Превью временно недоступно' : 'Видео-превью скоро появится' }}
              </p>
            </div>

            <!-- Верхние бейджи -->
            <div
              class="absolute top-0 inset-x-0 p-3 md:p-5 flex items-start justify-between gap-2 bg-linear-to-b from-black/70 to-transparent pointer-events-none transition-opacity duration-300"
              :class="playing && !uiActive ? 'opacity-0' : 'opacity-100'"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="px-2.5 py-1 rounded bg-linear-to-r from-amber-400 to-orange-500 text-slate-950 text-[9px] md:text-[10px] font-black uppercase tracking-widest shadow-md"
                  >Видеоурок</span
                >
                <span
                  class="px-2.5 py-1 rounded bg-white/10 backdrop-blur border border-white/15 text-white text-[9px] md:text-[10px] font-bold uppercase tracking-widest"
                  >{{ lesson.category }}</span
                >
              </div>
              <span
                class="px-2.5 py-1 rounded bg-white/10 backdrop-blur border border-white/15 text-[9px] md:text-[10px] font-bold uppercase tracking-widest text-slate-200"
                >{{ lesson.level }}</span
              >
            </div>

            <!-- Буферизация -->
            <div
              v-if="buffering"
              class="absolute inset-0 flex items-center justify-center pointer-events-none"
            >
              <svg
                class="animate-spin w-12 h-12 text-amber-400"
                xmlns="http://www.w3.org/2000/svg"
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

            <!-- Большая кнопка Play -->
            <button
              v-if="!playing && !buffering && !videoFailed && lesson.video_url"
              @click="playVideo"
              class="absolute inset-0 flex flex-col items-center justify-center gap-4 group"
              :class="started ? 'bg-black/20' : 'bg-black/35'"
              :aria-label="isEnded ? 'Смотреть ещё раз' : 'Смотреть превью'"
            >
              <span class="relative flex items-center justify-center">
                <span
                  v-if="!started"
                  class="absolute w-20 h-20 md:w-28 md:h-28 rounded-full bg-amber-400/30 animate-ping"
                ></span>
                <span
                  class="relative w-16 h-16 md:w-24 md:h-24 rounded-full bg-linear-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-2xl shadow-amber-500/40 transition-transform duration-300 group-hover:scale-110"
                >
                  <svg
                    v-if="isEnded"
                    class="w-7 h-7 md:w-10 md:h-10"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M1 4v6h6M3.51 15a9 9 0 102.13-9.36L1 10"
                    ></path>
                  </svg>
                  <svg
                    v-else
                    class="w-7 h-7 md:w-10 md:h-10 ml-1"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z"></path>
                  </svg>
                </span>
              </span>
              <span
                class="text-[10px] md:text-xs font-black uppercase tracking-[0.25em] text-white/85 group-hover:text-amber-300 transition-colors"
              >
                {{ isEnded ? 'Смотреть ещё раз' : 'Смотреть превью' }}
              </span>
            </button>

            <!-- Контрол-бар -->
            <div
              v-if="lesson.video_url && !videoFailed"
              class="absolute bottom-0 inset-x-0 px-3 md:px-5 pb-2.5 md:pb-4 pt-12 bg-linear-to-t from-black/85 via-black/40 to-transparent transition-opacity duration-300"
              :class="playing && !uiActive ? 'opacity-0 pointer-events-none' : 'opacity-100'"
            >
              <div class="relative flex items-center h-4">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="0.1"
                  :value="progress"
                  @input="onSeekInput"
                  class="pg-range"
                  :style="seekStyle"
                  aria-label="Перемотка видео"
                />
                <span
                  v-for="m in chapterMarkers"
                  :key="m.time"
                  class="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/90 ring-2 ring-black/40 pointer-events-none"
                  :style="{ left: m.left + '%' }"
                  :title="m.title"
                ></span>
              </div>
              <div class="flex items-center gap-1.5 md:gap-3 mt-1.5">
                <button
                  @click="togglePlay"
                  class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
                  :aria-label="playing ? 'Пауза' : 'Воспроизвести'"
                >
                  <svg
                    v-if="!playing"
                    class="w-5 h-5 ml-0.5"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z"></path>
                  </svg>
                  <svg v-else class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path>
                  </svg>
                </button>
                <span class="text-[10px] md:text-xs font-bold tabular-nums text-white/85">
                  {{ formatTime(currentTime) }} <span class="text-white/40">/</span>
                  {{ formatTime(duration) }}
                </span>
                <div class="grow"></div>
                <button
                  @click="cycleSpeed"
                  class="h-9 px-2.5 rounded-lg hover:bg-white/15 text-xs font-black tracking-wide transition-colors"
                  :title="'Скорость воспроизведения: ' + speedLabel"
                >
                  {{ speedLabel }}
                </button>
                <div class="hidden md:flex items-center gap-2">
                  <button
                    @click="toggleMute"
                    class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
                    :aria-label="muted ? 'Включить звук' : 'Выключить звук'"
                  >
                    <svg
                      v-if="muted || volume === 0"
                      class="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"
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
                        d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14"
                      ></path>
                    </svg>
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    :value="muted ? 0 : volume"
                    @input="setVolume"
                    class="pg-range pg-range--thin w-20"
                    :style="volumeStyle"
                    aria-label="Громкость"
                  />
                </div>
                <button
                  @click="toggleMute"
                  class="md:hidden w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
                  :aria-label="muted ? 'Включить звук' : 'Выключить звук'"
                >
                  <svg
                    v-if="muted || volume === 0"
                    class="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"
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
                      d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07"
                    ></path>
                  </svg>
                </button>
                <button
                  @click="toggleFullscreen"
                  class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
                  :aria-label="isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'"
                >
                  <svg
                    v-if="!isFullscreen"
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
                      d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5"
                    ></path>
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <!-- Заголовок и мета -->
          <div
            class="pg-enter mt-6 md:mt-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6"
            :style="{ animationDelay: '240ms' }"
          >
            <div class="min-w-0 max-w-3xl">
              <p
                class="text-amber-400 text-[10px] md:text-xs font-black uppercase tracking-[0.3em] mb-2"
              >
                Библиотека уроков • {{ lesson.category }}
              </p>
              <h1
                class="text-3xl md:text-5xl uppercase tracking-tight leading-[1.05] wrap-break-words"
              >
                {{ lesson.title }}
              </h1>
              <div class="flex flex-wrap gap-2 mt-4 md:mt-5">
                <span
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-slate-200"
                >
                  <svg
                    class="w-3.5 h-3.5 text-amber-400"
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
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-slate-200"
                >
                  <svg class="w-3.5 h-3.5 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M4 18h4V10H4v8zm6 0h4V6h-4v12zm6 0h4V2h-4v16z"></path>
                  </svg>
                  {{ lesson.level }}
                </span>
                <span
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-slate-200"
                >
                  <span class="text-amber-400 font-black text-sm leading-none">∞</span>
                  Доступ навсегда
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
                    class="w-9 h-9 rounded-full object-cover ring-2 ring-slate-950"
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
                  <p class="text-[11px] text-slate-300 font-medium mt-0.5">
                    500+ выпускников • 98% довольных
                  </p>
                </div>
              </div>
              <button
                @click="scrollToDetails"
                class="flex items-center gap-2 px-5 py-3 rounded-lg border-2 border-white/20 text-sm font-bold uppercase tracking-wide text-slate-200 hover:border-amber-400 hover:text-amber-300 transition-colors"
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
        <div class="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div
            class="absolute -top-24 right-0 w-[30rem] h-[30rem] rounded-full bg-amber-200/40 blur-3xl"
          ></div>
          <div
            class="absolute bottom-0 -left-32 w-[26rem] h-[26rem] rounded-full bg-orange-100/60 blur-3xl"
          ></div>
        </div>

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
                Об уроке
              </h2>
              <template v-if="paragraphs.length">
                <p
                  v-for="(p, i) in paragraphs"
                  :key="i"
                  class="text-[15px] md:text-base text-slate-600 leading-relaxed mb-4 last:mb-0"
                  :class="i === 0 && 'pg-dropcap'"
                >
                  {{ p }}
                </p>
              </template>
              <p v-else class="text-[15px] md:text-base text-slate-600 leading-relaxed">
                Подробное описание урока скоро появится. А пока посмотрите превью — оно показывает
                уровень съёмки и подачи материала.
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

            <!-- Чему вы научитесь -->
            <article
              v-if="lesson.what_you_learn.length"
              data-reveal
              class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-8"
            >
              <h2 class="text-2xl md:text-3xl text-slate-600 mb-5 uppercase tracking-tight">
                Чему вы научитесь
              </h2>
              <ul class="grid sm:grid-cols-2 gap-x-6 gap-y-3">
                <li
                  v-for="(item, i) in lesson.what_you_learn"
                  :key="i"
                  class="flex items-start gap-3 text-sm text-slate-700 font-medium"
                >
                  <svg
                    class="w-5 h-5 text-amber-500 shrink-0 mt-0.5"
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
            </article>

            <!-- Программа урока: клик перематывает превью -->
            <article
              v-if="lesson.chapters.length"
              data-reveal
              class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-8"
            >
              <div class="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <h2 class="text-2xl md:text-3xl text-slate-600 uppercase tracking-tight">
                  Программа урока
                </h2>
                <p class="text-xs text-slate-400">
                  Нажмите на пункт — превью перемотается на этот момент
                </p>
              </div>
              <ol class="space-y-1">
                <li v-for="(c, i) in lesson.chapters" :key="i">
                  <button
                    @click="playChapter(i)"
                    class="group w-full flex items-center gap-3 md:gap-4 p-3 md:p-4 rounded-lg border text-left transition-all duration-300"
                    :class="
                      activeChapter === i
                        ? 'border-amber-400 bg-amber-50 shadow-sm'
                        : 'border-transparent hover:border-indigo-100 hover:bg-slate-50'
                    "
                  >
                    <span
                      class="font-black text-lg w-8 shrink-0"
                      :class="activeChapter === i ? 'text-amber-600' : 'text-slate-300'"
                    >
                      {{ String(i + 1).padStart(2, '0') }}
                    </span>
                    <span class="grow min-w-0">
                      <span class="block text-sm font-bold text-slate-700">{{ c.title }}</span>
                      <span
                        v-if="activeChapter === i && started"
                        class="block text-[10px] font-black uppercase tracking-widest text-amber-600 mt-0.5"
                        >Сейчас в превью</span
                      >
                    </span>
                    <span
                      class="px-2 py-1 rounded text-xs font-bold tabular-nums shrink-0"
                      :class="
                        activeChapter === i
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-500'
                      "
                      >{{ formatTime(c.time) }}</span
                    >
                    <svg
                      class="w-4 h-4 text-amber-500 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M8 5v14l11-7z"></path>
                    </svg>
                  </button>
                </li>
              </ol>
            </article>

            <!-- Что входит + что понадобится -->
            <div data-reveal class="grid sm:grid-cols-2 gap-6">
              <article
                class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-6"
              >
                <h3 class="text-sm font-black text-slate-600 uppercase tracking-widest mb-4">
                  Что входит
                </h3>
                <ul class="space-y-3">
                  <li
                    v-for="(item, i) in lesson.includes"
                    :key="i"
                    class="flex items-start gap-3 text-sm text-slate-700 font-medium"
                  >
                    <svg
                      class="w-5 h-5 text-amber-500 shrink-0 mt-0.5"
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
              </article>
              <article
                class="bg-white rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm p-5 md:p-6"
              >
                <h3 class="text-sm font-black text-slate-600 uppercase tracking-widest mb-4">
                  Что понадобится
                </h3>
                <ul class="space-y-3">
                  <li
                    v-for="(item, i) in lesson.requirements"
                    :key="i"
                    class="flex items-start gap-3 text-sm text-slate-700 font-medium"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-2"></span>
                    {{ item }}
                  </li>
                </ul>
              </article>
            </div>

            <!-- Автор -->
            <article
              data-reveal
              class="relative bg-slate-600 text-white rounded-xl md:rounded-2xl p-5 md:p-8 overflow-hidden"
            >
              <div
                class="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-amber-500/20 blur-3xl pointer-events-none"
                aria-hidden="true"
              ></div>
              <div class="relative flex flex-col sm:flex-row gap-5">
                <img
                  :src="AUTHOR.photo"
                  :alt="AUTHOR.name"
                  class="w-20 h-20 md:w-28 md:h-28 rounded-xl object-cover border-2 border-amber-400/60 shrink-0"
                />
                <div class="min-w-0">
                  <p class="text-[10px] font-black text-amber-400 uppercase tracking-[0.3em] mb-1">
                    Автор урока
                  </p>
                  <h3 class="text-xl md:text-2xl font-black mb-2">{{ AUTHOR.name }}</h3>
                  <p class="text-sm text-slate-200 leading-relaxed mb-3">{{ AUTHOR.bio }}</p>
                  <RouterLink
                    to="/lessons"
                    class="inline-flex items-center gap-2 text-sm font-bold text-amber-300 hover:text-amber-200 transition-colors"
                  >
                    Все уроки автора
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
              class="bg-white rounded-2xl border-2 border-slate-200 shadow-xl shadow-slate-200/60 overflow-hidden"
            >
              <div class="h-1.5 bg-linear-to-r from-amber-400 via-orange-500 to-rose-500"></div>
              <div class="p-5 md:p-7">
                <p class="text-xs font-black text-amber-600 uppercase tracking-widest mb-2">
                  Разовая покупка
                </p>
                <div class="flex flex-wrap items-end gap-x-3 gap-y-1">
                  <span class="text-4xl font-black text-slate-700">{{ priceLabel }}</span>
                  <span v-if="lesson.old_price" class="text-lg text-slate-400 line-through">{{
                    formatPrice(lesson.old_price)
                  }}</span>
                  <span
                    v-if="discount > 0"
                    class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-xs font-black"
                    >−{{ discount }}%</span
                  >
                </div>
                <p class="text-xs text-slate-500 mt-1">Один платёж — доступ к уроку навсегда</p>

                <div class="border-t-2 border-dashed border-indigo-100 my-5"></div>

                <ul class="space-y-2.5 mb-6">
                  <li
                    v-for="(item, i) in lesson.includes"
                    :key="i"
                    class="flex items-start gap-2.5 text-sm text-slate-700 font-medium"
                  >
                    <svg
                      class="w-4.5 h-4.5 w-5 h-5 text-amber-500 shrink-0"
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

                <!-- ГЛАВНАЯ КНОПКА: В КОРЗИНУ -->
                <button
                  type="button"
                  @click="addToCart(lesson)"
                  :disabled="inCart"
                  class="w-full py-4 px-6 rounded-lg font-bold uppercase tracking-wide text-sm flex items-center justify-center gap-2.5 transition-all duration-300"
                  :class="
                    inCart
                      ? 'bg-emerald-600 text-white cursor-default'
                      : 'bg-slate-600 text-white hover:bg-amber-600 shadow-lg hover:-translate-y-0.5'
                  "
                >
                  <svg
                    v-if="inCart"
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
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6"
                    ></path>
                  </svg>
                  {{ inCart ? 'Уже в корзине' : 'В корзину' }}
                </button>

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
              @click="shareLesson"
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
              Поделиться уроком
            </button>

            <div class="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
              <svg
                class="w-5 h-5 text-amber-600 shrink-0"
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
              <p class="text-xs text-amber-800 leading-relaxed">
                Не уверены, что урок подойдёт? Напишите нам до покупки — подскажем по уровню
                сложности и инвентарю.
              </p>
            </div>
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
              to="/lessons"
              class="inline-flex items-center gap-2 text-sm font-bold text-amber-600 hover:text-amber-700 uppercase tracking-wide transition-colors"
            >
              Все уроки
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
              v-for="(r, i) in related"
              :key="r.lesson_id"
              data-reveal
              :style="{ transitionDelay: i * 60 + 'ms' }"
              tabindex="0"
              class="group cursor-pointer bg-white rounded-lg md:rounded-xl border border-indigo-100 overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              @click="router.push(`/lessons/${r.lesson_id}`)"
              @keydown.enter="router.push(`/lessons/${r.lesson_id}`)"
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
                    @click.stop="addToCart(r)"
                    :disabled="has(r.lesson_id)"
                    class="px-2.5 py-2 text-[9px] md:text-[10px] font-bold uppercase tracking-widest rounded-lg transition-all duration-300 disabled:cursor-default"
                    :class="
                      has(r.lesson_id)
                        ? 'bg-slate-200 text-slate-500'
                        : 'bg-slate-600 text-white hover:bg-amber-600'
                    "
                  >
                    {{ has(r.lesson_id) ? '✓ В корзине' : 'В корзину' }}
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
      v-if="lesson && !loading && !error"
      class="lg:hidden fixed bottom-0 inset-x-0 z-40 transition-transform duration-300"
      :class="showBuyBar ? 'translate-y-0' : 'translate-y-full'"
      :aria-hidden="!showBuyBar"
    >
      <div
        class="bg-slate-900/95 backdrop-blur-md border-t border-white/10 px-4 py-3 flex items-center gap-3"
        style="padding-bottom: calc(0.75rem + env(safe-area-inset-bottom))"
      >
        <div class="shrink-0">
          <div class="text-lg font-black text-white leading-none">{{ priceLabel }}</div>
          <span class="text-[9px] text-slate-400 uppercase tracking-widest font-bold"
            >доступ навсегда</span
          >
        </div>
        <button
          type="button"
          @click="addToCart(lesson)"
          :disabled="inCart"
          class="grow py-3 rounded-lg font-bold uppercase text-xs tracking-widest transition-all duration-300"
          :class="
            inCart
              ? 'bg-emerald-600 text-white cursor-default'
              : 'bg-linear-to-r from-amber-500 to-orange-500 text-slate-950 hover:brightness-110 shadow-lg shadow-amber-900/40'
          "
        >
          {{ inCart ? 'В корзине ✓' : 'В корзину' }}
        </button>
        <button
          v-if="inCart"
          @click="goToCart"
          class="shrink-0 w-11 h-11 rounded-lg border border-white/20 text-white flex items-center justify-center hover:border-amber-400 hover:text-amber-300 transition-colors"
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
          class="pointer-events-auto flex items-center gap-3 max-w-xs md:max-w-sm px-4 py-3 rounded-xl shadow-2xl border text-sm font-bold"
          :class="
            toast.tone === 'success'
              ? 'bg-slate-900 text-white border-amber-400/40 shadow-amber-900/30'
              : 'bg-white text-slate-700 border-indigo-100'
          "
        >
          <span
            class="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
            :class="
              toast.tone === 'success'
                ? 'bg-linear-to-br from-amber-400 to-orange-500 text-slate-950'
                : 'bg-slate-100 text-slate-500'
            "
          >
            <svg
              v-if="toast.tone === 'success'"
              class="w-4.5 h-4.5 w-5 h-5"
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

<style>
/* Скроллбар в палитре сайта (глобально, как на HomePage) */
html {
  scrollbar-color: #f59e0b #0f172a;
  scrollbar-width: thin;
}
::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}
::-webkit-scrollbar-track {
  background: #0f172a;
}
::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg, #f59e0b, #f97316);
  border-radius: 8px;
  border: 2px solid #0f172a;
}
::-webkit-scrollbar-thumb:hover {
  background: #fbbf24;
}
</style>

<style scoped>
/* Зерно плёнки поверх шапки */
.pg-grain {
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>");
  background-size: 160px 160px;
}

/* Дрейфующие световые пятна */
@keyframes pg-drift {
  0%,
  100% {
    transform: translate(0, 0) scale(1);
  }
  50% {
    transform: translate(40px, -30px) scale(1.08);
  }
}
.pg-drift {
  animation: pg-drift 14s ease-in-out infinite;
}
.pg-drift-slow {
  animation: pg-drift 22s ease-in-out infinite reverse;
}

/* Каскадное появление шапки */
@keyframes pg-enter {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.pg-enter {
  animation: pg-enter 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Появление секций при скролле (классы навешивает IntersectionObserver) */
.reveal {
  opacity: 0;
  transform: translateY(24px);
  transition:
    opacity 0.7s ease,
    transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}
.revealed {
  opacity: 1;
  transform: none;
}

/* Буквица в первом абзаце описания */
.pg-dropcap::first-letter {
  float: left;
  font-size: 3.2em;
  line-height: 0.85;
  font-weight: 900;
  color: #d97706;
  padding-right: 0.12em;
}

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

@media (prefers-reduced-motion: reduce) {
  .pg-drift,
  .pg-drift-slow,
  .pg-enter {
    animation: none;
  }
  .reveal {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
</style>
