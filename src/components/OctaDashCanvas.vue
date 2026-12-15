<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { CANVAS_HEIGHT, CANVAS_WIDTH, CODE_MAP } from '../game/constants.js'
import { OctaDashEngine } from '../game/engine.js'
import { renderGame } from '../game/renderer.js'

const emit = defineEmits(['hud-sync'])

const canvasEl = ref(null)
const wrapperEl = ref(null)
const colorInputEl = ref(null)

const displaySize = reactive({
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  scale: 1,
})

let engine = null
let rafId = null
let lastTs = 0
let resizeObserver = null

function updateCanvasSize() {
  const wrap = wrapperEl.value
  const canvas = canvasEl.value
  if (!wrap || !canvas) return

  const availW = wrap.clientWidth
  const availH = wrap.clientHeight
  if (availW < 40 || availH < 40) return

  const scale = Math.min(availW / CANVAS_WIDTH, availH / CANVAS_HEIGHT)
  const dispW = Math.max(1, Math.floor(CANVAS_WIDTH * scale))
  const dispH = Math.max(1, Math.floor(CANVAS_HEIGHT * scale))

  displaySize.width = dispW
  displaySize.height = dispH
  displaySize.scale = scale

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const targetW = Math.round(dispW * dpr)
  const targetH = Math.round(dispH * dpr)

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
}

function syncHudToParent() {
  if (!engine) return
  emit('hud-sync', {
    state: engine.state,
    playerColor: engine.playerColor,
    playerHighlight: engine.playerHighlight,
    dashCharges: engine.dashCharges,
  })
}

function frameLoop(ts) {
  if (!lastTs) lastTs = ts
  const dt = (ts - lastTs) / 1000
  lastTs = ts

  if (engine && canvasEl.value) {
    engine.tick(dt)
    const ctx = canvasEl.value.getContext('2d')
    if (ctx) {
      const dpr = canvasEl.value.width / Math.max(1, displaySize.width)
      const totalScale = displaySize.scale * dpr
      ctx.setTransform(totalScale, 0, 0, totalScale, 0, 0)
      renderGame(ctx, engine)
    }
    syncHudToParent()
  }

  rafId = requestAnimationFrame(frameLoop)
}

function normalizeKeyboardEvent(e) {
  if (CODE_MAP[e.code]) return CODE_MAP[e.code]
  const k = (e.key || '').toLowerCase()
  if (k === ' ') return 'space'
  if (k === 'enter') return 'return'
  if (k === 'escape') return 'escape'
  if (k === 'arrowleft') return 'left'
  if (k === 'arrowright') return 'right'
  if (k === 'arrowup') return 'up'
  if (k === 'arrowdown') return 'down'
  if (k === 'shift') return 'shift'
  if (k === 'control') return 'ctrl'
  return k
}

function onKeyDown(e) {
  if (!engine) return
  if (e.altKey && e.code === 'Enter') {
    e.preventDefault()
    toggleBrowserFullscreen()
    return
  }
  const key = normalizeKeyboardEvent(e)
  if (
    ['space', 'up', 'down', 'left', 'right', 'f11'].includes(key) ||
    (e.code && e.code.startsWith('Numpad'))
  ) {
    e.preventDefault()
  }
  engine.onKeyPress(key)
}

function onKeyUp(e) {
  if (!engine) return
  const key = normalizeKeyboardEvent(e)
  engine.onKeyRelease(key)
}

function onWindowBlur() {
  if (engine) engine.onFocusOut()
}

function onCanvasPointerDown(e) {
  if (!engine || !canvasEl.value) return
  const rect = canvasEl.value.getBoundingClientRect()
  const mx = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH
  const my = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT
  engine.onCanvasClick(mx, my)
}

function onColorInputChange(e) {
  if (!engine) return
  const hex = e.target.value
  if (hex) {
    engine.setPlayerColor(hex, null)
  }
}

async function toggleBrowserFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
    } else {
      await document.exitFullscreen()
    }
  } catch {
    // Fullscreen may be unsupported on iOS Safari
  }
}

function onFullscreenChange() {
  if (engine) {
    engine.isFullscreen = Boolean(document.fullscreenElement)
  }
  requestAnimationFrame(updateCanvasSize)
}

// Public methods exposed to parent App.vue for MobileControls
function setJoystickVector(dx, dy) {
  if (engine) engine.setJoystickVector(dx, dy)
}

function triggerMobileDash() {
  if (engine) engine.triggerMobileDash()
}

function triggerMobileBackDash() {
  if (engine) engine.triggerMobileBackDash()
}

defineExpose({
  setJoystickVector,
  triggerMobileDash,
  triggerMobileBackDash,
  updateCanvasSize,
})

onMounted(() => {
  engine = new OctaDashEngine({
    onRequestColorPicker: (currentHex) => {
      if (colorInputEl.value) {
        colorInputEl.value.value = currentHex
        colorInputEl.value.click()
      }
    },
    onToggleFullscreen: () => {
      toggleBrowserFullscreen()
    },
  })

  updateCanvasSize()

  resizeObserver = new ResizeObserver(() => {
    updateCanvasSize()
  })
  if (wrapperEl.value) {
    resizeObserver.observe(wrapperEl.value)
  }

  window.addEventListener('keydown', onKeyDown, { passive: false })
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onWindowBlur)
  window.addEventListener('resize', updateCanvasSize)
  document.addEventListener('fullscreenchange', onFullscreenChange)

  lastTs = 0
  rafId = requestAnimationFrame(frameLoop)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  if (resizeObserver) resizeObserver.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onWindowBlur)
  window.removeEventListener('resize', updateCanvasSize)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
})
</script>

<template>
  <div ref="wrapperEl" class="canvas-stage">
    <canvas
      ref="canvasEl"
      class="game-canvas"
      :style="{
        width: `${displaySize.width}px`,
        height: `${displaySize.height}px`,
      }"
      @pointerdown="onCanvasPointerDown"
    />
    <!-- 네이티브 커스텀 색상 선택기 -->
    <input
      ref="colorInputEl"
      type="color"
      class="hidden-color-input"
      aria-label="플레이어 정팔각형 색상 선택"
      @input="onColorInputChange"
      @change="onColorInputChange"
    />
  </div>
</template>

<style scoped>
.canvas-stage {
  position: relative;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background-color: #0B0F1E;
}

.game-canvas {
  display: block;
  touch-action: none;
  cursor: pointer;
  image-rendering: auto;
}

.hidden-color-input {
  position: fixed;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
</style>
