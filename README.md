# FoodPhotostylist — Онлайн-школа фудстайлинга и фудфотографии

## О проекте

**FoodPhotostylist** — это веб-приложение (SPA) для онлайн-школы фудстайлинга и фудфотографии Натальи Цыгановой. Проект представляет собой полноценный интернет-магазин с каталогом видеокурсов, личным кабинетом, закрытым сообществом (клубом) и системой оплаты.

### Ключевые возможности

- **Каталог уроков** — просмотр доступных видеокурсов с подробным описанием каждого.
- **Личный кабинет** — профиль, библиотека купленных уроков, корзина.
- **Авторизация** — вход по email/паролю, регистрация с капчей, вход через Яндекс ID.
- **Корзина** — добавление уроков, удаление, подсчёт итоговой суммы.
- **Библиотека** — список купленных уроков с датой покупки.
- **Закрытый клуб** — подписка на еженедельный эксклюзивный контент.
- **Юридические документы** — Политика конфиденциальности, Согласие на обработку ПД, Пользовательское соглашение (соответствие 152-ФЗ).

---

## Технологический стек

| Слой           | Технология                                | Версия                  |
| -------------- | ----------------------------------------- | ----------------------- |
| Фреймворк      | Vue 3 (Composition API, `<script setup>`) | 3.5.42                  |
| Сборщик        | Vite                                      | 8.2.2                   |
| Стили          | Tailwind CSS v4                           | 4.3.5                   |
| Состояние      | Pinia                                     | 4.0.3                   |
| Роутинг        | Vue Router                                | 5.3.1                   |
| Linting        | ESLint + oxlint                           | 10.10.0 / 1.82.0        |
| Форматирование | Prettier                                  | 3.9.6                   |
| DevTools       | Vite Plugin Vue DevTools                  | 8.2.1                   |
| Node.js        | —                                         | ^22.18.0 \|\| >=24.12.0 |

---

## Архитектура проекта

```
src/
├── main.js                  # Точка входа: создаёт app, pinia, восстанавливает сессию
├── App.vue                  # Корневой компонент: шапка, футер, мобильное меню, корзина
├── router/index.js          # Роуты + guards (requiresAuth, guestOnly)
├── stores/
│   ├── auth.ts              # Авторизация: login, register, yandex, refresh, logout
│   ├── cart.js              # Корзина (localStorage per user)
│   ├── library.js           # Библиотека купленных уроков (localStorage per user)
│   ├── format.js            # Утилиты форматирования
│   └── user.js              # Хранение данных пользователя
├── pages/                   # Страницы (route-level components)
│   ├── HomePage.vue         # Лендинг: hero, about, courses, testimonials, CTA
│   ├── LoginPage.vue
│   ├── RegisterPage.vue
│   ├── ForgotPasswordPage.vue
│   ├── ChangePasswordPage.vue
│   ├── LessonsPage.vue      # Каталог уроков
│   ├── LessonInfoPage.vue   # Страница конкретного урока
│   ├── ClubPage.vue         # Закрытый клуб
│   ├── AboutMePage.vue      # О преподавателе
│   ├── YandexVerificationPage.vue
│   ├── LegalDocumentPage.vue
│   └── ...
├── views/                   # Layout-компоненты
│   ├── AccountLayout.vue    # Обёртка личного кабинета
│   ├── ProfilePage.vue
│   ├── LibraryPage.vue
│   └── CartPage.vue
├── components/              # Переиспользуемые UI-компоненты
│   ├── AppHeader.vue
│   ├── AppFooter.vue
│   ├── AppMobileMenu.vue
│   ├── AppCartButton.vue
│   └── CaptchaCheckmark.vue
├── composables/
│   └── useCarousel.js       # Карусель с touch-свайпом и клонированием
├── constants/
│   ├── api.js               # Единая точка правды для путей API
│   ├── legal.js             # Реквизиты оператора, маршруты документов
│   └── legalContent.js      # Тексты юридических документов
├── assets/
│   └── main.css             # Единственный файл стилей (Tailwind v4)
```

---

## Роутинг

| Путь                        | Компонент                | Описание                                          |
| --------------------------- | ------------------------ | ------------------------------------------------- |
| `/`                         | `HomePage`               | Лендинг (hero, about, courses, testimonials, CTA) |
| `/about`                    | `AboutMePage`            | О преподавателе                                   |
| `/club`                     | `ClubPage`               | Закрытый клуб                                     |
| `/lessons`                  | `LessonsPage`            | Каталог уроков                                    |
| `/lessoninfo/:id`           | `LessonInfoPage`         | Страница урока                                    |
| `/login`                    | `LoginPage`              | Вход (guestOnly)                                  |
| `/register`                 | `RegisterPage`           | Регистрация (guestOnly)                           |
| `/forgotpassword`           | `ForgotPasswordPage`     |
| `/changepassword`           | `ChangePasswordPage`     |
| `/auth/yandex/verification` | `YandexVerificationPage` | Callback Яндекс OAuth                             |
| `/docs/:slug`               | `LegalDocumentPage`      | Юридические документы                             |
| `/account`                  | `AccountLayout`          | Личный кабинет (requiresAuth)                     |
| `/account/profile`          | `ProfilePage`            | Профиль                                           |
| `/account/library`          | `LibraryPage`            | Библиотека                                        |
| `/account/cart`             | `CartPage`               | Корзина                                           |

**Guard-логика:**

- `requiresAuth` — перенаправляет на `/login` с `redirect`-параметром.
- `guestOnly` — перенаправляет на `/account/profile`, если пользователь уже авторизован.

---

## Авторизация и сессии

### Модель безопасности

- **Access-токен** хранится **только в памяти** (не в localStorage). После перезагрузки страницы сессия восстанавливается через **HttpOnly refresh-cookie**.
- Это защищает от XSS-атак: токен недоступен из JavaScript.
- `credentials: 'include'` используется во всех запросах к API.

### Flow авторизации

1. **При загрузке страницы** (`main.js`):
   - Если токен есть в памяти → проверяем валидность через `/api/profile`.
   - Если токена нет → вызываем `/api/auth/refresh` (HttpOnly cookie).
   - Если оба не сработали → сессия неактивна.

2. **Login / Register**:
   - Сервер возвращает `access_token` + `user` в JSON.
   - Токен сохраняется в `ref` стора.
   - Профиль пользователя синхронизируется с корзиной и библиотекой.

3. **Logout**:
   - POST `/api/auth/logout` (удаляет refresh-cookie на сервере).
   - Клиент очищает токен и профиль.

### OAuth (Яндекс ID)

- Пользователь переходит на `/auth/yandex/verification`.
- Бэкенд обменивает `code` на токен и привязывает Яндекс ID к аккаунту.
- Пока бэкенд не реализован полностью — возвращается заглушка с понятным сообщением.

---

## Хранение данных (localStorage)

Корзина и библиотека хранятся в `localStorage` с ключом по пользователю:

```js
// Ключ: "cart:<userId>" или "library:<userId>"
```

- При входе/восстановлении сессии данные загружаются из localStorage.
- При выходе из аккаунта — очищается память, данные остаются на диске.
- Приватный режим / переполнение хранилища — gracefully handled (catch).

---

## API (бэкенд)

Единая точка правды — `src/constants/api.js`. Vite проксирует `/api` на Go-сервер.

| Эндпоинт                        | Метод     | Описание                          |
| ------------------------------- | --------- | --------------------------------- |
| `/api/auth/captcha/session`     | GET       | Получить сессию капчи             |
| `/api/auth/login`               | POST      | Вход по email/паролю              |
| `/api/auth/register`            | POST      | Регистрация с капчей              |
| `/api/auth/refresh`             | POST      | Обновить сессию (HttpOnly cookie) |
| `/api/auth/logout`              | POST      | Завершить сессию                  |
| `/api/auth/yandex`              | POST      | Привязка Яндекс ID                |
| `/api/profile`                  | GET/PATCH | Профиль пользователя              |
| `/api/profile/regular-consents` | GET       | Согласия                          |
| `/api/pii-consents/current`     | GET       | Текущая редакция PII-согласия     |
| `/api/pii-consents/:id`         | GET       | Редакция по ID                    |
| `/backend/lessons`              | GET       | Каталог уроков (через прокси)     |

---

## Юридическая часть (152-ФЗ)

Проект включает полноценную юридическую базу:

- **Политика конфиденциальности** — `/docs/privacy-policy`
- **Согласие на обработку ПД** — `/docs/personal-data-consent`
- **Пользовательское соглашение** — `/docs/terms`

Реквизиты оператора (заглушки, требуют замены):

- ИП Фамилия Имя Отчество
- ИНН / ОГРНИП
- Адрес: 603000, г. Нижний Новгород
- Email: nataly@foodphotostylist.ru
- Телефон: +7 920 251 59 89
- Сайт: foodphotostylist.ru

---

## Команды

```bash
# Запуск dev-сервера
npm run dev

# Сборка для продакшена
npm run build

# Предпросмотр сборки
npm run preview

# Линтинг (oxlint + eslint)
npm run lint

# Форматирование
npm run format
```

---

## Дизайн и UI

- **Tailwind CSS v4** — единственный файл стилей (`src/assets/main.css`).
- **Адаптивный дизайн** — mobile-first, breakpoints: sm (640px), md (768px), lg (1024px).
- **Карусели** — кастомный composables `useCarousel` с touch-свайпом, клонированием слайдов, плавными переходами.
- **Цветовая схема** — slate (основной), amber (акцент), white/gray (фон).
- **Типографика** — sans-serif, uppercase для заголовков, tracking-tight.

---

## Структура лендинга (HomePage)

1. **Hero** — видеофон (YouTube embed), заголовок, CTA-кнопки, статистика.
2. **About** — карточка преподавателя + 4 преимущества (плашки с фото).
3. **Мои работы** — карусель фотографий (12 слайдов).
4. **Программы обучения** — 3 карточки курсов (Геометрия тарелки, Club, Индивидуальное обучение).
5. **Работы студентов** — карусель (7 слайдов).
6. **Отзывы** — карусель с 6 отзывами (звёзды, фото, текст, никнейм, ссылка).
7. **CTA** — финальный призыв к действию.

---

## Примечания для разработчика

- **TODO(backend)**: заглушка для привязки Яндекс ID (возвращает 404/501).
- **TODO(backend)**: бэкенд может не отдавать `user.id` — используется `ensureLocalOwner()` с `id: 'local-session'`.
- **TODO**: заменить реквизиты оператора в `src/constants/legal.js` на реальные.
- **TODO**: проверить юридические тексты у юриста перед публикацией.
- **TODO**: реализовать страницу `/checkout` (перенаправляется из карточек курсов).
- **TODO**: реализовать страницу `/account/layout` (редирект на `/account/profile`).

---

## Лицензия

© 2025–2026 Все права защищены.
