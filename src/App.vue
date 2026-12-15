<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import MobileControls from './components/MobileControls.vue'
import OctaDashCanvas from './components/OctaDashCanvas.vue'

const gameRef = ref(null)

const hud = reactive({
  state: 'title',
  playerColor: '#38BDF8',
  playerHighlight: '#BAE6FD',
  dashCharges: 2,
})

const viewport = reactive({
  width: window.innerWidth,
  height: window.innerHeight,
})

const isTouchDevice = ref(false)
// null = auto (show on touch/mobile), true = force on, false = force off
const touchOverride = ref(null)

const showMobileControls = computed(() => {
  if (touchOverride.value !== null) return touchOverride.value
  return isTouchDevice.value || viewport.width <= 900
})

// Portrait mobile layout docks the joystick/dash bar cleanly below the canvas
const isDockedLayout = computed(() => {
  return showMobileControls.value && viewport.height > viewport.width * 1.05
})

function detectEnvironment() {
  viewport.width = window.innerWidth
  viewport.height = window.innerHeight
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  if (coarse || hasTouch) {
    isTouchDevice.value = true
  }
}

function onFirstTouch() {
  if (!isTouchDevice.value) {
    isTouchDevice.value = true
  }
}

function toggleMobileControls() {
  touchOverride.value = !showMobileControls.value
}

function handleHudSync(payload) {
  hud.state = payload.state
  hud.playerColor = payload.playerColor
  hud.playerHighlight = payload.playerHighlight
  hud.dashCharges = payload.dashCharges
}

function handleMove(dx, dy) {
  if (gameRef.value) gameRef.value.setJoystickVector(dx, dy)
}

function handleDash() {
  if (gameRef.value) gameRef.value.triggerMobileDash()
}

function handleBackDash() {
  if (gameRef.value) gameRef.value.triggerMobileBackDash()
}

watch([showMobileControls, isDockedLayout], async () => {
  await nextTick()
  if (gameRef.value) gameRef.value.updateCanvasSize()
})

onMounted(() => {
  detectEnvironment()
  window.addEventListener('resize', detectEnvironment)
  window.addEventListener('orientationchange', detectEnvironment)
  window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', detectEnvironment)
  window.removeEventListener('orientationchange', detectEnvironment)
})
</script>

<template>
  <main class="app-shell" :class="{ 'docked-mode': isDockedLayout }">
    <!-- 모바일/데스크톱 터치 컨트롤 수동 ON/OFF 토글 -->
    <button
      type="button"
      class="pad-toggle-btn"
      :style="{ '--p-color': hud.playerColor }"
      :title="showMobileControls ? '모바일 터치 패드 숨기기' : '모바일 터치 패드 표시'"
      @click="toggleMobileControls"
    >
      {{ showMobileControls ? '🎮 패드 ON' : '🎮 패드 OFF' }}
    </button>

    <div class="stage-container">
      <OctaDashCanvas ref="gameRef" @hud-sync="handleHudSync" />
    </div>

    <MobileControls
      v-if="showMobileControls"
      :player-color="hud.playerColor"
      :player-highlight="hud.playerHighlight"
      :dash-charges="hud.dashCharges"
      :is-playing="hud.state === 'playing'"
      :docked="isDockedLayout"
      @move="handleMove"
      @dash="handleDash"
      @back-dash="handleBackDash"
    />
  </main>
</template>

<style scoped>
.app-shell {
  position: relative;
  width: 100vw;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background-color: #0B0F1E;
  overflow: hidden;
}

.stage-container {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.app-shell.docked-mode .stage-container {
  flex: 1 1 65%;
  padding-top: env(safe-area-inset-top, 0px);
}

.pad-toggle-btn {
  position: fixed;
  left: 10px;
  bottom: 10px;
  z-index: 30;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid #334155;
  background: rgba(20, 27, 51, 0.82);
  color: #CBD5E1;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  backdrop-filter: blur(4px);
  transition: border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
  opacity: 0.72;
}

.pad-toggle-btn:hover {
  opacity: 1;
  border-color: var(--p-color);
  color: #F8FAFC;
}

/* 세로 도킹 모드에서는 상단이나 조이스틱과 안 겹치는 중앙 하단에 배치 */
.app-shell.docked-mode .pad-toggle-btn {
  left: 50%;
  transform: translateX(-50%);
  bottom: 8px;
  font-size: 10px;
  padding: 4px 9px;
}

/* 가로 플로팅 모드에서 왼쪽 조이스틱과 겹치지 않게 상단 중앙 하단 대신 하단 중앙으로 이동 */
.app-shell:not(.docked-mode) .pad-toggle-btn {
  left: 50%;
  transform: translateX(-50%);
  bottom: 10px;
}
</style>
