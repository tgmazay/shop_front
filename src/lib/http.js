// Единственный выход приложения к API для авторизованных запросов.
// Заботится о вызывающем (docs/backend_readme.md, «Чек-лист фронтенда»):
//   1. прикладывает access-токен (живёт в памяти auth-стора) как заголовок;
//   2. credentials: 'include' — HttpOnly refresh-cookie летит с запросом;
//   3. на 401 — один single-flight refresh (auth.refreshOnUnauthorized;
//      повторы гонки 409 TOKEN_ALREADY_ROTATED он глотает сам) и один
//      повтор запроса с новым токеном.
//
// Договор с вызывающим:
//   - возвращается обычный Response: 404/409/5xx — это бизнес-статусы,
//     их по-прежнему разбирает страница (ALREADY_OWNED, CART_ITEM_NOT_FOUND…);
//   - если refresh вернул 401 (сессия мертва: logout, смена пароля,
//     reuse detection), auth-стор очистил состояние, а мы сами уводим
//     пользователя на /login — после этого response имеет 401, а
//     auth.isAuthenticated === false;
//   - если refresh не удался из-за сети, состояние сессии не трогаем —
//     response 401, но auth.isAuthenticated остаётся true.
//
// Важно: собственные запросы auth-стора (login, register, refresh,
// profile) через apiFetch НЕ ходят — получился бы цикл 401 → refresh → 401.
import { useAuthStore } from '@/stores/auth'
import router from '@/router'

export async function apiFetch(path, options = {}) {
  const auth = useAuthStore()

  const doFetch = () =>
    fetch(path, {
      ...options,
      credentials: 'include',
      headers: { ...auth.authHeaders(), ...options.headers },
    })

  let response = await doFetch()
  // 401 без токена (публичный запрос или очищенная сессия) — refresh не запускаем
  if (response.status !== 401 || !auth.isAuthenticated) return response

  const result = await auth.refreshOnUnauthorized()
  if (result === 'ok') return doFetch() // один повтор с новым токеном

  if (result === 'unauthorized') {
    // Сессия мертва: состояние уже очищено, уходим на логин
    router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
  }
  // 'unavailable' (сеть): исход неизвестен — остаёмся на месте
  return response
}
