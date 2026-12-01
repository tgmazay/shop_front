import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useCart } from '@/stores/cart'
import { useLibrary } from '@/stores/library'
import { API } from '@/constants/api'

async function readJson(response) {
  const contentType = response.headers.get('content-type') || ''

  if (!contentType.includes('application/json')) return {}

  return response.json().catch(() => ({}))
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback
  if (typeof data === 'string') return data

  return data.message || data.error?.message || data.error || fallback
}

// Исходы refresh по правилам бэкенда
// (docs/README.md, «Сессии и refresh-токены» и «Чек-лист фронтенда»)

// Таймауты запросов: refresh/профиль — короткие (ходят на старте и на 401),
// логин/регистрация/обновление профиля — с запасом.
const REFRESH_TIMEOUT_MS = 5000
const REQUEST_TIMEOUT_MS = 10000
// Старт-бюджет восстановления сессии: при мёртвой сети приложение
// стартует в локальном состоянии, а не держит экран пустым.
const STARTUP_REFRESH_BUDGET_MS = 7000

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Единая обёртка над fetch: таймаут + сетевые ошибки (TimeoutError,
// «Failed to fetch») превращаем в понятное сообщение, чтобы формы
// не показывали сырые err.message.
async function timedFetch(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    if (err?.name === 'TimeoutError' || err instanceof TypeError) {
      throw new Error('Не удалось связаться с сервером. Проверьте соединение.', {
        cause: err,
      })
    }
    throw err
  }
}

// Стендовые часы для промиса: по истечении разрешается с 'timeout',
// фоновая работа при этом не отменяется.
function withBudget(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve('timeout'), ms)
    promise.then(
      (result) => {
        clearTimeout(timer)
        resolve(result)
      },
      () => {
        clearTimeout(timer)
        resolve('unavailable')
      },
    )
  })
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  // Access-токен живёт только в памяти: после F5 сессия восстанавливается
  // по HttpOnly refresh-cookie, поэтому XSS не может утащить его из storage
  const accessToken = ref(null)
  const isInitialized = ref(false)
  const isBusy = ref(false)

  // Промис старта: разрешается, когда restoreSession вынес вердикт
  // (в пределах старт-бюджета или нет). Роутер-guard ждёт его для
  // защищённых роутов, т.к. приложение монтируется до восстановления
  // сессии.
  let resolveReady
  const ready = new Promise((resolve) => {
    resolveReady = resolve
  })

  function waitReady() {
    return ready
  }

  // Единственный источник правды: авторизован = есть токен
  const isAuthenticated = computed(() => Boolean(accessToken.value))
  const userId = computed(() => {
    const id = user.value?.id ?? user.value?.user_id
    return id === null || id === undefined ? null : String(id)
  })

  function authHeaders() {
    return accessToken.value ? { Authorization: `Bearer ${accessToken.value}` } : {}
  }

  // Личные данные (корзина, библиотека) живут по ключу пользователя
  function syncUserStores() {
    const cart = useCart()
    const library = useLibrary()

    if (!userId.value) {
      cart.reset()
      library.reset()
      return
    }

    cart.loadForUser(userId.value)
    library.loadForUser(userId.value)

    if (Array.isArray(user.value?.lessons)) {
      library.addMany(user.value.lessons)
    }
  }

  // TODO(backend): удалить заглушку, когда профиль начнёт приходить
  // с реальным идентификатором. Пока бэкенд может не отдать user,
  // корзина и библиотека привязываются к локальному владельцу.
  function ensureLocalOwner() {
    if (user.value?.id || user.value?.user_id) return

    user.value = {
      ...user.value,
      id: 'local-session',
      name: user.value?.name ?? '',
      provider: user.value?.provider ?? 'email',
    }

    syncUserStores()
  }

  function setToken(token) {
    // Никакого localStorage: токен доступен только в памяти вкладки
    accessToken.value = token || null
  }

  function setUser(profile) {
    user.value = profile ? { ...profile } : null
    syncUserStores()
  }

  // Приводим ответ бэкенда (snake_case или camelCase) к состоянию стора
  function applySession(payload) {
    const token = payload?.access_token ?? payload?.accessToken ?? null
    if (token) setToken(token)

    const profile = payload?.user ?? null
    if (profile) setUser(profile)
  }

  function clearSession() {
    setToken(null)
    setUser(null)
  }

  // ============================================================
  //  Refresh (docs/README.md, «Сессии и refresh-токены»
  //  + «Чек-лист фронтенда»)
  //
  //  POST /api/auth/refresh читает токен только из HttpOnly-cookie,
  //  в теле ничего не нужно. Исходы:
  //  - 200 — новый access-токен, продолжаем работу;
  //  - 409 TOKEN_ALREADY_ROTATED — гонка вкладок: cookie уже обновил
  //    выигравший запрос, повторяем 1–3 раза с задержкой; это НЕ
  //    ошибка авторизации, разлогинивать нельзя;
  //  - 401 — сессия мертва (logout, смена пароля, reuse detection):
  //    чистим состояние, полный разлогин.
  //
  //  Single-flight: все одновременные 401 ждут один и тот же
  //  refresh, иначе получится гонка и лишние 409.
  // ============================================================
  // Задержка перед повтором refresh: сервер в 409 сообщает Retry-After
  // (в секундах, открыт фронтенду через CORS) — ждём его (с потолком),
  // а без заголовка падаем на случайные 100–500 мс из чек-листа спеки.
  function retryDelayMs(response) {
    const retryAfter = Number(response?.headers.get('Retry-After'))
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
      return Math.min(retryAfter * 1000, 5000)
    }
    return 100 + Math.floor(Math.random() * 400)
  }

  async function postRefresh() {
    // 1 исходная попытка + до 3 повторов на 409 с задержкой из Retry-After
    let retryDelay
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) {
        await sleep(retryDelay ?? 100 + Math.floor(Math.random() * 400))
      }
      try {
        const response = await timedFetch(
          API.auth.refresh,
          {
            method: 'POST',
            credentials: 'include', // HttpOnly refresh-cookie
          },
          REFRESH_TIMEOUT_MS,
        )

        if (response.status === 409) {
          // TOKEN_ALREADY_ROTATED: гонка, cookie уже обновлена выигравшим
          // запросом — повторяем после паузы, указанной сервером
          retryDelay = retryDelayMs(response)
          continue
        }
        if (response.status === 401) {
          clearSession()
          return 'unauthorized'
        }
        if (!response.ok) return 'unavailable'

        const data = await readJson(response)
        applySession(data)
        ensureLocalOwner()
        return 'ok'
      } catch (err) {
        // Сеть: состояние сессии неизвестно — пользователя не разлогиниваем
        console.warn('Не удалось обновить сессию:', err)
        return 'unavailable'
      }
    }
    // Всё ещё 409: сессия жива, исходный запрос повторят с её токеном
    return 'unavailable'
  }

  let refreshInFlight = null

  // Стандартная реакция на 401 от API: один single-flight refresh.
  // 'ok' — запрос повторить с новым токеном;
  // 'unauthorized' — состояние очищено, идти на логин;
  // 'unavailable' — заключения нет, остаться на локальном состоянии.
  function refreshOnUnauthorized() {
    if (!refreshInFlight) {
      refreshInFlight = postRefresh().finally(() => {
        refreshInFlight = null
      })
    }
    return refreshInFlight
  }

  async function loginWithPassword({ email, password }) {
    isBusy.value = true

    try {
      const response = await timedFetch(API.auth.login, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // HttpOnly refresh-cookie
        body: JSON.stringify({ email, password }),
      })

      const data = await readJson(response)

      if (!response.ok) {
        throw new Error(extractErrorMessage(data, 'Неверный email или пароль'))
      }

      if (!data.access_token && !data.accessToken) {
        throw new Error('Сервер не вернул access-токен')
      }

      applySession(data)
      ensureLocalOwner()

      return { user: user.value }
    } finally {
      isBusy.value = false
    }
  }

  async function registerWithPassword({ email, password, captchaSessionId, piiConsentId, points }) {
    isBusy.value = true

    try {
      const response = await timedFetch(API.auth.register, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // HttpOnly refresh-cookie
        body: JSON.stringify({
          email,
          password,
          captcha_session_id: captchaSessionId,
          pii_consent_id: piiConsentId,
          points,
        }),
      })

      const data = await readJson(response)

      if (!response.ok) {
        throw new Error(extractErrorMessage(data, 'Не удалось зарегистрироваться'))
      }

      if (!data.access_token && !data.accessToken) {
        throw new Error('Сервер не вернул access-токен')
      }

      applySession(data)
      ensureLocalOwner()

      return { user: user.value }
    } finally {
      isBusy.value = false
    }
  }

  async function linkYandexCode({ code }) {
    isBusy.value = true

    try {
      const response = await timedFetch(API.auth.yandex, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ provider_id: 'yandex', code }),
      })

      // Бэкенд пока держит привязку соцсетей заглушкой — не разлогиниваем
      // пользователя и показываем понятное сообщение в интерфейсе.
      if (response.status === 404 || response.status === 501) {
        const unavailableError = new Error('Привязка Яндекс ID пока недоступна')
        unavailableError.code = 'YANDEX_LINK_UNAVAILABLE'
        throw unavailableError
      }

      const data = await readJson(response)

      if (!response.ok) {
        throw new Error(extractErrorMessage(data, 'Не удалось привязать Яндекс ID'))
      }

      if (data.access_token || data.accessToken || data.user) {
        applySession(data)
      }

      const linkedUser = data.user ?? user.value

      if (linkedUser) {
        setUser({ ...linkedUser, provider: 'yandex' })
      }

      return { user: user.value }
    } finally {
      isBusy.value = false
    }
  }

  // Восстановление сессии после перезагрузки страницы
  async function restoreSession() {
    if (isInitialized.value) return
    isBusy.value = true

    try {
      if (accessToken.value) {
        // Токен есть — проверяем, что он ещё валиден, и забираем профиль
        const response = await timedFetch(
          API.profile,
          { headers: authHeaders(), credentials: 'include' },
          REFRESH_TIMEOUT_MS,
        )

        const contentType = response.headers.get('content-type') || ''
        const isJson = contentType.includes('application/json')

        if (response.ok && isJson) {
          // По спеке (ProfileResponse) профиль вложен в user; пустым
          // объектом состояние не затираем — null-userId обнулил бы
          // кэши корзины и библиотеки.
          const data = await readJson(response)
          const profile = data?.user
          if (profile && typeof profile === 'object' && Object.keys(profile).length > 0) {
            setUser(profile)
          }
          // Как и в postRefresh: без id от бэкенда привязываем личные
          // данные к локальному владельцу, а не чистим их
          ensureLocalOwner()
          return
        }

        if (response.status === 401 || response.status === 403) {
          clearSession()
          return
        }

        // 404 или HTML от SPA-fallback — эндпоинта нет, работаем с заглушкой
        ensureLocalOwner()
        return
      }

      // Токена нет — восстанавливаем сессию по HttpOnly-cookie.
      // Те же правила, что и реакция на 401: гонка 409 — повторы,
      // 401 — чистка состояния (postRefresh делает это сам).
      // Бюджет ограничивает время старта при медленной/мёртвой сети:
      // приложение стартует в локальном состоянии, а опоздавший исход
      // refresh применится через applySession (токен, профиль, кэши).
      await withBudget(postRefresh(), STARTUP_REFRESH_BUDGET_MS)
    } catch (err) {
      // Бэкенд недоступен — не блокируем приложение
      console.warn('Не удалось восстановить сессию:', err)
    } finally {
      isInitialized.value = true
      isBusy.value = false
      resolveReady?.()
    }
  }

  async function updateProfile(patch) {
    if (user.value) {
      user.value = { ...user.value, ...patch }
    }

    try {
      const response = await timedFetch(`${API.profile}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify(patch),
      })

      if (!response.ok && response.status !== 404) {
        throw new Error('Не удалось сохранить профиль')
      }
    } catch (err) {
      console.warn('Профиль сохранён только локально:', err)
    }
  }

  async function logout() {
    try {
      await timedFetch(API.auth.logout, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      })
    } catch (err) {
      console.warn('Не удалось завершить сессию на сервере:', err)
    } finally {
      clearSession()
    }
  }

  return {
    user,
    accessToken,
    isAuthenticated,
    isInitialized,
    isBusy,
    userId,
    authHeaders,
    waitReady,
    setToken,
    setUser,
    applySession,
    clearSession,
    refreshOnUnauthorized,
    loginWithPassword,
    registerWithPassword,
    linkYandexCode,
    restoreSession,
    updateProfile,
    logout,
  }
})
