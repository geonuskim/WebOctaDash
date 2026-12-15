<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { DASH_MAX_CHARGES, DIRS_8 } from '../game/constants.js'

const props = defineProps({
  playerColor: { type: String, default: '#38BDF8' },
  playerHighlight: { type: String, default: '#BAE6FD' },
  dashCharges: { type: Number, default: 2 },
  isPlaying: { type: Boolean, default: false },
  docked: { type: Boolean, default: false },
})

const emit = defineEmits(['move', 'dash', 'back-dash'])

const JOYSTICK_MAX_R = 44
const JOYSTICK_DEADZONE = 0.14

const baseEl = ref(null)
const activePointerId = ref(null)
const knobX = ref(0)
const knobY = ref(0)
const isJoystickActive = ref(false)
const activeDirIdx = ref(-1)

const dashPressed = ref(false)
const backPressed = ref(false)

const charge1 = computed(() => Math.max(0, Math.min(1, props.dashCharges)))
const charge2 = computed(() => Math.max(0, Math.min(1, props.dashCharges - 1)))
const canDash = computed(() => props.dashCharges >= 1.0)
const chargeCount = computed(() => Math.floor(props.dashCharges))

// SVG arc helper for the 2-charge ring around DASH button
const RING_R = 43
const RING_C = 2 * Math.PI * RING_R
const HALF_ARC = RING_C * 0.44 // leave small gaps between the 2 segments

const seg1DashArray = computed(() => `${HALF_ARC * charge1.value} ${RING_C}`)
const seg2DashArray = computed(() => `${HALF_ARC * charge2.value} ${RING_C}`)

function updateJoystickFromClient(clientX, clientY) {
  if (!baseEl.value) return
  const rect = baseEl.value.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const dx = clientX - cx
  const dy = clientY - cy
  const dist = Math.hypot(dx, dy)

  const clampedDist = Math.min(dist, JOYSTICK_MAX_R)
  const angle = Math.atan2(dy, dx)

  if (dist < 1e-3) {
    knobX.value = 0
    knobY.value = 0
  } else {
    knobX.value = Math.cos(angle) * clampedDist
    knobY.value = Math.sin(angle) * clampedDist
  }

  if (dist < JOYSTICK_MAX_R * JOYSTICK_DEADZONE) {
    activeDirIdx.value = -1
    emit('move', 0, 0)
    return
  }

  const nx = dx / dist
  const ny = dy / dist
  // Determine nearest 8-dir index for visual highlight
  let bestIdx = 0
  let bestDot = -Infinity
  for (let i = 0; i < DIRS_8.length; i++) {
    const dot = nx * DIRS_8[i][0] + ny * DIRS_8[i][1]
    if (dot > bestDot) {
      bestDot = dot
      bestIdx = i
    }
  }
  activeDirIdx.value = bestIdx
  emit('move', nx, ny)
}

function onJoystickDown(e) {
  if (activePointerId.value !== null) return
  e.preventDefault()
  e.stopPropagation()
  activePointerId.value = e.pointerId
  isJoystickActive.value = true
  try {
    e.currentTarget.setPointerCapture(e.pointerId)
  } catch {
    // ignore
  }
  updateJoystickFromClient(e.clientX, e.clientY)
}

function onJoystickMove(e) {
  if (e.pointerId !== activePointerId.value) return
  e.preventDefault()
  updateJoystickFromClient(e.clientX, e.clientY)
}

function releaseJoystick(e) {
  if (e && e.pointerId !== activePointerId.value) return
  activePointerId.value = null
  isJoystickActive.value = false
  knobX.value = 0
  knobY.value = 0
  activeDirIdx.value = -1
  emit('move', 0, 0)
}

function onDashDown(e) {
  e.preventDefault()
  e.stopPropagation()
  dashPressed.value = true
  emit('dash')
  if (navigator.vibrate) {
    try {
      navigator.vibrate(14)
    } catch {
      // ignore
    }
  }
}

function onDashUp() {
  dashPressed.value = false
}

function onBackDashDown(e) {
  e.preventDefault()
  e.stopPropagation()
  backPressed.value = true
  emit('back-dash')
  if (navigator.vibrate) {
    try {
      navigator.vibrate(14)
    } catch {
      // ignore
    }
  }
}

function onBackDashUp() {
  backPressed.value = false
}

onBeforeUnmount(() => {
  emit('move', 0, 0)
})
</script>

<template>
  <div
    class="mobile-controls"
    :class="{
      'is-docked': docked,
      'is-floating': !docked,
      'is-dimmed': !isPlaying,
    }"
    :style="{
      '--p-color': playerColor,
      '--p-hi': playerHighlight,
    }"
  >
    <!-- 왼쪽 가상 조이스틱 -->
    <div class="control-side left-side">
      <div
        ref="baseEl"
        class="joystick-zone"
        :class="{ active: isJoystickActive }"
        @pointerdown="onJoystickDown"
        @pointermove="onJoystickMove"
        @pointerup="releaseJoystick"
        @pointercancel="releaseJoystick"
        @lostpointercapture="releaseJoystick"
      >
        <div class="joystick-base">
          <!-- 8방향 가이드 도트 -->
          <span
            v-for="(dir, idx) in DIRS_8"
            :key="idx"
            class="dir-dot"
            :class="{ lit: activeDirIdx === idx }"
            :style="{
              transform: `translate(${dir[0] * 50}px, ${dir[1] * 50}px)`,
            }"
          />
          <div class="joystick-cross-h" />
          <div class="joystick-cross-v" />

          <!-- 조이스틱 노브 (정팔각형) -->
          <div
            class="joystick-knob"
            :class="{ active: isJoystickActive }"
            :style="{
              transform: `translate(${knobX}px, ${knobY}px)`,
            }"
          >
            <div class="joystick-knob-core" />
          </div>
        </div>
        <span class="control-caption">MOVE</span>
      </div>
    </div>

    <!-- 오른쪽 대쉬 + 180° 백대쉬 버튼 -->
    <div class="control-side right-side">
      <div class="action-cluster">
        <!-- 보조 180° 백대쉬 버튼 -->
        <button
          type="button"
          class="back-dash-btn"
          :class="{ pressed: backPressed, ready: canDash }"
          aria-label="180도 뒤쪽 백대쉬"
          @pointerdown="onBackDashDown"
          @pointerup="onBackDashUp"
          @pointerleave="onBackDashUp"
          @pointercancel="onBackDashUp"
        >
          <span class="back-icon">↺</span>
          <span class="back-label">BACK</span>
        </button>

        <!-- 메인 8방향 대쉬 버튼 -->
        <button
          type="button"
          class="dash-btn"
          :class="{ pressed: dashPressed, ready: canDash }"
          aria-label="대쉬"
          @pointerdown="onDashDown"
          @pointerup="onDashUp"
          @pointerleave="onDashUp"
          @pointercancel="onDashUp"
        >
          <!-- 2칸 충전 링 -->
          <svg class="dash-ring" viewBox="0 0 100 100" aria-hidden="true">
            <!-- 배경 트랙 -->
            <circle cx="50" cy="50" :r="RING_R" class="ring-track" />
            <!-- 1번 차지 아크 (오른쪽 반원) -->
            <circle
              cx="50"
              cy="50"
              :r="RING_R"
              class="ring-fill"
              :style="{
                stroke: charge1 >= 1 ? playerColor : playerHighlight,
                opacity: charge1 >= 1 ? 1 : 0.55,
                strokeDasharray: seg1DashArray,
                transform: 'rotate(-80deg)',
              }"
            />
            <!-- 2번 차지 아크 (왼쪽 반원) -->
            <circle
              cx="50"
              cy="50"
              :r="RING_R"
              class="ring-fill"
              :style="{
                stroke: charge2 >= 1 ? playerColor : playerHighlight,
                opacity: charge2 >= 1 ? 1 : 0.55,
                strokeDasharray: seg2DashArray,
                transform: 'rotate(100deg)',
              }"
            />
          </svg>
          <div class="dash-inner">
            <span class="dash-title">DASH</span>
            <span class="dash-charges">{{ chargeCount }}/{{ DASH_MAX_CHARGES }}</span>
          </div>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mobile-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  transition: opacity 0.18s ease;
}

/* 세로 모드: 캔버스 하단 전용 네온 컨트롤 덱 */
.mobile-controls.is-docked {
  flex: 1 1 auto;
  min-height: 158px;
  max-height: 230px;
  padding: 10px 22px calc(12px + env(safe-area-inset-bottom, 0px));
  background: linear-gradient(180deg, #0D1326 0%, #090D1A 100%);
  border-top: 2px solid #2D3B6B;
}

/* 가로 모드 / 데스크톱 오버레이: 양 하단 플로팅 */
.mobile-controls.is-floating {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 0 26px calc(18px + env(safe-area-inset-bottom, 0px));
  pointer-events: none;
}

.mobile-controls.is-floating .control-side {
  pointer-events: auto;
}

.mobile-controls.is-floating.is-dimmed {
  opacity: 0.18;
}

.mobile-controls.is-floating.is-dimmed .control-side {
  pointer-events: none;
}

.mobile-controls.is-docked.is-dimmed {
  opacity: 0.42;
}

.control-side {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 왼쪽 조이스틱 */
.joystick-zone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 10px;
  cursor: pointer;
  touch-action: none;
}

.joystick-base {
  position: relative;
  width: 126px;
  height: 126px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(20, 27, 51, 0.72) 0%, rgba(11, 15, 30, 0.86) 100%);
  border: 2px solid rgba(56, 189, 248, 0.35);
  border-color: color-mix(in srgb, var(--p-color) 42%, #2D3B6B);
  box-shadow:
    inset 0 0 18px rgba(11, 15, 30, 0.8),
    0 0 16px color-mix(in srgb, var(--p-color) 18%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}

.joystick-zone.active .joystick-base {
  border-color: var(--p-color);
  box-shadow:
    inset 0 0 20px rgba(11, 15, 30, 0.8),
    0 0 22px color-mix(in srgb, var(--p-color) 42%, transparent);
}

.joystick-cross-h,
.joystick-cross-v {
  position: absolute;
  background: rgba(148, 163, 184, 0.14);
  pointer-events: none;
}

.joystick-cross-h {
  width: 78px;
  height: 1px;
}

.joystick-cross-v {
  width: 1px;
  height: 78px;
}

.dir-dot {
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #334155;
  pointer-events: none;
  transition: background-color 0.08s ease, box-shadow 0.08s ease;
}

.dir-dot.lit {
  background: var(--p-hi);
  box-shadow: 0 0 8px var(--p-color);
}

.joystick-knob {
  position: relative;
  width: 50px;
  height: 50px;
  clip-path: polygon(
    30% 0%,
    70% 0%,
    100% 30%,
    100% 70%,
    70% 100%,
    30% 100%,
    0% 70%,
    0% 30%
  );
  background: var(--p-color);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 14px color-mix(in srgb, var(--p-color) 55%, transparent);
  will-change: transform;
  pointer-events: none;
}

.joystick-knob.active {
  filter: brightness(1.12);
}

.joystick-knob-core {
  width: 24px;
  height: 24px;
  clip-path: polygon(
    30% 0%,
    70% 0%,
    100% 30%,
    100% 70%,
    70% 100%,
    30% 100%,
    0% 70%,
    0% 30%
  );
  background: var(--p-hi);
  opacity: 0.85;
}

.control-caption {
  margin-top: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748B;
}

/* 오른쪽 대쉬 클러스터 */
.action-cluster {
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: 14px;
  padding: 6px;
}

/* 메인 DASH 버튼 */
.dash-btn {
  position: relative;
  width: 104px;
  height: 104px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(20, 27, 51, 0.92) 0%, rgba(11, 15, 30, 0.95) 100%);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  outline: none;
  transition: transform 0.07s ease, box-shadow 0.12s ease, opacity 0.12s ease;
  box-shadow: 0 0 16px rgba(11, 15, 30, 0.75);
}

.dash-btn.ready {
  box-shadow: 0 0 22px color-mix(in srgb, var(--p-color) 38%, transparent);
}

.dash-btn:not(.ready) {
  opacity: 0.6;
}

.dash-btn.pressed {
  transform: scale(0.91);
  box-shadow: 0 0 30px color-mix(in srgb, var(--p-color) 75%, transparent);
}

.dash-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.ring-track {
  fill: none;
  stroke: #1E293B;
  stroke-width: 6;
}

.ring-fill {
  fill: none;
  stroke-width: 6;
  stroke-linecap: round;
  transform-origin: 50px 50px;
  transition: stroke-dasharray 0.06s linear;
}

.dash-inner {
  width: 72px;
  height: 72px;
  clip-path: polygon(
    30% 0%,
    70% 0%,
    100% 30%,
    100% 70%,
    70% 100%,
    30% 100%,
    0% 70%,
    0% 30%
  );
  background: color-mix(in srgb, var(--p-color) 26%, #141B33);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.dash-btn.ready .dash-inner {
  background: color-mix(in srgb, var(--p-color) 85%, #0B0F1E);
}

.dash-title {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.06em;
  color: #0B0F1E;
}

.dash-btn:not(.ready) .dash-title {
  color: #94A3B8;
}

.dash-charges {
  font-size: 11px;
  font-weight: 800;
  color: rgba(11, 15, 30, 0.85);
  margin-top: 1px;
}

.dash-btn:not(.ready) .dash-charges {
  color: #64748B;
}

/* 180° BACK DASH 보조 버튼 */
.back-dash-btn {
  width: 60px;
  height: 60px;
  margin-bottom: 6px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid rgba(232, 121, 249, 0.6);
  background: radial-gradient(circle, rgba(59, 17, 74, 0.82) 0%, rgba(17, 24, 48, 0.92) 100%);
  color: #F5D0FE;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  touch-action: none;
  outline: none;
  box-shadow: 0 0 14px rgba(232, 121, 249, 0.28);
  transition: transform 0.07s ease, box-shadow 0.12s ease, opacity 0.12s ease;
}

.back-dash-btn:not(.ready) {
  opacity: 0.45;
}

.back-dash-btn.pressed {
  transform: scale(0.9);
  border-color: #F0ABFC;
  box-shadow: 0 0 22px rgba(232, 121, 249, 0.72);
}

.back-icon {
  font-size: 16px;
  line-height: 1;
  font-weight: 900;
  color: #E879F9;
}

.back-label {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.06em;
  margin-top: 2px;
  color: #F5D0FE;
}

@media (max-width: 420px) {
  .mobile-controls.is-docked {
    padding: 8px 14px calc(10px + env(safe-area-inset-bottom, 0px));
    min-height: 146px;
  }

  .joystick-base {
    width: 112px;
    height: 112px;
  }

  .dash-btn {
    width: 94px;
    height: 94px;
  }

  .dash-inner {
    width: 64px;
    height: 64px;
  }

  .back-dash-btn {
    width: 54px;
    height: 54px;
  }
}
</style>
