import { computed, reactive, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'

// Фасад над auth-стором: профиль живёт в одном месте,
// а UI-компоненты получают привычную структуру { social, email, phone }.
// По новой спеке User — только user_id, first_name, last_name, avatar_url:
// соцпровайдеров и id-идентификаторов нет, вход только через email и пароль.
const PROVIDER_LABELS = {
  email: 'Email и пароль',
}

const state = reactive({
  social: {
    name: '',
    avatar: '',
    provider: '',
  },
  email: '',
  phone: '',
})

let synced = false

function resolveName(profile) {
  if (!profile) return ''

  return [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim()
}

export function useUser() {
  const auth = useAuthStore()

  if (!synced) {
    watch(
      () => auth.user,
      (profile) => {
        state.social.name = resolveName(profile)
        state.social.avatar = profile?.avatar_url || ''
        state.social.provider = profile ? 'email' : ''
        state.email = profile?.email ?? ''
        state.phone = profile?.phone ?? ''
      },
      { immediate: true },
    )

    synced = true
  }

  const providerLabel = computed(() => PROVIDER_LABELS[state.social.provider] ?? 'Аккаунт')
  const initials = computed(() => (state.social.name || state.email || 'А').charAt(0).toUpperCase())
  const hasProfile = computed(() => Boolean(state.social.name || state.email))

  return { state, providerLabel, initials, hasProfile }
}
