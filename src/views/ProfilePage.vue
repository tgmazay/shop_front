<script setup>
import { useUser } from '@/stores/user'

// По новой спеке PATCH /api/profile нет: профиль только на чтение.
const { state: user, providerLabel, initials } = useUser()
</script>

<template>
  <div class="space-y-6">
    <!-- Карточка с данными аккаунта -->
    <div class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-6 lg:p-8">
      <h2 class="text-xl font-black text-slate-600 uppercase tracking-tight mb-6">Способ входа</h2>

      <div class="flex items-center gap-5">
        <div
          class="w-20 h-20 rounded-full bg-slate-600 text-white flex items-center justify-center text-3xl font-black shrink-0 overflow-hidden"
        >
          <img
            v-if="user.social.avatar"
            :src="user.social.avatar"
            alt=""
            class="w-full h-full object-cover"
          />
          <template v-else>{{ initials }}</template>
        </div>
        <div>
          <div class="text-lg font-bold text-slate-700">{{ user.social.name }}</div>
          <div class="flex items-center gap-2 mt-1">
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
              {{ providerLabel }}
            </span>
          </div>
          <p class="text-sm text-slate-400 mt-2">Вы вошли по email и паролю.</p>
        </div>
      </div>
    </div>

    <!-- Карточка с контактными данными (только чтение) -->
    <div class="bg-white rounded-2xl shadow-lg border border-indigo-100 p-6 lg:p-8">
      <h2 class="text-xl font-black text-slate-600 uppercase tracking-tight mb-6">
        Контактные данные
      </h2>

      <dl class="space-y-5 max-w-lg">
        <div>
          <dt class="text-sm font-bold text-slate-600 mb-1.5">Электронная почта</dt>
          <dd class="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700">
            {{ user.email || '—' }}
          </dd>
        </div>

        <div>
          <dt class="text-sm font-bold text-slate-600 mb-1.5">Телефон</dt>
          <dd class="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700">
            {{ user.phone || '—' }}
          </dd>
        </div>
      </dl>
    </div>
  </div>
</template>
