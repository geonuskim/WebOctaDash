// ============================================================
// 화면 및 기본 게임 설정 (dash.py 100% 동일)
// ============================================================
export const CANVAS_WIDTH = 880
export const CANVAS_HEIGHT = 680
export const HUD_HEIGHT = 60
export const ARENA_MARGIN = 18
export const ARENA_LEFT = ARENA_MARGIN
export const ARENA_TOP = HUD_HEIGHT + 12
export const ARENA_RIGHT = CANVAS_WIDTH - ARENA_MARGIN
export const ARENA_BOTTOM = CANVAS_HEIGHT - ARENA_MARGIN
export const ARENA_W = ARENA_RIGHT - ARENA_LEFT
export const ARENA_H = ARENA_BOTTOM - ARENA_TOP
export const ARENA_CX = (ARENA_LEFT + ARENA_RIGHT) / 2
export const ARENA_CY = (ARENA_TOP + ARENA_BOTTOM) / 2

// 플레이어 (정팔각형) 설정
export const PLAYER_VISUAL_R = 20.0
export const PLAYER_HIT_R = 13.0
export const PLAYER_MOVE_SPEED = 245.0       // px/sec
export const DASH_SPEED = 780.0              // px/sec
export const DASH_DURATION = 0.165           // 대쉬 지속 시간 (초)
export const DASH_INVULN_EXTRA = 0.045       // 대쉬 종료 직후 짧은 유예 무적
export const DASH_MAX_CHARGES = 2
export const DASH_RECHARGE_TIME = 0.82       // 1회 충전 시간 (초)
export const DASH_COOLDOWN = 0.13            // 연속 대쉬 최소 간격 (초)
export const POST_HIT_INVULN = 1.15          // 피격 후 무적 시간

// 다크 네온 UI 테마
export const BG_COLOR = '#0B0F1E'
export const ARENA_BG_COLOR = '#10162B'
export const HUD_BG_COLOR = '#141B33'
export const GRID_COLOR = '#1A2342'
export const BORDER_COLOR = '#2D3B6B'
export const TEXT_COLOR = '#F8FAFC'
export const SUBTEXT_COLOR = '#94A3B8'
export const DANGER_COLOR = '#FB7185'
export const GOLD_COLOR = '#FACC15'
export const SAFE_COLOR = '#4ADE80'
export const CYAN_COLOR = '#38BDF8'

// 기본 제공 플레이어 색상 프리셋
export const COLOR_PRESETS = [
  ['네온 스카이', '#38BDF8'],
  ['일렉트릭 핑크', '#F43F5E'],
  ['에메랄드 민트', '#34D399'],
  ['솔라 골드', '#FACC15'],
  ['네온 바이올렛', '#A855F7'],
  ['코랄 오렌지', '#FB923C'],
  ['사이버 시안', '#22D3EE'],
  ['라임 펄스', '#A3E635'],
  ['루비 크림슨', '#EF4444'],
  ['퓨어 화이트', '#F8FAFC'],
]

// 8방향 벡터 (시계 방향: N, NE, E, SE, S, SW, W, NW)
export const SQRT2_INV = 1.0 / Math.SQRT2
export const DIRS_8 = [
  [0.0, -1.0],
  [SQRT2_INV, -SQRT2_INV],
  [1.0, 0.0],
  [SQRT2_INV, SQRT2_INV],
  [0.0, 1.0],
  [-SQRT2_INV, SQRT2_INV],
  [-1.0, 0.0],
  [-SQRT2_INV, -SQRT2_INV],
]

// 장애물 도감 데이터 (키, 이름, 대표색, 간략 설명)
export const OBSTACLE_INFO = [
  ['octa_laser', '8방향 레이저', '#F43F5E', '+ / × 예고 후 레이저'],
  ['boomerang', '추격 부메랑', '#FB923C', '정지 후 역방향 귀환'],
  ['pulse_ring', '수축/팽창 파동', '#22D3EE', '원형 파동 · 대쉬 돌파'],
  ['rear_portal', '후방 기습 포털', '#E879F9', '등 뒤에서 기습 창 발사'],
  ['splitter_orb', '분열 노바 폭탄', '#FACC15', '폭발 후 8방향 탄막'],
  ['pincer_gate', '협공 쇄도 벽', '#F97316', '양쪽 벽 · 틈새로 통과'],
  ['vortex', '중력 와류', '#8B5CF6', '흡인 · 반대 대쉬 탈출'],
  ['clock_beam', '회전 시계 빔', '#EC4899', '회전 빔 · 역방향 돌파'],
  ['chaser_drone', '돌진 추적기', '#EF4444', '락온 후 고속 돌진'],
  ['octagon_trap', '팔각 지뢰진', '#10B981', '포위 · SAFE 칸 진입'],
  ['homing_missile', '빠른 유도탄', '#FF3B6B', '추적 유도 · 꺾어 회피'],
  ['spin_laser_4', '회전 4방향 레이저', '#FF2E93', '회전 십자(+) 레이저'],
  ['spin_laser_8', '회전 8방향 레이저', '#D946EF', '회전 8갈래 레이저'],
  ['touch_orb', '2초 터치 오브', '#2DD4BF', '2초 내 직접 닿아 해제'],
  ['mega_nova', '16방향 메가 노바', '#F59E0B', '폭발 후 16방향 탄막'],
]

export const OBSTACLE_META = Object.fromEntries(
  OBSTACLE_INFO.map(([k, name, color, desc]) => [k, { name, color, desc }])
)

export const HARD_EXTRA_TYPES = [
  'homing_missile',
  'spin_laser_4',
  'spin_laser_8',
  'touch_orb',
  'mega_nova',
]

// KeyboardEvent.code 기반 매핑 (한글 IME 상태에서도 100% 동작)
export const CODE_MAP = {
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyQ: 'q',
  KeyE: 'e',
  KeyZ: 'z',
  KeyX: 'x',
  KeyF: 'f',
  KeyP: 'p',
  KeyR: 'r',
  KeyC: 'c',
  KeyG: 'g',
  KeyM: 'm',
  Space: 'space',
  Enter: 'return',
  NumpadEnter: 'return',
  Escape: 'escape',
  ArrowLeft: 'left',
  ArrowUp: 'up',
  ArrowRight: 'right',
  ArrowDown: 'down',
  ShiftLeft: 'shift',
  ShiftRight: 'shift',
  ControlLeft: 'ctrl',
  ControlRight: 'ctrl',
  F11: 'f11',
  Numpad1: 'kp_1',
  Numpad2: 'kp_2',
  Numpad3: 'kp_3',
  Numpad4: 'kp_4',
  Numpad6: 'kp_6',
  Numpad7: 'kp_7',
  Numpad8: 'kp_8',
  Numpad9: 'kp_9',
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Digit5: '5',
  Digit6: '6',
  Digit7: '7',
  Digit8: '8',
  Digit9: '9',
  Digit0: '0',
}

export const NUMPAD_DASH_DIRS = {
  kp_8: [0.0, -1.0],
  kp_9: [SQRT2_INV, -SQRT2_INV],
  kp_6: [1.0, 0.0],
  kp_3: [SQRT2_INV, SQRT2_INV],
  kp_2: [0.0, 1.0],
  kp_1: [-SQRT2_INV, SQRT2_INV],
  kp_4: [-1.0, 0.0],
  kp_7: [-SQRT2_INV, -SQRT2_INV],
}

export const QUICK_DIAG_DASH_DIRS = {
  q: [-SQRT2_INV, -SQRT2_INV], // ↖
  e: [SQRT2_INV, -SQRT2_INV],  // ↗
  z: [-SQRT2_INV, SQRT2_INV],  // ↙
  x: [SQRT2_INV, SQRT2_INV],   // ↘
}

// ============================================================
// 색상 및 수학 유틸리티
// ============================================================
export function clamp(val, lo, hi) {
  return val < lo ? lo : val > hi ? hi : val
}

export function hexToRgb(hexColor) {
  const h = (hexColor || '').replace(/^#/, '')
  if (h.length !== 6) return [56, 189, 248]
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

export function rgbToHex(r, g, b) {
  const toHex = (v) => Math.trunc(clamp(v, 0, 255)).toString(16).padStart(2, '0').toUpperCase()
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function blendHex(fgHex, bgHex, alpha) {
  const a = clamp(alpha, 0.0, 1.0)
  const [fr, fg, fb] = hexToRgb(fgHex)
  const [br, bg, bb] = hexToRgb(bgHex)
  return rgbToHex(
    Math.round(br + (fr - br) * a),
    Math.round(bg + (fg - bg) * a),
    Math.round(bb + (fb - bb) * a)
  )
}

export function lightenHex(hexColor, amount = 0.45) {
  return blendHex('#FFFFFF', hexColor, amount)
}

export function darkenHex(hexColor, amount = 0.45) {
  return blendHex('#000000', hexColor, amount)
}

export function normalize(dx, dy) {
  const length = Math.hypot(dx, dy)
  if (length < 1e-6) return [0.0, 0.0]
  return [dx / length, dy / length]
}

export function snapTo8Dir(dx, dy) {
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
    return [0.0, -1.0]
  }
  const angle = Math.atan2(dy, dx)
  const idx = ((Math.round(angle / (Math.PI / 4.0)) % 8) + 8) % 8
  const rad = idx * (Math.PI / 4.0)
  return [Math.cos(rad), Math.sin(rad)]
}

export function regularPolygonPoints(cx, cy, radius, sides = 8, rotation = Math.PI / 8.0) {
  const pts = []
  const step = (2.0 * Math.PI) / sides
  for (let i = 0; i < sides; i++) {
    const ang = rotation + i * step
    pts.push([cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius])
  }
  return pts
}

export function distPointToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1
  const vy = y2 - y1
  const wx = px - x1
  const wy = py - y1
  const lenSq = vx * vx + vy * vy
  if (lenSq < 1e-6) {
    return Math.hypot(px - x1, py - y1)
  }
  const t = clamp((wx * vx + wy * vy) / lenSq, 0.0, 1.0)
  const projX = x1 + t * vx
  const projY = y1 + t * vy
  return Math.hypot(px - projX, py - projY)
}

export function randUniform(lo, hi) {
  return lo + Math.random() * (hi - lo)
}

export function randInt(lo, hi) {
  return Math.floor(Math.random() * (hi - lo + 1)) + lo
}

export function randChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}
