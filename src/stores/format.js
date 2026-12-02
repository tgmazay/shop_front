export const formatPrice = (price) => {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(price)
}

// Дата вида «5 марта 2026»; пустая строка, если значение не парсится.
export const formatDate = (iso) => {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

// Подпись срока доступа для карточки товара
// (Product.access_type / access_period_days, у CartItem те же поля).
export const accessPeriodLabel = (product) => {
  if (!product) return ''
  if (product.access_type === 'limited' && product.access_period_days) {
    return `Доступ: ${daysLabel(product.access_period_days)}`
  }
  return 'Бессрочный доступ'
}

// Подпись и тон бейджа действующего доступа:
// MyLesson.expires_at (список только доступных — активность неявная)
// и MyOrderAccess {active, expires_at}.
export function describeAccess({ active, expiresAt } = {}) {
  if (!expiresAt) {
    return active === false
      ? { label: 'Доступ окончен', tone: 'expired' }
      : { label: 'Бессрочный доступ', tone: 'ok' }
  }

  const parsed = new Date(expiresAt)
  if (Number.isNaN(parsed.getTime())) {
    return { label: '', tone: 'ok' }
  }

  const msLeft = parsed.getTime() - Date.now()
  const daysLeft = Math.ceil(msLeft / 86400000)

  if (active === false || msLeft <= 0) {
    return { label: `Окончен ${formatDate(expiresAt)}`, tone: 'expired' }
  }
  if (daysLeft < 7) {
    return { label: `Осталось ${daysLabel(daysLeft)}`, tone: 'warn' }
  }
  return { label: `Доступ до ${formatDate(expiresAt)}`, tone: 'ok' }
}

// Русские формы слова «день»: 1 день, 2 дня, 5 дней.
export const daysLabel = (n) => {
  const value = Number(n) || 0
  const abs = Math.abs(value) % 100
  const last = abs % 10
  let word = 'дней'
  if (abs > 10 && abs < 20) word = 'дней'
  else if (last > 1 && last < 5) word = 'дня'
  else if (last === 1) word = 'день'
  return `${n} ${word}`
}
