import {
  ARENA_BG_COLOR,
  ARENA_BOTTOM,
  ARENA_CX,
  ARENA_CY,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  COLOR_PRESETS,
  CYAN_COLOR,
  DANGER_COLOR,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_INVULN_EXTRA,
  DASH_MAX_CHARGES,
  DASH_RECHARGE_TIME,
  DASH_SPEED,
  DIRS_8,
  GOLD_COLOR,
  HARD_EXTRA_TYPES,
  NUMPAD_DASH_DIRS,
  OBSTACLE_INFO,
  OBSTACLE_META,
  PLAYER_HIT_R,
  PLAYER_MOVE_SPEED,
  PLAYER_VISUAL_R,
  POST_HIT_INVULN,
  QUICK_DIAG_DASH_DIRS,
  SAFE_COLOR,
  SUBTEXT_COLOR,
  blendHex,
  clamp,
  darkenHex,
  distPointToSegment,
  lightenHex,
  normalize,
  randChoice,
  randInt,
  randUniform,
  snapTo8Dir,
} from './constants.js'

const STORAGE_HIGH_SCORE_KEY = 'octa_dash_high_score_v1'

export class OctaDashEngine {
  constructor(callbacks = {}) {
    this.onRequestColorPicker = callbacks.onRequestColorPicker || (() => {})
    this.onToggleFullscreen = callbacks.onToggleFullscreen || (() => {})

    this.isFullscreen = false

    // 플레이어 색상
    this.playerColor = COLOR_PRESETS[0][1]
    this.playerColorName = COLOR_PRESETS[0][0]
    this.playerHighlight = ''
    this.playerCore = ''
    this.playerDark = ''
    this.playerGlow = ''
    this._updatePlayerPalette()

    // 게임 모드: "classic", "hard", "all", "hardcore"
    this.gameMode = 'classic'

    // 게임 상태: "title", "playing", "paused", "guide", "game_over"
    this.state = 'title'
    this.prevStateBeforeGuide = 'title'

    // 키보드 & 모바일 조이스틱 입력
    this.keysHeld = new Set()
    this.joystickDir = [0.0, 0.0]

    // 통계 / 기록
    this.highScore = 0
    try {
      const saved = localStorage.getItem(STORAGE_HIGH_SCORE_KEY)
      if (saved) {
        const parsed = parseInt(saved, 10)
        if (!Number.isNaN(parsed) && parsed > 0) this.highScore = parsed
      }
    } catch {
      // localStorage unavailable
    }

    this.score = 0.0
    this.elapsed = 0.0
    this.wave = 1
    this.combo = 1
    this.comboTimer = 0.0
    this.maxCombo = 1
    this.perfectDashes = 0
    this.totalDashes = 0
    this.backDashes = 0
    this.crystalsCollected = 0

    // 플레이어 물리 상태
    this.px = ARENA_CX
    this.py = ARENA_CY
    this.facing = [0.0, -1.0]
    this.aimDir = [0.0, -1.0]
    this.hp = 3
    this.maxHp = 3
    this.dashCharges = DASH_MAX_CHARGES
    this.dashTimer = 0.0
    this.dashDir = [0.0, -1.0]
    this.dashInvulnTimer = 0.0
    this.dashCooldownTimer = 0.0
    this.hitInvulnTimer = 0.0
    this.playerSpinOffset = 0.0
    this.dashIsBack = false
    this._afterimageAccum = 0.0

    // 연출 효과
    this.shakeTimer = 0.0
    this.shakeIntensity = 0.0
    this.hitstopTimer = 0.0
    this.bannerText = ''
    this.bannerColor = CYAN_COLOR
    this.bannerTimer = 0.0

    // 엔티티 목록
    this.obstacles = []
    this.crystals = []
    this.particles = []
    this.afterimages = []
    this.floatingTexts = []
    this.nextObsId = 1

    // 스포너 타이머
    this.spawnTimer = 1.0
    this.crystalTimer = 5.0
    this.unlockedTypes = []

    // 클릭 영역 (렌더러가 매 프레임 채움)
    this.clickRegions = []

    // 타이틀 데모 애니메이션용 타이머
    this.animTime = 0.0
  }

  // --------------------------------------------------------
  // 색상 팔레트 관리
  // --------------------------------------------------------
  _updatePlayerPalette() {
    this.playerHighlight = lightenHex(this.playerColor, 0.52)
    this.playerCore = lightenHex(this.playerColor, 0.25)
    this.playerDark = darkenHex(this.playerColor, 0.35)
    this.playerGlow = blendHex(this.playerColor, ARENA_BG_COLOR, 0.32)
  }

  setPlayerColor(hexColor, name = null) {
    if (!hexColor || !hexColor.startsWith('#') || hexColor.length !== 7) return
    this.playerColor = hexColor.toUpperCase()
    this.playerColorName = name ? name : `커스텀 (${this.playerColor})`
    this._updatePlayerPalette()
    const cx = this.state !== 'playing' ? ARENA_CX : this.px
    const cy = this.state === 'title' ? 230 : this.py
    this._spawnBurst(cx, cy, this.playerColor, 14, [60, 210])
  }

  openCustomColorPicker() {
    this.keysHeld.clear()
    this.joystickDir = [0.0, 0.0]
    this.onRequestColorPicker(this.playerColor)
  }

  toggleFullscreen() {
    this.onToggleFullscreen()
  }

  // --------------------------------------------------------
  // 모바일 조이스틱 & 대쉬 입력 API
  // --------------------------------------------------------
  setJoystickVector(dx, dy) {
    const len = Math.hypot(dx, dy)
    if (len < 1e-4) {
      this.joystickDir = [0.0, 0.0]
      return
    }
    this.joystickDir = [dx / len, dy / len]
  }

  triggerMobileDash() {
    if (this.state !== 'playing') return
    let [dx, dy] = this._getMoveInputDir()
    if (dx === 0.0 && dy === 0.0) {
      dx = this.facing[0]
      dy = this.facing[1]
    }
    this._triggerDash(dx, dy)
  }

  triggerMobileBackDash() {
    if (this.state !== 'playing') return
    const bx = -this.facing[0]
    const by = -this.facing[1]
    this._triggerDash(bx, by, true)
  }

  // --------------------------------------------------------
  // 키보드 & 포인터 입력 처리
  // --------------------------------------------------------
  onFocusOut() {
    this.keysHeld.clear()
    this.joystickDir = [0.0, 0.0]
  }

  onKeyPress(key) {
    if (!key) return
    const wasHeld = this.keysHeld.has(key)
    this.keysHeld.add(key)

    if (key === 'f11') {
      if (!wasHeld) this.toggleFullscreen()
      return
    }

    if (this.state === 'title') {
      if (key === 'return' || key === 'space') {
        this.startGame()
      } else if (key === 'c') {
        this.openCustomColorPicker()
      } else if (key === 'g') {
        this.prevStateBeforeGuide = 'title'
        this.state = 'guide'
      } else if (key === 'm') {
        this.cycleGameMode()
      } else if (['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].includes(key)) {
        const idx = key === '0' ? 9 : parseInt(key, 10) - 1
        const [name, hexC] = COLOR_PRESETS[idx]
        this.setPlayerColor(hexC, name)
      }
      return
    }

    if (this.state === 'guide') {
      if (key === 'escape' || key === 'g' || key === 'space' || key === 'return') {
        this.closeGuide()
      }
      return
    }

    if (this.state === 'paused') {
      if (key === 'p' || key === 'escape' || key === 'space') {
        this.state = 'playing'
      } else if (key === 'r') {
        this.startGame()
      } else if (key === 'c') {
        this.openCustomColorPicker()
      } else if (key === 'g') {
        this.prevStateBeforeGuide = 'paused'
        this.state = 'guide'
      } else if (['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].includes(key)) {
        const idx = key === '0' ? 9 : parseInt(key, 10) - 1
        const [name, hexC] = COLOR_PRESETS[idx]
        this.setPlayerColor(hexC, name)
      }
      return
    }

    if (this.state === 'game_over') {
      // 게임오버 시 대쉬 키(SPACE) 오작동 방지를 위해 R 키 또는 마우스/터치 클릭만 허용
      if (key === 'r') {
        this.startGame()
      } else if (key === 'escape') {
        this.state = 'title'
      } else if (key === 'c') {
        this.openCustomColorPicker()
      }
      return
    }

    // playing 상태
    if (key === 'p' || key === 'escape') {
      this.state = 'paused'
      this.keysHeld.clear()
      this.joystickDir = [0.0, 0.0]
      return
    }
    if (key === 'r') {
      this.startGame()
      return
    }
    if (key === 'g') {
      this.prevStateBeforeGuide = 'playing'
      this.state = 'guide'
      this.keysHeld.clear()
      this.joystickDir = [0.0, 0.0]
      return
    }

    // 중복 키반복 방지
    if (wasHeld) return

    // 1) Space / Shift: 현재 입력 중인 8방향 (없으면 바라보는 방향)으로 대쉬
    if (key === 'space' || key === 'shift') {
      let [dx, dy] = this._getMoveInputDir()
      if (dx === 0.0 && dy === 0.0) {
        dx = this.facing[0]
        dy = this.facing[1]
      }
      this._triggerDash(dx, dy)
      return
    }

    // 2) F / Ctrl: 180° 정반대 뒤쪽(Back-Dash)으로 즉시 대쉬!
    if (key === 'f' || key === 'ctrl') {
      this._triggerDash(-this.facing[0], -this.facing[1], true)
      return
    }

    // 3) 숫자패드 1~9 (5 제외): 원버튼 8방향 즉시 대쉬
    if (NUMPAD_DASH_DIRS[key]) {
      const [dx, dy] = NUMPAD_DASH_DIRS[key]
      this._triggerDash(dx, dy)
      return
    }

    // 4) Q / E / Z / X: 대각선 4방향 즉시 대쉬
    if (QUICK_DIAG_DASH_DIRS[key]) {
      const [dx, dy] = QUICK_DIAG_DASH_DIRS[key]
      this._triggerDash(dx, dy)
    }
  }

  onKeyRelease(key) {
    if (!key) return
    this.keysHeld.delete(key)
  }

  onCanvasClick(mx, my) {
    for (const [x1, y1, x2, y2, callback] of [...this.clickRegions]) {
      if (mx >= x1 && mx <= x2 && my >= y1 && my <= y2) {
        callback()
        return true
      }
    }
    return false
  }

  _getMoveInputDir() {
    let dx = 0.0
    let dy = 0.0
    if (this.keysHeld.has('left') || this.keysHeld.has('a')) dx -= 1.0
    if (this.keysHeld.has('right') || this.keysHeld.has('d')) dx += 1.0
    if (this.keysHeld.has('up') || this.keysHeld.has('w')) dy -= 1.0
    if (this.keysHeld.has('down') || this.keysHeld.has('s')) dy += 1.0

    if (dx !== 0.0 || dy !== 0.0) {
      return normalize(dx, dy)
    }
    // 모바일 가상 조이스틱 입력 반영
    if (this.joystickDir[0] !== 0.0 || this.joystickDir[1] !== 0.0) {
      return normalize(this.joystickDir[0], this.joystickDir[1])
    }
    return [0.0, 0.0]
  }

  // --------------------------------------------------------
  // 게임 시작 / 모드 전환 / 오버레이 제어
  // --------------------------------------------------------
  cycleGameMode() {
    const order = ['classic', 'hard', 'all', 'hardcore']
    const idx = (order.indexOf(this.gameMode) + 1) % order.length
    this.gameMode = order[idx]
  }

  modeLabel() {
    if (this.gameMode === 'classic') return '일반 (단계 해금 · HP 3)'
    if (this.gameMode === 'hard') return '하드 (특수 5종 즉시 · HP 3)'
    if (this.gameMode === 'all') return '올패턴 (15종 즉시 · HP 3)'
    return '하드코어 (HP 1 · 점수 2배)'
  }

  _scoreMult() {
    if (this.gameMode === 'hardcore') return 2.0
    if (this.gameMode === 'hard') return 1.5
    return 1.0
  }

  openGuideFromTitle() {
    this.prevStateBeforeGuide = 'title'
    this.state = 'guide'
  }

  openGuideFromPlay() {
    if (this.state === 'playing') {
      this.prevStateBeforeGuide = 'playing'
      this.state = 'guide'
      this.keysHeld.clear()
      this.joystickDir = [0.0, 0.0]
    }
  }

  openGuideFromPause() {
    this.prevStateBeforeGuide = 'paused'
    this.state = 'guide'
  }

  closeGuide() {
    this.state = this.prevStateBeforeGuide
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused'
      this.keysHeld.clear()
      this.joystickDir = [0.0, 0.0]
    } else if (this.state === 'paused') {
      this.state = 'playing'
    }
  }

  goTitle() {
    this.state = 'title'
    this.keysHeld.clear()
    this.joystickDir = [0.0, 0.0]
  }

  startGame() {
    this.state = 'playing'
    this.keysHeld.clear()
    this.joystickDir = [0.0, 0.0]

    this.px = ARENA_CX
    this.py = ARENA_CY
    this.facing = [0.0, -1.0]
    this.aimDir = [0.0, -1.0]

    this.maxHp = this.gameMode === 'hardcore' ? 1 : 3
    this.hp = this.maxHp
    this.dashCharges = DASH_MAX_CHARGES
    this.dashTimer = 0.0
    this.dashInvulnTimer = 0.0
    this.dashCooldownTimer = 0.0
    this.hitInvulnTimer = 0.8
    this.dashIsBack = false
    this._afterimageAccum = 0.0

    this.score = 0.0
    this.elapsed = 0.0
    this.wave = 1
    this.combo = 1
    this.comboTimer = 0.0
    this.maxCombo = 1
    this.perfectDashes = 0
    this.totalDashes = 0
    this.backDashes = 0
    this.crystalsCollected = 0

    this.obstacles = []
    this.crystals = []
    this.particles = []
    this.afterimages = []
    this.floatingTexts = []
    this.nextObsId = 1

    this.shakeTimer = 0.0
    this.shakeIntensity = 0.0
    this.hitstopTimer = 0.0
    this.spawnTimer = 0.65
    this.crystalTimer = 4.5

    if (this.gameMode === 'all') {
      this.unlockedTypes = OBSTACLE_INFO.map((info) => info[0])
      this._showBanner('ALL 15 OBSTACLES UNLOCKED!', GOLD_COLOR, 2.2)
    } else if (this.gameMode === 'hard') {
      this.unlockedTypes = ['octa_laser', 'boomerang', 'pulse_ring', ...HARD_EXTRA_TYPES]
      this._showBanner('HARD MODE · 특수 장애물 5종 즉시 출현!', DANGER_COLOR, 2.4)
    } else {
      this.unlockedTypes = ['octa_laser', 'boomerang', 'pulse_ring']
      this._showBanner('WAVE 1 · 8방향 대쉬로 생존하라!', this.playerColor, 2.0)
    }

    this._spawnBurst(this.px, this.py, this.playerColor, 18, [80, 240])
  }

  _showBanner(text, color, duration = 2.0) {
    this.bannerText = text
    this.bannerColor = color
    this.bannerTimer = duration
  }

  // --------------------------------------------------------
  // 대쉬 메커니즘 (8방향 + 뒤쪽 백대쉬)
  // --------------------------------------------------------
  _triggerDash(dx, dy, forceBackTag = false) {
    if (this.dashCooldownTimer > 0.0) return
    if (this.dashCharges < 1.0) {
      this._spawnFloatingText(this.px, this.py - 28, '충전 중!', SUBTEXT_COLOR, 0.55)
      return
    }

    const [ndx, ndy] = snapTo8Dir(dx, dy)
    const dot = ndx * this.facing[0] + ndy * this.facing[1]
    const isBack = forceBackTag || dot < -0.65

    this.dashCharges = Math.max(0.0, this.dashCharges - 1.0)
    this.dashDir = [ndx, ndy]
    this.dashTimer = DASH_DURATION
    this.dashInvulnTimer = DASH_DURATION + DASH_INVULN_EXTRA
    this.dashCooldownTimer = DASH_COOLDOWN
    this.dashIsBack = isBack
    this._afterimageAccum = 0.016 // 첫 프레임 즉시 잔상 생성
    this.totalDashes += 1

    if (isBack) {
      this.backDashes += 1
      this._spawnFloatingText(this.px, this.py - 28, 'BACK DASH!', '#E879F9', 0.55)
    } else {
      this.facing = [ndx, ndy]
    }

    const burstColor = isBack ? '#E879F9' : this.playerHighlight
    for (let i = 0; i < 10; i++) {
      const spread = randUniform(-0.55, 0.55)
      const baseAng = Math.atan2(-ndy, -ndx) + spread
      const spd = randUniform(90, 250)
      this.particles.push({
        x: this.px - ndx * 8,
        y: this.py - ndy * 8,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd,
        life: randUniform(0.18, 0.36),
        max_life: 0.36,
        r: randUniform(2.5, 5.0),
        color: burstColor,
      })
    }
  }

  _registerPerfectDodge(obs, label = 'PERFECT DASH!') {
    if (obs.dodged_bonus) return
    obs.dodged_bonus = true
    this.perfectDashes += 1
    this.combo = Math.min(12, this.combo + 1)
    this.maxCombo = Math.max(this.maxCombo, this.combo)
    this.comboTimer = 4.2

    // 대쉬 에너지 0.65 즉시 페이백!
    this.dashCharges = Math.min(DASH_MAX_CHARGES, this.dashCharges + 0.65)

    const pts = Math.round(120 * this.combo * this._scoreMult())
    this.score += pts
    this.hitstopTimer = 0.025

    this._spawnFloatingText(this.px, this.py - 34, `${label} +${pts}`, GOLD_COLOR, 0.95)
    this._spawnBurst(this.px, this.py, GOLD_COLOR, 12, [90, 260])
  }

  // --------------------------------------------------------
  // 15종의 창의적인 장애물 생성기
  // --------------------------------------------------------
  _checkWaveProgression() {
    const newWave = 1 + Math.floor(this.elapsed / 13.0)
    if (newWave <= this.wave) return
    this.wave = newWave

    if (this.gameMode !== 'all') {
      const unlockSchedule = {
        2: ['rear_portal', 'splitter_orb'],
        3: ['pincer_gate', 'vortex'],
        4: ['clock_beam', 'chaser_drone'],
        5: ['octagon_trap'],
        6: ['homing_missile', 'touch_orb'],
        7: ['spin_laser_4', 'mega_nova'],
        8: ['spin_laser_8'],
      }
      const newly = unlockSchedule[this.wave] || []
      const addedNames = []
      for (const key of newly) {
        if (!this.unlockedTypes.includes(key)) {
          this.unlockedTypes.push(key)
          addedNames.push(OBSTACLE_META[key].name)
        }
      }
      if (addedNames.length > 0) {
        this._showBanner(`WAVE ${this.wave} · 신규 장애물: ${addedNames.join(', ')}!`, GOLD_COLOR, 2.6)
      } else {
        this._showBanner(`WAVE ${this.wave} · 위험도 상승!`, DANGER_COLOR, 1.8)
      }
    } else {
      this._showBanner(`WAVE ${this.wave} · OVERDRIVE!`, GOLD_COLOR, 1.8)
    }
  }

  _spawnObstacleWave() {
    const maxObs = (this.gameMode === 'hard' ? 9 : 7) + Math.min(6, this.wave)
    if (this.obstacles.length >= maxObs) return

    const kind = randChoice(this.unlockedTypes)
    let difficulty = 1.0 + Math.min(1.35, this.elapsed * 0.012)
    if (this.gameMode === 'hard') {
      difficulty *= 1.15
    }

    const spawners = {
      octa_laser: (d) => this._spawnOctaLaser(d),
      boomerang: (d) => this._spawnBoomerang(d),
      pulse_ring: (d) => this._spawnPulseRing(d),
      rear_portal: (d) => this._spawnRearPortal(d),
      splitter_orb: (d) => this._spawnSplitterOrb(d),
      pincer_gate: (d) => this._spawnPincerGate(d),
      vortex: (d) => this._spawnVortex(d),
      clock_beam: (d) => this._spawnClockBeam(d),
      chaser_drone: (d) => this._spawnChaserDrone(d),
      octagon_trap: (d) => this._spawnOctagonTrap(d),
      homing_missile: (d) => this._spawnHomingMissile(d),
      spin_laser_4: (d) => this._spawnSpinLaser4(d),
      spin_laser_8: (d) => this._spawnSpinLaser8(d),
      touch_orb: (d) => this._spawnTouchOrb(d),
      mega_nova: (d) => this._spawnMegaNova(d),
    }
    spawners[kind](difficulty)
  }

  _newObsId() {
    const oid = this.nextObsId
    this.nextObsId += 1
    return oid
  }

  _randomEdgePoint(margin = 16.0) {
    const side = randInt(0, 3)
    if (side === 0) return [randUniform(ARENA_LEFT + margin, ARENA_RIGHT - margin), ARENA_TOP - 10]
    if (side === 1) return [ARENA_RIGHT + 10, randUniform(ARENA_TOP + margin, ARENA_BOTTOM - margin)]
    if (side === 2) return [randUniform(ARENA_LEFT + margin, ARENA_RIGHT - margin), ARENA_BOTTOM + 10]
    return [ARENA_LEFT - 10, randUniform(ARENA_TOP + margin, ARENA_BOTTOM - margin)]
  }

  // 1. 8방향 십자(+) / X자 레이저
  _spawnOctaLaser(diff) {
    const cx = clamp(this.px + randUniform(-90, 90), ARENA_LEFT + 70, ARENA_RIGHT - 70)
    const cy = clamp(this.py + randUniform(-90, 90), ARENA_TOP + 70, ARENA_BOTTOM - 70)
    const diag = randChoice([true, false])
    let angles = diag ? [Math.PI / 4, (3 * Math.PI) / 4] : [0.0, Math.PI / 2]
    if (diff > 1.35 && Math.random() < 0.35) {
      angles = [0.0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]
      angles.splice(randInt(0, 3), 1)
    }

    const warn = Math.max(0.55, 0.92 - diff * 0.12)
    const lines = []
    const length = 1100.0
    for (const a of angles) {
      const dx = Math.cos(a)
      const dy = Math.sin(a)
      lines.push([cx - dx * length, cy - dy * length, cx + dx * length, cy + dy * length])
    }

    this.obstacles.push({
      id: this._newObsId(),
      type: 'octa_laser',
      cx,
      cy,
      lines,
      warn,
      active: 0.34,
      t: 0.0,
      width: 16.0,
      color: '#F43F5E',
    })
  }

  // 2. 추격 부메랑
  _spawnBoomerang(diff) {
    const [sx, sy] = this._randomEdgePoint()
    const tx = clamp(this.px + randUniform(-35, 35), ARENA_LEFT + 40, ARENA_RIGHT - 40)
    const ty = clamp(this.py + randUniform(-35, 35), ARENA_TOP + 40, ARENA_BOTTOM - 40)
    const [dx, dy] = normalize(tx - sx, ty - sy)
    const speed = 340.0 + diff * 65.0

    this.obstacles.push({
      id: this._newObsId(),
      type: 'boomerang',
      x: sx,
      y: sy,
      sx,
      sy,
      dx,
      dy,
      speed,
      phase: 'out',
      t: 0.0,
      out_dur: randUniform(1.05, 1.45),
      hover_dur: 0.38,
      angle: 0.0,
      r: 16.0,
      color: '#FB923C',
    })
  }

  // 3. 수축 / 팽창 파동 링
  _spawnPulseRing(diff) {
    const shrinking = Math.random() < 0.5
    let cx, cy, startR, endR
    if (shrinking) {
      cx = clamp(this.px + randUniform(-50, 50), ARENA_LEFT + 90, ARENA_RIGHT - 90)
      cy = clamp(this.py + randUniform(-50, 50), ARENA_TOP + 90, ARENA_BOTTOM - 90)
      startR = 250.0
      endR = 16.0
    } else {
      const ang = randUniform(0, 2 * Math.PI)
      const dist = randUniform(110, 210)
      cx = clamp(this.px + Math.cos(ang) * dist, ARENA_LEFT + 70, ARENA_RIGHT - 70)
      cy = clamp(this.py + Math.sin(ang) * dist, ARENA_TOP + 70, ARENA_BOTTOM - 70)
      startR = 18.0
      endR = 310.0
    }

    this.obstacles.push({
      id: this._newObsId(),
      type: 'pulse_ring',
      cx,
      cy,
      r: startR,
      start_r: startR,
      end_r: endR,
      shrinking,
      warn: 0.58,
      dur: Math.max(0.95, 1.45 - diff * 0.16),
      t: 0.0,
      thickness: 14.0,
      color: !shrinking ? '#22D3EE' : '#38BDF8',
    })
  }

  // 4. 후방 기습 포털 창
  _spawnRearPortal(diff) {
    const [fx, fy] = this.facing
    const backDist = randUniform(135, 195)
    let bx = clamp(this.px - fx * backDist, ARENA_LEFT + 34, ARENA_RIGHT - 34)
    let by = clamp(this.py - fy * backDist, ARENA_TOP + 34, ARENA_BOTTOM - 34)
    if (Math.hypot(bx - this.px, by - this.py) < 75) {
      bx = clamp(this.px + fx * 155, ARENA_LEFT + 34, ARENA_RIGHT - 34)
      by = clamp(this.py + fy * 155, ARENA_TOP + 34, ARENA_BOTTOM - 34)
    }

    const [dx, dy] = normalize(this.px - bx, this.py - by)
    const ex = clamp(this.px + dx * 190, ARENA_LEFT + 34, ARENA_RIGHT - 34)
    const ey = clamp(this.py + dy * 190, ARENA_TOP + 34, ARENA_BOTTOM - 34)

    const warn = Math.max(0.58, 0.88 - diff * 0.08)
    this.obstacles.push({
      id: this._newObsId(),
      type: 'rear_portal',
      bx,
      by,
      ex,
      ey,
      x: bx,
      y: by,
      dx,
      dy,
      speed: 640.0 + diff * 80.0,
      spear_len: 74.0,
      warn,
      t: 0.0,
      fired: false,
      color: '#E879F9',
    })
  }

  // 5. 분열 노바 폭탄
  _spawnSplitterOrb(diff) {
    const ang = randUniform(0, 2 * Math.PI)
    const dist = randUniform(120, 210)
    const tx = clamp(this.px + Math.cos(ang) * dist, ARENA_LEFT + 70, ARENA_RIGHT - 70)
    const ty = clamp(this.py + Math.sin(ang) * dist, ARENA_TOP + 70, ARENA_BOTTOM - 70)
    const offsetAngle = randChoice([0.0, Math.PI / 8.0])

    this.obstacles.push({
      id: this._newObsId(),
      type: 'splitter_orb',
      x: tx,
      y: ty,
      r: 18.0,
      fuse: Math.max(0.95, 1.38 - diff * 0.12),
      t: 0.0,
      offset_angle: offsetAngle,
      bullet_speed: 265.0 + diff * 48.0,
      color: '#FACC15',
    })
  }

  // 6. 협공 쇄도 벽
  _spawnPincerGate(diff) {
    const horizontal = randChoice([true, false])
    const gapSize = Math.max(84.0, 118.0 - diff * 12.0)
    const speed = 185.0 + diff * 32.0

    if (horizontal) {
      const gapY1 = clamp(this.py + randUniform(-110, 110), ARENA_TOP + 75, ARENA_BOTTOM - 75)
      this.obstacles.push({
        id: this._newObsId(),
        type: 'pincer_gate',
        axis: 'x',
        pos_a: ARENA_LEFT - 12,
        pos_b: ARENA_RIGHT + 12,
        gap_center: gapY1,
        gap_size: gapSize,
        speed,
        warn: 0.52,
        t: 0.0,
        thickness: 14.0,
        color: '#F97316',
      })
    } else {
      const gapX1 = clamp(this.px + randUniform(-140, 140), ARENA_LEFT + 85, ARENA_RIGHT - 85)
      this.obstacles.push({
        id: this._newObsId(),
        type: 'pincer_gate',
        axis: 'y',
        pos_a: ARENA_TOP - 12,
        pos_b: ARENA_BOTTOM + 12,
        gap_center: gapX1,
        gap_size: gapSize,
        speed: speed * 0.85,
        warn: 0.52,
        t: 0.0,
        thickness: 14.0,
        color: '#F97316',
      })
    }
  }

  // 7. 중력 와류
  _spawnVortex(diff) {
    const vortexCount = this.obstacles.filter((o) => o.type === 'vortex').length
    if (vortexCount >= 2) {
      this._spawnBoomerang(diff)
      return
    }

    const ang = randUniform(0, 2 * Math.PI)
    const dist = randUniform(115, 190)
    const cx = clamp(this.px + Math.cos(ang) * dist, ARENA_LEFT + 80, ARENA_RIGHT - 80)
    const cy = clamp(this.py + Math.sin(ang) * dist, ARENA_TOP + 80, ARENA_BOTTOM - 80)

    this.obstacles.push({
      id: this._newObsId(),
      type: 'vortex',
      cx,
      cy,
      pull_r: 215.0,
      core_r: 24.0,
      pull_strength: 215.0 + diff * 35.0,
      warn: 0.65,
      dur: 3.4,
      t: 0.0,
      spin: 0.0,
      color: '#8B5CF6',
    })
  }

  // 8. 회전 시계바늘 빔
  _spawnClockBeam(diff) {
    let cx = clamp(ARENA_CX + randUniform(-170, 170), ARENA_LEFT + 120, ARENA_RIGHT - 120)
    const cy = clamp(ARENA_CY + randUniform(-110, 110), ARENA_TOP + 110, ARENA_BOTTOM - 110)
    if (Math.hypot(cx - this.px, cy - this.py) < 95) {
      cx = ARENA_CX + (this.px < ARENA_CX ? 160 : -160)
    }

    const startAng = Math.atan2(this.py - cy, this.px - cx) + randChoice([-0.85, 0.85])
    const direction = randChoice([-1.0, 1.0])
    const angSpeed = (1.55 + diff * 0.25) * direction

    this.obstacles.push({
      id: this._newObsId(),
      type: 'clock_beam',
      cx,
      cy,
      angle: startAng,
      ang_speed: angSpeed,
      length: 285.0,
      warn: 0.72,
      dur: 2.15,
      t: 0.0,
      width: 14.0,
      color: '#EC4899',
    })
  }

  // 9. 미러 추적 돌진기
  _spawnChaserDrone(diff) {
    const [sx, sy] = this._randomEdgePoint()
    this.obstacles.push({
      id: this._newObsId(),
      type: 'chaser_drone',
      x: sx,
      y: sy,
      dx: 0.0,
      dy: 0.0,
      phase: 'aim',
      aim_dur: 0.65,
      lock_dur: 0.28,
      t: 0.0,
      speed: 610.0 + diff * 85.0,
      r: 16.0,
      color: '#EF4444',
    })
  }

  // 10. 팔각 지뢰진
  _spawnOctagonTrap(diff) {
    const cx = clamp(this.px, ARENA_LEFT + 115, ARENA_RIGHT - 115)
    const cy = clamp(this.py, ARENA_TOP + 115, ARENA_BOTTOM - 115)

    let bestBackIdx = 0
    let bestDot = -Infinity
    for (let i = 0; i < 8; i++) {
      const dot = DIRS_8[i][0] * -this.facing[0] + DIRS_8[i][1] * -this.facing[1]
      if (dot > bestDot) {
        bestDot = dot
        bestBackIdx = i
      }
    }
    const safeIdx = Math.random() < 0.68 ? bestBackIdx : randInt(0, 7)

    const ringDist = 96.0
    const zoneR = 40.0
    const zones = [[cx, cy]]
    for (let i = 0; i < DIRS_8.length; i++) {
      if (i === safeIdx) continue
      const [dx, dy] = DIRS_8[i]
      zones.push([cx + dx * ringDist, cy + dy * ringDist])
    }

    const safePos = [cx + DIRS_8[safeIdx][0] * ringDist, cy + DIRS_8[safeIdx][1] * ringDist]

    this.obstacles.push({
      id: this._newObsId(),
      type: 'octagon_trap',
      zones,
      safe_pos: safePos,
      zone_r: zoneR,
      warn: Math.max(0.88, 1.28 - diff * 0.12),
      active: 0.28,
      t: 0.0,
      color: '#10B981',
    })
  }

  // 11. 빠른 유도탄
  _spawnHomingMissile(diff) {
    const [sx, sy] = this._randomEdgePoint()
    const [dx, dy] = normalize(this.px - sx, this.py - sy)
    this.obstacles.push({
      id: this._newObsId(),
      type: 'homing_missile',
      x: sx,
      y: sy,
      dx,
      dy,
      speed: 315.0 + diff * 55.0,
      turn_rate: 2.55 + diff * 0.32,
      dur: 3.1,
      t: 0.0,
      r: 12.0,
      trail: [],
      _trailAccum: 0.0,
      color: '#FF3B6B',
    })
  }

  // 12. 회전 4방향 레이저
  _spawnSpinLaser4(diff) {
    this._spawnSpinLaserMulti(diff, 4, '#FF2E93', 'spin_laser_4')
  }

  // 13. 회전 8방향 레이저
  _spawnSpinLaser8(diff) {
    this._spawnSpinLaserMulti(diff, 8, '#D946EF', 'spin_laser_8')
  }

  _spawnSpinLaserMulti(diff, arms, color, otype) {
    let cx = clamp(ARENA_CX + randUniform(-160, 160), ARENA_LEFT + 125, ARENA_RIGHT - 125)
    const cy = clamp(ARENA_CY + randUniform(-110, 110), ARENA_TOP + 115, ARENA_BOTTOM - 115)
    if (Math.hypot(cx - this.px, cy - this.py) < 105) {
      cx = ARENA_CX + (this.px < ARENA_CX ? 170 : -170)
    }

    const startAng = randUniform(0.0, 2 * Math.PI)
    const direction = randChoice([-1.0, 1.0])
    let angSpeed, warn, length, dur
    if (arms === 4) {
      angSpeed = (1.12 + diff * 0.22) * direction
      warn = Math.max(0.68, 0.96 - diff * 0.08)
      length = 305.0
      dur = 2.45
    } else {
      angSpeed = (0.7 + diff * 0.14) * direction
      warn = Math.max(0.84, 1.15 - diff * 0.08)
      length = 275.0
      dur = 2.6
    }

    this.obstacles.push({
      id: this._newObsId(),
      type: otype,
      cx,
      cy,
      arms,
      angle: startAng,
      ang_speed: angSpeed,
      length,
      warn,
      dur,
      t: 0.0,
      width: arms === 8 ? 12.0 : 13.5,
      color,
    })
  }

  // 14. 2초 터치 오브
  _spawnTouchOrb(diff) {
    if (this.obstacles.some((o) => o.type === 'touch_orb')) {
      this._spawnHomingMissile(diff)
      return
    }

    let tx = ARENA_CX
    let ty = ARENA_CY
    for (let i = 0; i < 16; i++) {
      const ang = randUniform(0.0, 2 * Math.PI)
      const dist = randUniform(125.0, 220.0)
      const candX = clamp(this.px + Math.cos(ang) * dist, ARENA_LEFT + 55, ARENA_RIGHT - 55)
      const candY = clamp(this.py + Math.sin(ang) * dist, ARENA_TOP + 55, ARENA_BOTTOM - 55)
      const actualD = Math.hypot(candX - this.px, candY - this.py)
      if (actualD >= 95.0 && actualD <= 245.0) {
        tx = candX
        ty = candY
        break
      }
    }

    this.obstacles.push({
      id: this._newObsId(),
      type: 'touch_orb',
      x: tx,
      y: ty,
      r: 21.0,
      fuse: 2.0,
      t: 0.0,
      color: '#2DD4BF',
    })
  }

  // 15. 16방향 메가 노바 폭탄
  _spawnMegaNova(diff) {
    const ang = randUniform(0, 2 * Math.PI)
    const dist = randUniform(135.0, 225.0)
    const tx = clamp(this.px + Math.cos(ang) * dist, ARENA_LEFT + 75, ARENA_RIGHT - 75)
    const ty = clamp(this.py + Math.sin(ang) * dist, ARENA_TOP + 75, ARENA_BOTTOM - 75)
    const offsetAngle = randUniform(0.0, Math.PI / 8.0)

    this.obstacles.push({
      id: this._newObsId(),
      type: 'mega_nova',
      x: tx,
      y: ty,
      r: 22.0,
      fuse: Math.max(1.08, 1.48 - diff * 0.1),
      t: 0.0,
      offset_angle: offsetAngle,
      bullet_count: 16,
      bullet_speed: 235.0 + diff * 40.0,
      color: '#F59E0B',
    })
  }

  // 분열 폭탄 탄환
  _spawnNovaBullet(x, y, dx, dy, speed, color = '#FDE047') {
    this.obstacles.push({
      id: this._newObsId(),
      type: 'nova_bullet',
      x,
      y,
      dx,
      dy,
      speed,
      r: 9.0,
      t: 0.0,
      color,
    })
  }

  // 에너지 크리스탈
  _spawnCrystal() {
    if (this.crystals.length >= 2) return
    for (let i = 0; i < 10; i++) {
      const cx = randUniform(ARENA_LEFT + 55, ARENA_RIGHT - 55)
      const cy = randUniform(ARENA_TOP + 55, ARENA_BOTTOM - 55)
      if (Math.hypot(cx - this.px, cy - this.py) > 130) {
        this.crystals.push({
          x: cx,
          y: cy,
          r: 12.0,
          life: 8.5,
          max_life: 8.5,
          pulse: 0.0,
        })
        return
      }
    }
  }

  // --------------------------------------------------------
  // 파티클 / 텍스트 / 화면 흔들림 헬퍼
  // --------------------------------------------------------
  _spawnBurst(x, y, color, count = 12, speedRange = [70, 220]) {
    for (let i = 0; i < count; i++) {
      const ang = randUniform(0, 2 * Math.PI)
      const spd = randUniform(speedRange[0], speedRange[1])
      const life = randUniform(0.22, 0.52)
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life,
        max_life: life,
        r: randUniform(2.5, 5.2),
        color,
      })
    }
  }

  _spawnFloatingText(x, y, text, color, duration = 0.85) {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: duration,
      max_life: duration,
    })
  }

  _triggerShake(intensity, duration = 0.2) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity)
    this.shakeTimer = Math.max(this.shakeTimer, duration)
  }

  // --------------------------------------------------------
  // 피격 처리
  // --------------------------------------------------------
  _damagePlayer(bypassDashInvuln = false, label = 'SHIELD HIT!') {
    if (this.hitInvulnTimer > 0.0) return
    if (!bypassDashInvuln && this.dashInvulnTimer > 0.0) return

    this.hp -= 1
    this.combo = 1
    this.comboTimer = 0.0
    this.hitInvulnTimer = POST_HIT_INVULN
    this._triggerShake(9.0, 0.28)
    this._spawnBurst(this.px, this.py, DANGER_COLOR, 24, [100, 320])
    this._spawnFloatingText(this.px, this.py - 30, label, DANGER_COLOR, 0.9)

    if (this.hp <= 0) {
      this.highScore = Math.max(this.highScore, Math.trunc(this.score))
      try {
        localStorage.setItem(STORAGE_HIGH_SCORE_KEY, String(this.highScore))
      } catch {
        // ignore
      }
      this.state = 'game_over'
      this.keysHeld.clear()
      this.joystickDir = [0.0, 0.0]
    }
  }

  // --------------------------------------------------------
  // 매 프레임 업데이트
  // --------------------------------------------------------
  tick(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt))
    this.animTime += safeDt

    if (this.state === 'playing') {
      this._updatePlaying(safeDt)
    } else if (this.state === 'title') {
      this._updateEffects(safeDt)
    }
  }

  _updatePlaying(dt) {
    if (this.hitstopTimer > 0.0) {
      this.hitstopTimer = Math.max(0.0, this.hitstopTimer - dt)
      return
    }

    this.elapsed += dt
    this.score += dt * 18.0 * this.combo * this._scoreMult()

    if (this.combo > 1) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0.0) {
        this.combo = 1
      }
    }

    if (this.bannerTimer > 0.0) {
      this.bannerTimer = Math.max(0.0, this.bannerTimer - dt)
    }

    if (this.shakeTimer > 0.0) {
      this.shakeTimer = Math.max(0.0, this.shakeTimer - dt)
      if (this.shakeTimer <= 0.0) {
        this.shakeIntensity = 0.0
      }
    }

    // 대쉬 충전 및 타이머 갱신
    if (this.dashCharges < DASH_MAX_CHARGES) {
      this.dashCharges = Math.min(DASH_MAX_CHARGES, this.dashCharges + dt / DASH_RECHARGE_TIME)
    }
    if (this.dashCooldownTimer > 0.0) {
      this.dashCooldownTimer = Math.max(0.0, this.dashCooldownTimer - dt)
    }
    if (this.dashInvulnTimer > 0.0) {
      this.dashInvulnTimer = Math.max(0.0, this.dashInvulnTimer - dt)
    }
    if (this.hitInvulnTimer > 0.0) {
      this.hitInvulnTimer = Math.max(0.0, this.hitInvulnTimer - dt)
    }

    // 플레이어 이동 처리
    const [moveDx, moveDy] = this._getMoveInputDir()
    if (moveDx !== 0.0 || moveDy !== 0.0) {
      this.aimDir = snapTo8Dir(moveDx, moveDy)
      if (this.dashTimer <= 0.0) {
        this.facing = this.aimDir
      }
    }

    if (this.dashTimer > 0.0) {
      this.dashTimer = Math.max(0.0, this.dashTimer - dt)
      this._afterimageAccum += dt
      if (this._afterimageAccum >= 0.015) {
        this._afterimageAccum = 0.0
        this.afterimages.push({
          x: this.px,
          y: this.py,
          life: 0.22,
          max_life: 0.22,
          color: this.dashIsBack ? '#E879F9' : this.playerColor,
          spin: this.playerSpinOffset,
        })
      }
      this.px += this.dashDir[0] * DASH_SPEED * dt
      this.py += this.dashDir[1] * DASH_SPEED * dt
      this.playerSpinOffset += dt * 10.0
    } else {
      this.px += moveDx * PLAYER_MOVE_SPEED * dt
      this.py += moveDy * PLAYER_MOVE_SPEED * dt
      // 중력 와류 흡인력 적용 (대쉬 중엔 무시되어 탈출 가능!)
      for (const obs of this.obstacles) {
        if (obs.type === 'vortex' && obs.t >= obs.warn) {
          const vx = obs.cx - this.px
          const vy = obs.cy - this.py
          const d = Math.hypot(vx, vy)
          if (d > 1.0 && d < obs.pull_r) {
            const strength = obs.pull_strength * (1.0 - (d / obs.pull_r) * 0.55)
            this.px += (vx / d) * strength * dt
            this.py += (vy / d) * strength * dt
          }
        }
      }
    }

    // 아레나 경계 클램핑
    this.px = clamp(this.px, ARENA_LEFT + PLAYER_VISUAL_R, ARENA_RIGHT - PLAYER_VISUAL_R)
    this.py = clamp(this.py, ARENA_TOP + PLAYER_VISUAL_R, ARENA_BOTTOM - PLAYER_VISUAL_R)

    // 웨이브 및 스포너 갱신
    this._checkWaveProgression()
    this.spawnTimer -= dt
    if (this.spawnTimer <= 0.0) {
      this._spawnObstacleWave()
      const minIv = this.gameMode === 'hard' ? 0.58 : 0.68
      const startIv = this.gameMode === 'hard' ? 1.36 : 1.55
      const baseInterval = Math.max(minIv, startIv - this.elapsed * 0.011)
      this.spawnTimer = randUniform(baseInterval * 0.8, baseInterval * 1.15)
      const doubleChance = this.gameMode === 'hard' ? 0.34 : 0.24
      if ((this.wave >= 3 || this.gameMode === 'hard') && Math.random() < doubleChance) {
        this._spawnObstacleWave()
      }
    }

    this.crystalTimer -= dt
    if (this.crystalTimer <= 0.0) {
      this._spawnCrystal()
      this.crystalTimer = randUniform(6.0, 9.5)
    }

    // 장애물 업데이트 & 충돌 검사
    this._updateObstacles(dt)

    // 크리스탈 업데이트 & 수집
    this._updateCrystals(dt)

    // 이펙트 업데이트
    this._updateEffects(dt)
  }

  _checkHitOrPhase(obs, hit, nearMiss = false) {
    if (hit) {
      if (this.dashInvulnTimer > 0.0) {
        this._registerPerfectDodge(obs, 'PHASE DASH!')
      } else {
        this._damagePlayer()
      }
    } else if (nearMiss && this.dashTimer > 0.0) {
      this._registerPerfectDodge(obs, 'NEAR MISS!')
    }
  }

  _updateObstacles(dt) {
    const alive = []
    const px = this.px
    const py = this.py
    const hr = PLAYER_HIT_R

    // Loop over snapshot length because splitter_orb / mega_nova may append nova_bullets
    const spawnedDuringUpdate = []
    const origPush = this.obstacles
    // We handle newly spawned nova bullets safely by pushing directly into `alive` via a temporary helper or checking index
    const initialList = this.obstacles
    this.obstacles = spawnedDuringUpdate

    for (const obs of initialList) {
      obs.t += dt
      const otype = obs.type
      let keep = true

      if (otype === 'octa_laser') {
        const { warn, active } = obs
        if (obs.t >= warn + active) {
          keep = false
        } else if (obs.t >= warn) {
          if (!obs.fired_fx) {
            obs.fired_fx = true
            this._triggerShake(4.0, 0.12)
          }
          let hit = false
          let near = false
          const halfW = obs.width * 0.5
          for (const [x1, y1, x2, y2] of obs.lines) {
            const d = distPointToSegment(px, py, x1, y1, x2, y2)
            if (d < halfW + hr) {
              hit = true
              break
            } else if (d < halfW + hr + 20) {
              near = true
            }
          }
          this._checkHitOrPhase(obs, hit, near)
        }
      } else if (otype === 'boomerang') {
        obs.angle += dt * 15.0
        const phase = obs.phase
        if (phase === 'out') {
          obs.x += obs.dx * obs.speed * dt
          obs.y += obs.dy * obs.speed * dt
          if (
            obs.t >= obs.out_dur ||
            !(
              obs.x >= ARENA_LEFT - 25 &&
              obs.x <= ARENA_RIGHT + 25 &&
              obs.y >= ARENA_TOP - 25 &&
              obs.y <= ARENA_BOTTOM + 25
            )
          ) {
            obs.phase = 'hover'
            obs.t = 0.0
            obs.x = clamp(obs.x, ARENA_LEFT + 18, ARENA_RIGHT - 18)
            obs.y = clamp(obs.y, ARENA_TOP + 18, ARENA_BOTTOM - 18)
          }
        } else if (phase === 'hover') {
          if (obs.t >= obs.hover_dur) {
            obs.phase = 'back'
            obs.t = 0.0
            const [ndx, ndy] = normalize(px - obs.x, py - obs.y)
            obs.dx = ndx
            obs.dy = ndy
            obs.speed *= 1.18
            obs.dodged_bonus = false
            this._spawnBurst(obs.x, obs.y, '#FDBA74', 6, [40, 120])
          }
        } else {
          obs.x += obs.dx * obs.speed * dt
          obs.y += obs.dy * obs.speed * dt
          if (
            obs.x < ARENA_LEFT - 60 ||
            obs.x > ARENA_RIGHT + 60 ||
            obs.y < ARENA_TOP - 60 ||
            obs.y > ARENA_BOTTOM + 60
          ) {
            keep = false
          }
        }

        const d = Math.hypot(px - obs.x, py - obs.y)
        this._checkHitOrPhase(obs, d < obs.r + hr, d < obs.r + hr + 22)
      } else if (otype === 'pulse_ring') {
        const { warn, dur } = obs
        if (obs.t >= warn + dur) {
          keep = false
        } else if (obs.t >= warn) {
          const p = clamp((obs.t - warn) / dur, 0.0, 1.0)
          obs.r = obs.start_r + (obs.end_r - obs.start_r) * p
          const d = Math.hypot(px - obs.cx, py - obs.cy)
          const band = Math.abs(d - obs.r)
          const hit = band < obs.thickness * 0.5 + hr * 0.85
          this._checkHitOrPhase(obs, hit, band < obs.thickness + hr + 16)
        }
      } else if (otype === 'rear_portal') {
        const { warn } = obs
        if (obs.t >= warn) {
          if (!obs.fired) {
            obs.fired = true
            this._spawnBurst(obs.bx, obs.by, '#E879F9', 10, [60, 180])
          }
          obs.x += obs.dx * obs.speed * dt
          obs.y += obs.dy * obs.speed * dt
          const tailX = obs.x - obs.dx * obs.spear_len
          const tailY = obs.y - obs.dy * obs.spear_len
          const d = distPointToSegment(px, py, tailX, tailY, obs.x, obs.y)
          this._checkHitOrPhase(obs, d < 9.0 + hr, d < 26.0 + hr)

          if (
            obs.x < ARENA_LEFT - 120 ||
            obs.x > ARENA_RIGHT + 120 ||
            obs.y < ARENA_TOP - 120 ||
            obs.y > ARENA_BOTTOM + 120
          ) {
            keep = false
          }
        }
      } else if (otype === 'splitter_orb') {
        if (obs.t >= obs.fuse) {
          this._triggerShake(5.5, 0.16)
          this._spawnBurst(obs.x, obs.y, '#FACC15', 18, [90, 260])
          for (let i = 0; i < 8; i++) {
            const ang = obs.offset_angle + i * (Math.PI / 4.0)
            this._spawnNovaBullet(
              obs.x,
              obs.y,
              Math.cos(ang),
              Math.sin(ang),
              obs.bullet_speed
            )
          }
          keep = false
        } else {
          const d = Math.hypot(px - obs.x, py - obs.y)
          if (d < obs.r + hr) {
            this._checkHitOrPhase(obs, true)
          }
        }
      } else if (otype === 'nova_bullet') {
        obs.x += obs.dx * obs.speed * dt
        obs.y += obs.dy * obs.speed * dt
        const d = Math.hypot(px - obs.x, py - obs.y)
        this._checkHitOrPhase(obs, d < obs.r + hr, d < obs.r + hr + 18)
        if (
          obs.x < ARENA_LEFT - 30 ||
          obs.x > ARENA_RIGHT + 30 ||
          obs.y < ARENA_TOP - 30 ||
          obs.y > ARENA_BOTTOM + 30
        ) {
          keep = false
        }
      } else if (otype === 'pincer_gate') {
        if (obs.t >= obs.warn) {
          obs.pos_a += obs.speed * dt
          obs.pos_b -= obs.speed * dt
          if (obs.pos_a >= obs.pos_b) {
            this._triggerShake(4.0, 0.12)
            keep = false
          } else {
            const halfT = obs.thickness * 0.5
            const gc = obs.gap_center
            const halfG = obs.gap_size * 0.5
            let hit = false
            let near = false
            if (obs.axis === 'x') {
              for (const wallX of [obs.pos_a, obs.pos_b]) {
                const d1 = distPointToSegment(px, py, wallX, ARENA_TOP, wallX, gc - halfG)
                const d2 = distPointToSegment(px, py, wallX, gc + halfG, wallX, ARENA_BOTTOM)
                const dmin = Math.min(d1, d2)
                if (dmin < halfT + hr) hit = true
                else if (dmin < halfT + hr + 18) near = true
              }
            } else {
              for (const wallY of [obs.pos_a, obs.pos_b]) {
                const d1 = distPointToSegment(px, py, ARENA_LEFT, wallY, gc - halfG, wallY)
                const d2 = distPointToSegment(px, py, gc + halfG, wallY, ARENA_RIGHT, wallY)
                const dmin = Math.min(d1, d2)
                if (dmin < halfT + hr) hit = true
                else if (dmin < halfT + hr + 18) near = true
              }
            }
            this._checkHitOrPhase(obs, hit, near)
          }
        }
      } else if (otype === 'vortex') {
        obs.spin += dt * 5.0
        if (obs.t >= obs.warn + obs.dur) {
          keep = false
        } else if (obs.t >= obs.warn) {
          const d = Math.hypot(px - obs.cx, py - obs.cy)
          this._checkHitOrPhase(obs, d < obs.core_r + hr)
        }
      } else if (otype === 'clock_beam') {
        const { warn, dur } = obs
        if (obs.t >= warn + dur) {
          keep = false
        } else if (obs.t >= warn) {
          obs.angle += obs.ang_speed * dt
          const ex = obs.cx + Math.cos(obs.angle) * obs.length
          const ey = obs.cy + Math.sin(obs.angle) * obs.length
          const d = distPointToSegment(px, py, obs.cx, obs.cy, ex, ey)
          const halfW = obs.width * 0.5
          this._checkHitOrPhase(obs, d < halfW + hr, d < halfW + hr + 20)
        }
      } else if (otype === 'chaser_drone') {
        const phase = obs.phase
        if (phase === 'aim') {
          const [ndx, ndy] = normalize(px - obs.x, py - obs.y)
          obs.dx = ndx
          obs.dy = ndy
          obs.x += obs.dx * 55.0 * dt
          obs.y += obs.dy * 55.0 * dt
          if (obs.t >= obs.aim_dur) {
            obs.phase = 'lock'
            obs.t = 0.0
          }
        } else if (phase === 'lock') {
          if (obs.t >= obs.lock_dur) {
            obs.phase = 'lunge'
            obs.t = 0.0
            this._spawnBurst(obs.x, obs.y, '#EF4444', 8, [50, 160])
          }
        } else {
          obs.x += obs.dx * obs.speed * dt
          obs.y += obs.dy * obs.speed * dt
          if (
            obs.x < ARENA_LEFT - 70 ||
            obs.x > ARENA_RIGHT + 70 ||
            obs.y < ARENA_TOP - 70 ||
            obs.y > ARENA_BOTTOM + 70
          ) {
            keep = false
          }
        }

        const d = Math.hypot(px - obs.x, py - obs.y)
        this._checkHitOrPhase(obs, d < obs.r + hr, d < obs.r + hr + 24)
      } else if (otype === 'octagon_trap') {
        const { warn, active } = obs
        if (obs.t >= warn + active) {
          keep = false
        } else if (obs.t >= warn) {
          if (!obs.detonated) {
            obs.detonated = true
            this._triggerShake(6.0, 0.18)
            for (const [zx, zy] of obs.zones) {
              this._spawnBurst(zx, zy, '#34D399', 4, [50, 160])
            }
          }
          let hit = false
          for (const [zx, zy] of obs.zones) {
            if (Math.hypot(px - zx, py - zy) < obs.zone_r * 0.9 + hr) {
              hit = true
              break
            }
          }
          this._checkHitOrPhase(obs, hit)
        }
      } else if (otype === 'homing_missile') {
        const curAng = Math.atan2(obs.dy, obs.dx)
        const targetAng = Math.atan2(py - obs.y, px - obs.x)
        const twoPi = 2 * Math.PI
        const diffAng = ((((targetAng - curAng + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI
        const maxStep = obs.turn_rate * dt
        const newAng = curAng + clamp(diffAng, -maxStep, maxStep)
        obs.dx = Math.cos(newAng)
        obs.dy = Math.sin(newAng)

        obs._trailAccum = (obs._trailAccum || 0) + dt
        if (obs._trailAccum >= 0.015) {
          obs._trailAccum = 0.0
          obs.trail.push([obs.x, obs.y])
          if (obs.trail.length > 8) obs.trail.shift()
        }

        obs.x += obs.dx * obs.speed * dt
        obs.y += obs.dy * obs.speed * dt

        const d = Math.hypot(px - obs.x, py - obs.y)
        this._checkHitOrPhase(obs, d < obs.r + hr, d < obs.r + hr + 22)

        if (
          obs.t >= obs.dur ||
          obs.x < ARENA_LEFT - 70 ||
          obs.x > ARENA_RIGHT + 70 ||
          obs.y < ARENA_TOP - 70 ||
          obs.y > ARENA_BOTTOM + 70
        ) {
          this._spawnBurst(obs.x, obs.y, obs.color, 8, [40, 140])
          keep = false
        }
      } else if (otype === 'spin_laser_4' || otype === 'spin_laser_8') {
        const { warn, dur } = obs
        if (obs.t >= warn + dur) {
          keep = false
        } else if (obs.t >= warn) {
          obs.angle += obs.ang_speed * dt
          const arms = obs.arms
          const step = (2.0 * Math.PI) / arms
          const halfW = obs.width * 0.5
          let hit = Math.hypot(px - obs.cx, py - obs.cy) < 14.0 + hr
          let near = false
          if (!hit) {
            for (let k = 0; k < arms; k++) {
              const a = obs.angle + k * step
              const ex = obs.cx + Math.cos(a) * obs.length
              const ey = obs.cy + Math.sin(a) * obs.length
              const d = distPointToSegment(px, py, obs.cx, obs.cy, ex, ey)
              if (d < halfW + hr) {
                hit = true
                break
              } else if (d < halfW + hr + 18) {
                near = true
              }
            }
          }
          this._checkHitOrPhase(obs, hit, near)
        }
      } else if (otype === 'touch_orb') {
        const d = Math.hypot(px - obs.x, py - obs.y)
        if (d < obs.r + PLAYER_VISUAL_R + 6.0) {
          this.combo = Math.min(12, this.combo + 1)
          this.maxCombo = Math.max(this.maxCombo, this.combo)
          this.comboTimer = 4.2
          this.dashCharges = Math.min(DASH_MAX_CHARGES, this.dashCharges + 1.0)
          const pts = Math.round(220 * this.combo * this._scoreMult())
          this.score += pts
          this._spawnFloatingText(obs.x, obs.y - 24, `TOUCH CLEAR! +${pts}`, '#2DD4BF', 0.95)
          this._spawnBurst(obs.x, obs.y, '#2DD4BF', 18, [80, 260])
          keep = false
        } else if (obs.t >= obs.fuse) {
          this._spawnBurst(obs.x, obs.y, DANGER_COLOR, 22, [100, 300])
          this._damagePlayer(true, '2초 미터치 피격!')
          keep = false
        }
      } else if (otype === 'mega_nova') {
        if (obs.t >= obs.fuse) {
          this._triggerShake(6.5, 0.2)
          this._spawnBurst(obs.x, obs.y, '#F59E0B', 24, [100, 290])
          const cnt = obs.bullet_count
          const step = (2.0 * Math.PI) / cnt
          for (let i = 0; i < cnt; i++) {
            const ang = obs.offset_angle + i * step
            this._spawnNovaBullet(
              obs.x,
              obs.y,
              Math.cos(ang),
              Math.sin(ang),
              obs.bullet_speed,
              '#FBBF24'
            )
          }
          keep = false
        } else {
          const d = Math.hypot(px - obs.x, py - obs.y)
          if (d < obs.r + hr) {
            this._checkHitOrPhase(obs, true)
          }
        }
      }

      if (keep) {
        alive.push(obs)
      }
    }

    // Merge newly spawned nova_bullets from splitter_orb / mega_nova (identical order to Python's in-loop append)
    for (const s of spawnedDuringUpdate) {
      alive.push(s)
    }
    this.obstacles = alive
  }

  _updateCrystals(dt) {
    const remaining = []
    for (const c of this.crystals) {
      c.life -= dt
      c.pulse += dt * 6.0
      if (c.life <= 0.0) continue
      if (Math.hypot(this.px - c.x, this.py - c.y) < c.r + PLAYER_VISUAL_R) {
        this.crystalsCollected += 1
        this.dashCharges = DASH_MAX_CHARGES
        const pts = Math.round(200 * this.combo * this._scoreMult())
        this.score += pts
        let healed = false
        if (this.hp < this.maxHp && this.crystalsCollected % 3 === 0) {
          this.hp += 1
          healed = true
        }
        const label = healed ? `SHIELD +1! +${pts}` : `ENERGY +${pts}`
        this._spawnFloatingText(c.x, c.y - 20, label, healed ? SAFE_COLOR : CYAN_COLOR, 1.0)
        this._spawnBurst(c.x, c.y, CYAN_COLOR, 16, [80, 240])
        continue
      }
      remaining.push(c)
    }
    this.crystals = remaining
  }

  _updateEffects(dt) {
    const drag = Math.pow(0.94, dt * 60.0)

    const newParticles = []
    for (const p of this.particles) {
      p.life -= dt
      if (p.life > 0.0) {
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vx *= drag
        p.vy *= drag
        newParticles.push(p)
      }
    }
    this.particles = newParticles

    const newAfter = []
    for (const a of this.afterimages) {
      a.life -= dt
      if (a.life > 0.0) {
        newAfter.push(a)
      }
    }
    this.afterimages = newAfter

    const newTexts = []
    for (const t of this.floatingTexts) {
      t.life -= dt
      if (t.life > 0.0) {
        t.y -= 44.0 * dt
        newTexts.push(t)
      }
    }
    this.floatingTexts = newTexts
  }
}
