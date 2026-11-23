<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { API, CAPTCHA_PURPOSE, resolvePiiConsentUrl } from '@/constants/api'

const props = defineProps({
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['session', 'error', 'complete'])

const MIN_WIDTH = 3.2
const MAX_WIDTH = 10.5
const BASE_BLUR = 4.5
// Размер поля, под который подобраны толщина кисти и размытие.
// На узких экранах поле сужается, поэтому кисть масштабируется вместе с ним.
const BASE_CANVAS_SIZE = 100

const canvasRef = ref(null)
const boxRef = ref(null)
const hasInk = ref(false)
const isCompleted = ref(false)
const isLoadingSession = ref(false)
const sessionError = ref('')
const sessionData = ref({
  captchaSessionId: '',
  piiConsentId: null,
  piiConsentVersion: '',
  piiConsentUrl: '',
})

let ctx = null
let brushScale = 1
let minWidth = MIN_WIDTH
let maxWidth = MAX_WIDTH
let baseBlur = BASE_BLUR
let isDrawing = false
let points = []
let recentTrail = []
let strokeStartTime = 0
let lastPoint = null
let lastWidth = MAX_WIDTH * 0.75
let inertiaAnimId = null
let completionEmitted = false
let resizeTimer = null

const isDisabled = computed(
  () => props.disabled || isLoadingSession.value || Boolean(sessionError.value),
)

function extractErrorMessage(data, fallback) {
  if (!data) return fallback
  if (typeof data === 'string') return data
  return data.message || data.error?.message || data.error || fallback
}

function emitSession() {
  emit('session', { ...sessionData.value })
}

async function loadSession() {
  clearCanvas()
  isLoadingSession.value = true
  sessionError.value = ''

  try {
    const response = await fetch(API.auth.captchaSession, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ purpose: CAPTCHA_PURPOSE }),
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new Error(extractErrorMessage(data, 'Не удалось получить сессию капчи'))
    }

    const sessionId = data.captcha_session_id ?? data.session_id ?? data.id ?? ''

    if (!sessionId) {
      throw new Error('Сервер не вернул идентификатор капчи')
    }

    const piiConsentId = Number.isInteger(data.pii_consent_id) ? data.pii_consent_id : null

    sessionData.value = {
      captchaSessionId: String(sessionId),
      piiConsentId,
      piiConsentVersion: data.pii_consent_version ? String(data.pii_consent_version) : '',
      piiConsentUrl: resolvePiiConsentUrl({ id: piiConsentId, url: data.pii_consent_url }),
    }

    emitSession()
  } catch (err) {
    sessionError.value = err?.message || 'Не удалось загрузить капчу'
    emit('error', sessionError.value)
  } finally {
    isLoadingSession.value = false
  }
}

function resizeCanvas() {
  const canvas = canvasRef.value
  const box = boxRef.value

  if (!canvas || !box) return

  const rect = box.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1

  // На мобильных поле капчи уже 100px, поэтому толщину кисти и размытие
  // масштабируем пропорционально фактической ширине canvas.
  brushScale = Math.min(1, Math.max(0.55, rect.width / BASE_CANVAS_SIZE))
  minWidth = MIN_WIDTH * brushScale
  maxWidth = MAX_WIDTH * brushScale
  baseBlur = BASE_BLUR * brushScale

  const hasExistingContent = hasInk.value && points.length > 0
  const oldCssWidth = canvas.width / dpr
  const oldCssHeight = canvas.height / dpr

  let tempCanvas = null

  if (hasExistingContent) {
    tempCanvas = document.createElement('canvas')
    tempCanvas.width = canvas.width
    tempCanvas.height = canvas.height
    const tempCtx = tempCanvas.getContext('2d')
    tempCtx.drawImage(canvas, 0, 0)
  }

  canvas.width = rect.width * dpr
  canvas.height = rect.height * dpr

  ctx = canvas.getContext('2d')
  if (ctx) ctx.scale(dpr, dpr)

  if (tempCanvas && oldCssWidth > 0 && oldCssHeight > 0) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(tempCanvas, 0, 0, canvas.width, canvas.height)
    ctx.restore()

    const scaleX = rect.width / oldCssWidth
    const scaleY = rect.height / oldCssHeight
    points = points.map((p) => ({
      x: Math.round(p.x * scaleX),
      y: Math.round(p.y * scaleY),
      t: p.t,
    }))
  } else {
    clearCanvas()
  }
}

function onResize() {
  if (resizeTimer) clearTimeout(resizeTimer)
  resizeTimer = setTimeout(resizeCanvas, 150)
}

function clearCanvas() {
  if (inertiaAnimId) {
    cancelAnimationFrame(inertiaAnimId)
    inertiaAnimId = null
  }

  if (ctx) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvasRef.value?.width ?? 0, canvasRef.value?.height ?? 0)
    ctx.restore()
  }

  points = []
  recentTrail = []
  lastPoint = null
  lastWidth = maxWidth * 0.75
  hasInk.value = false
  isCompleted.value = false
  completionEmitted = false
}

function drawBrushSegment(p1, p2, w1, w2, blur1, blur2, alpha1, alpha2) {
  if (!ctx) return

  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(1, Math.ceil(dist / 1.2))

  ctx.save()

  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = p1.x + dx * t
    const y = p1.y + dy * t
    const w = w1 + (w2 - w1) * t
    const blur = blur1 + (blur2 - blur1) * t
    const alpha = alpha1 + (alpha2 - alpha1) * t

    ctx.shadowColor = `rgba(16, 185, 129, ${(alpha * 0.55).toFixed(3)})`
    ctx.shadowBlur = blur
    ctx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(3)})`
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0.2, w / 2), 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function computeExtrapolationParams() {
  const len = recentTrail.length
  if (len < 2) return null

  let weightedVx = 0
  let weightedVy = 0
  let totalWeight = 0

  for (let i = 1; i < len; i++) {
    const a = recentTrail[i - 1]
    const b = recentTrail[i]
    const dt = Math.max(1, b.t - a.t)
    const weight = i

    weightedVx += ((b.x - a.x) / dt) * weight
    weightedVy += ((b.y - a.y) / dt) * weight
    totalWeight += weight
  }

  const vx = weightedVx / totalWeight
  const vy = weightedVy / totalWeight
  const speedMag = Math.hypot(vx, vy)

  if (speedMag < 0.15) return null

  let angularVel = 0

  if (len >= 3) {
    let angleDiffSum = 0
    let angleCount = 0

    for (let i = 2; i < len; i++) {
      const p0 = recentTrail[i - 2]
      const p1 = recentTrail[i - 1]
      const p2 = recentTrail[i]
      const ang1 = Math.atan2(p1.y - p0.y, p1.x - p0.x)
      const ang2 = Math.atan2(p2.y - p1.y, p2.x - p1.x)
      let diff = ang2 - ang1

      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2

      angleDiffSum += diff
      angleCount++
    }

    const rawAngVel = angleDiffSum / angleCount
    angularVel = Math.max(-0.09, Math.min(0.09, rawAngVel))
  }

  return {
    angle: Math.atan2(vy, vx),
    speedPerFrame: Math.min(9.5, speedMag * 7),
    angularVel,
  }
}

function runExtrapolatedTail() {
  if (!lastPoint) return

  const params = computeExtrapolationParams()
  if (!params) return

  const power = Math.max(0, Math.min(1, (params.speedPerFrame - 1.05) / 7.5))
  let currX = lastPoint.x
  let currY = lastPoint.y
  let currAngle = params.angle
  let currSpeed = params.speedPerFrame
  let currAngVel = params.angularVel
  const startW = lastWidth
  const minEndWidth = (1.6 * (1 - power) + 0.1 * power) * brushScale
  const maxEndBlur = baseBlur + (0.8 + power * 2.2) * brushScale
  const totalDurationMs = 75 + power * 95
  const speedDecayPerFrame = 0.66
  let prevW = startW
  let prevBlur = baseBlur
  let prevAlpha = 0.92
  const animStart = performance.now()
  let lastFrameTime = animStart

  function step(now) {
    const elapsed = now - animStart
    const timeScale = Math.min(2, (now - lastFrameTime) / 16.67)
    lastFrameTime = now

    if (elapsed >= totalDurationMs || prevAlpha <= 0.04 || currSpeed * timeScale < 0.35) {
      inertiaAnimId = null
      return
    }

    const progress = Math.min(1, elapsed / totalDurationMs)
    const taperCurve = 1 - Math.pow(progress, 1.75)
    const nextW = minEndWidth + (startW - minEndWidth) * taperCurve
    const blurCurve = Math.pow(progress, 1.4)
    const nextBlur = BASE_BLUR + (maxEndBlur - BASE_BLUR) * blurCurve
    const nextAlpha = 0.92 * (1 - Math.pow(progress, 1.35))

    currAngle += currAngVel * timeScale
    const nextX = currX + Math.cos(currAngle) * currSpeed * timeScale
    const nextY = currY + Math.sin(currAngle) * currSpeed * timeScale
    currSpeed *= Math.pow(speedDecayPerFrame, timeScale)
    currAngVel *= Math.pow(0.85, timeScale)

    drawBrushSegment(
      { x: currX, y: currY },
      { x: nextX, y: nextY },
      prevW,
      nextW,
      prevBlur,
      nextBlur,
      prevAlpha,
      nextAlpha,
    )

    currX = nextX
    currY = nextY
    prevW = nextW
    prevBlur = nextBlur
    prevAlpha = nextAlpha
    inertiaAnimId = requestAnimationFrame(step)
  }

  inertiaAnimId = requestAnimationFrame(step)
}

function getPointFromEvent(event) {
  const canvas = canvasRef.value
  if (!canvas) return null

  const rect = canvas.getBoundingClientRect()

  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  }
}

function onPointerDown(event) {
  if (isDisabled.value || !ctx) return

  const pos = getPointFromEvent(event)
  if (!pos) return

  if (points.length > 0) clearCanvas()

  completionEmitted = false
  isCompleted.value = false
  isDrawing = true
  strokeStartTime = Date.now()
  hasInk.value = true

  const currentPoint = { x: pos.x, y: pos.y, t: 0 }

  points.push({ x: Math.round(pos.x), y: Math.round(pos.y), t: 0 })
  recentTrail.push(currentPoint)
  lastPoint = currentPoint
  lastWidth = maxWidth * 0.75
  drawBrushSegment(currentPoint, currentPoint, lastWidth, lastWidth, baseBlur, baseBlur, 1, 1)

  event.preventDefault?.()
}

function onPointerMove(event) {
  if (!isDrawing || !lastPoint || !ctx) return

  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return

  const pos = getPointFromEvent(event)
  if (!pos) return

  if (pos.x < 0 || pos.x > rect.width || pos.y < 0 || pos.y > rect.height) {
    stopDrawing()
    emitComplete()
    return
  }

  const now = Date.now() - strokeStartTime
  const currentPoint = { x: pos.x, y: pos.y, t: now }
  const dt = Math.max(1, currentPoint.t - lastPoint.t)
  const dist = Math.hypot(currentPoint.x - lastPoint.x, currentPoint.y - lastPoint.y)

  if (dist < 0.5) return

  const speed = dist / dt
  const normalizedSpeed = Math.min(1, speed / (1.4 * brushScale))
  const targetWidth = maxWidth - normalizedSpeed * (maxWidth - minWidth)
  const smoothedWidth = lastWidth * 0.7 + targetWidth * 0.3

  drawBrushSegment(lastPoint, currentPoint, lastWidth, smoothedWidth, baseBlur, baseBlur, 1, 1)
  points.push({ x: Math.round(pos.x), y: Math.round(pos.y), t: now })
  recentTrail.push(currentPoint)

  if (recentTrail.length > 4) recentTrail.shift()

  lastPoint = currentPoint
  lastWidth = smoothedWidth

  event.preventDefault?.()
}

function stopDrawing() {
  if (!isDrawing) return

  isDrawing = false

  const timeSinceLastMove = Date.now() - strokeStartTime - (lastPoint ? lastPoint.t : 0)
  if (timeSinceLastMove < 80) runExtrapolatedTail()
}

function emitComplete() {
  if (!hasInk.value || completionEmitted) return

  completionEmitted = true
  isCompleted.value = true
  emit('complete', { points: getPoints() })
}

function onPointerUp(event) {
  stopDrawing()
  emitComplete()
  event.preventDefault?.()
}

function onPointerLeave() {
  stopDrawing()
  emitComplete()
}

function onPointerCancel() {
  stopDrawing()
  emitComplete()
}

function getPoints() {
  return points.map((point) => ({ x: point.x, y: point.y, t: point.t }))
}

function reset(refreshSession = false) {
  clearCanvas()
  if (refreshSession) loadSession()
}

defineExpose({ getPoints, reset })

onMounted(() => {
  resizeCanvas()
  window.addEventListener('resize', onResize)
  loadSession()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  if (resizeTimer) clearTimeout(resizeTimer)
  if (inertiaAnimId) {
    cancelAnimationFrame(inertiaAnimId)
    inertiaAnimId = null
  }
})
</script>

<template>
  <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-5">
    <!-- Левая колонка: поле для рисования -->
    <div
      ref="boxRef"
      class="captcha-box"
      :class="{ 'has-ink': hasInk, 'is-completed': isCompleted, 'is-disabled': isDisabled }"
    >
      <div class="ghost-check" aria-hidden="true">
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M 22 52 L 42 74 L 80 26"
            stroke="#10b981"
            stroke-width="10"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
      <canvas
        ref="canvasRef"
        aria-label="Поле для рисования галочки"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @pointerleave="onPointerLeave"
      ></canvas>
    </div>

    <!-- Правая колонка: согласие и статусы капчи -->
    <div class="flex flex-col gap-2 min-w-0">
      <slot />

      <span v-if="isLoadingSession" class="text-[11px] font-medium text-slate-400">
        Загрузка капчи...
      </span>

      <div
        v-if="sessionError"
        class="p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs flex items-start justify-between gap-3"
      >
        <span>{{ sessionError }}</span>
        <button type="button" class="font-bold underline shrink-0" @click="loadSession">
          Повторить
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.captcha-box {
  position: relative;
  width: clamp(72px, 20vw, 100px);
  aspect-ratio: 1 / 1;
  border-radius: 14px;
  background: #f8fafc;
  border: 2px solid #cbd5e1;
  overflow: hidden;
  transition:
    border-color 0.2s,
    background 0.2s,
    box-shadow 0.2s;
  touch-action: none;
}

.captcha-box.is-disabled {
  opacity: 0.6;
}

.captcha-box.has-ink {
  border-color: #435368;
  background: #ffffff;
}

/* После отпускания указателя обводка окрашивается в цвет кисти. */
.captcha-box.is-completed {
  border-color: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15);
}

.ghost-check {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  pointer-events: none;
  opacity: 0.14;
  transition: opacity 0.2s;
}

.ghost-check svg {
  width: 92%;
  height: 92%;
}

.captcha-box.has-ink .ghost-check {
  opacity: 0;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
}
</style>
