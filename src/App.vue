<script setup>
import { ref } from 'vue'
import AppHeader from '@/components/AppHeader.vue'
import AppFooter from '@/components/AppFooter.vue'
import AppMobileMenu from '@/components/AppMobileMenu.vue'

const isMobileMenuOpen = ref(false)

function openMobileMenu() {
  isMobileMenuOpen.value = true
  document.body.style.overflow = 'hidden'
}

function closeMobileMenu() {
  isMobileMenuOpen.value = false
  document.body.style.overflow = ''
}
</script>

<template>
  <div class="min-h-screen bg-white flex flex-col">
    <AppHeader @open-menu="openMobileMenu" />

    <main class="grow">
      <router-view />
    </main>

    <AppFooter />

    <!-- Мобильное меню с анимацией -->
    <AppMobileMenu :is-open="isMobileMenuOpen" @close="closeMobileMenu" />
  </div>
</template>
