import {
  ARENA_BG_COLOR,
  ARENA_BOTTOM,
  ARENA_CX,
  ARENA_CY,
  ARENA_H,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  ARENA_W,
  BG_COLOR,
  BORDER_COLOR,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLOR_PRESETS,
  CYAN_COLOR,
  DANGER_COLOR,
  DASH_MAX_CHARGES,
  DIRS_8,
  GOLD_COLOR,
  GRID_COLOR,
  HARD_EXTRA_TYPES,
  HUD_BG_COLOR,
  HUD_HEIGHT,
  OBSTACLE_INFO,
  PLAYER_VISUAL_R,
  SAFE_COLOR,
  SUBTEXT_COLOR,
  TEXT_COLOR,
  blendHex,
  clamp,
  darkenHex,
  randUniform,
  regularPolygonPoints,
} from './constants.js'

const FONT_FAMILY = "'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif"

// Tkinter font size is in pt (96 DPI -> 1pt = 4/3 px)
function fontStr(sizePt, bold = false) {
  const px = (sizePt * 4) / 3
  return `${bold ? 'bold ' : ''}${px.toFixed(1)}px ${FONT_FAMILY}`
}

function drawPolygon(ctx, pts, { fill = null, stroke = null, lineWidth = 1, dash = null } = {}) {
  if (!pts || pts.length < 3) return
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1])
  }
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.lineJoin = 'miter'
    if (dash) ctx.setLineDash(dash)
    ctx.stroke()
  }
  ctx.restore()
}

function drawLine(
  ctx,
  x1,
  y1,
  x2,
  y2,
  { stroke = '#FFFFFF', lineWidth = 1, dash = null, lineCap = 'butt' } = {}
) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  ctx.lineCap = lineCap
  if (dash) ctx.setLineDash(dash)
  ctx.stroke()
  ctx.restore()
}

function drawCircle(ctx, cx, cy, r, { fill = null, stroke = null, lineWidth = 1, dash = null } = {}) {
  if (r <= 0.05) return
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    if (dash) ctx.setLineDash(dash)
    ctx.stroke()
  }
  ctx.restore()
}

// Exact Tkinter create_arc(style="arc") equivalent
// Tkinter: 0° = 3 o'clock, positive = CCW; Canvas 2D: 0 rad = 3 o'clock, positive = CW
function drawTkArc(ctx, cx, cy, r, startDeg, extentDeg, { stroke = '#FFFFFF', lineWidth = 2 } = {}) {
  if (r <= 0.05 || Math.abs(extentDeg) < 0.05) return
  ctx.save()
  ctx.beginPath()
  if (Math.abs(extentDeg) >= 359.95) {
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
  } else {
    const startRad = (-startDeg * Math.PI) / 180
    const endRad = (-(startDeg + extentDeg) * Math.PI) / 180
    const anticlockwise = extentDeg >= 0
    ctx.arc(cx, cy, r, startRad, endRad, anticlockwise)
  }
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  ctx.stroke()
  ctx.restore()
}

function drawRect(ctx, x1, y1, x2, y2, { fill = null, stroke = null, lineWidth = 1 } = {}) {
  const x = Math.min(x1, x2)
  const y = Math.min(y1, y2)
  const w = Math.abs(x2 - x1)
  const h = Math.abs(y2 - y1)
  ctx.save()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.strokeRect(x, y, w, h)
  }
  ctx.restore()
}

function drawText(
  ctx,
  x,
  y,
  text,
  { fill = TEXT_COLOR, size = 11, bold = false, align = 'center', maxWidth = null } = {}
) {
  ctx.save()
  ctx.fillStyle = fill
  ctx.font = fontStr(size, bold)
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (maxWidth) {
    ctx.fillText(text, x, y, maxWidth)
  } else {
    ctx.fillText(text, x, y)
  }
  ctx.restore()
}

function formatNumber(n) {
  return Math.trunc(n).toLocaleString('en-US')
}

// ============================================================
// 메인 렌더 파이프라인 (dash.py 100% 동일 디자인)
// ============================================================
export function renderGame(ctx, engine) {
  engine.clickRegions = []

  // 1) 정적 배경
  renderStaticBackground(ctx)

  if (engine.state === 'title') {
    renderHudTitle(ctx, engine)
    renderTitleScreen(ctx, engine)
    renderParticles(ctx, engine, 0.0, 0.0)
  } else if (engine.state === 'guide' && engine.prevStateBeforeGuide === 'title') {
    renderHudTitle(ctx, engine)
    renderGuideOverlay(ctx, engine)
  } else {
    // 화면 흔들림 오프셋
    let ox = 0.0
    let oy = 0.0
    if (engine.shakeTimer > 0.0 && engine.state === 'playing') {
      ox = randUniform(-engine.shakeIntensity, engine.shakeIntensity)
      oy = randUniform(-engine.shakeIntensity, engine.shakeIntensity)
    }

    // 아레나 아래 영역 클립 (HUD 위를 레이저가 가리지 않도록 깔끔하게 처리)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT)
    ctx.clip()

    renderCrystals(ctx, engine, ox, oy)
    renderObstacles(ctx, engine, ox, oy)
    renderAfterimages(ctx, engine, ox, oy)
    renderPlayer(ctx, engine, ox, oy)
    renderParticles(ctx, engine, ox, oy)
    renderFloatingTexts(ctx, engine, ox, oy)
    renderBanner(ctx, engine)
    ctx.restore()

    // HUD는 항상 최상단에 선명하게 표시
    renderHudPlaying(ctx, engine)

    if (engine.state === 'paused') {
      renderPauseOverlay(ctx, engine)
    } else if (engine.state === 'guide') {
      renderGuideOverlay(ctx, engine)
    } else if (engine.state === 'game_over') {
      renderGameOverOverlay(ctx, engine)
    }
  }
}

function renderStaticBackground(ctx) {
  // 전체 배경
  ctx.fillStyle = BG_COLOR
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  // 상단 HUD 바
  ctx.fillStyle = HUD_BG_COLOR
  ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT)
  drawLine(ctx, 0, HUD_HEIGHT, CANVAS_WIDTH, HUD_HEIGHT, { stroke: BORDER_COLOR, lineWidth: 2 })

  // 아레나 내부 배경
  drawRect(ctx, ARENA_LEFT, ARENA_TOP, ARENA_RIGHT, ARENA_BOTTOM, {
    fill: ARENA_BG_COLOR,
    stroke: BORDER_COLOR,
    lineWidth: 2,
  })

  // 은은한 그리드 라인
  const step = 48
  for (let x = ARENA_LEFT + step; x < ARENA_RIGHT; x += step) {
    drawLine(ctx, x, ARENA_TOP + 1, x, ARENA_BOTTOM - 1, { stroke: GRID_COLOR, lineWidth: 1 })
  }
  for (let y = ARENA_TOP + step; y < ARENA_BOTTOM; y += step) {
    drawLine(ctx, ARENA_LEFT + 1, y, ARENA_RIGHT - 1, y, { stroke: GRID_COLOR, lineWidth: 1 })
  }

  // 중앙 장식 정팔각형 가이드
  for (const r of [95, 190]) {
    const pts = regularPolygonPoints(ARENA_CX, ARENA_CY, r, 8, Math.PI / 8)
    drawPolygon(ctx, pts, { stroke: '#17203C', lineWidth: 1 })
  }

  // 8방향 미세 보조선
  for (const [dx, dy] of DIRS_8) {
    drawLine(ctx, ARENA_CX + dx * 40, ARENA_CY + dy * 40, ARENA_CX + dx * 210, ARENA_CY + dy * 210, {
      stroke: '#151D38',
      lineWidth: 1,
      dash: [3, 6],
    })
  }
}

function drawButton(ctx, engine, x1, y1, x2, y2, text, fill, outline, fg, callback, fontSize = 11) {
  drawRect(ctx, x1, y1, x2, y2, { fill, stroke: outline, lineWidth: 2 })
  drawText(ctx, (x1 + x2) / 2, (y1 + y2) / 2, text, {
    fill: fg,
    size: fontSize,
    bold: true,
    align: 'center',
  })
  engine.clickRegions.push([x1, y1, x2, y2, callback])
}

function renderHudTitle(ctx, engine) {
  drawText(ctx, 24, HUD_HEIGHT / 2, 'OCTA DASH', {
    fill: engine.playerColor,
    size: 18,
    bold: true,
    align: 'left',
  })
  drawText(ctx, 180, HUD_HEIGHT / 2, '8방향 정팔각형 대쉬 회피 게임', {
    fill: SUBTEXT_COLOR,
    size: 11,
    align: 'left',
  })
  if (engine.highScore > 0) {
    drawText(ctx, CANVAS_WIDTH - 150, HUD_HEIGHT / 2, `BEST  ${formatNumber(engine.highScore)}`, {
      fill: GOLD_COLOR,
      size: 13,
      bold: true,
      align: 'right',
    })
  }
  const fsLabel = engine.isFullscreen ? '창모드 (F11)' : '전체화면 (F11)'
  drawButton(
    ctx,
    engine,
    CANVAS_WIDTH - 134,
    15,
    CANVAS_WIDTH - 20,
    45,
    fsLabel,
    '#1E293B',
    '#475569',
    TEXT_COLOR,
    () => engine.toggleFullscreen(),
    9
  )
}

function renderHudPlaying(ctx, engine) {
  // 상단 HUD 바 다시 깔끔하게 채우기 (겹침 방지)
  ctx.fillStyle = HUD_BG_COLOR
  ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT)
  drawLine(ctx, 0, HUD_HEIGHT, CANVAS_WIDTH, HUD_HEIGHT, { stroke: BORDER_COLOR, lineWidth: 2 })

  // 좌측: HP (정팔각형 미니 실드 아이콘)
  for (let i = 0; i < engine.maxHp; i++) {
    const cx = 34 + i * 30
    const cy = HUD_HEIGHT / 2
    const filled = i < engine.hp
    const pts = regularPolygonPoints(cx, cy, 10, 8, Math.PI / 8)
    drawPolygon(ctx, pts, {
      fill: filled ? engine.playerColor : '#1E293B',
      stroke: filled ? engine.playerHighlight : '#334155',
      lineWidth: 2,
    })
  }

  // 대쉬 충전 게이지 (2칸)
  const baseX = 34 + engine.maxHp * 30 + 20
  drawText(ctx, baseX, 15, 'DASH', {
    fill: SUBTEXT_COLOR,
    size: 8,
    bold: true,
    align: 'left',
  })
  for (let i = 0; i < DASH_MAX_CHARGES; i++) {
    const bx = baseX + i * 54
    const by = 28
    const bw = 48
    const bh = 14
    const fillRatio = clamp(engine.dashCharges - i, 0.0, 1.0)
    drawRect(ctx, bx, by, bx + bw, by + bh, {
      fill: '#1E293B',
      stroke: '#334155',
      lineWidth: 1,
    })
    if (fillRatio > 0.01) {
      const barCol =
        fillRatio >= 1.0 ? engine.playerColor : blendHex(engine.playerColor, '#1E293B', 0.55)
      drawRect(ctx, bx + 1, by + 1, bx + 1 + (bw - 2) * fillRatio, by + bh - 1, {
        fill: barCol,
      })
    }
  }

  // 중앙: 점수 & 콤보
  drawText(ctx, CANVAS_WIDTH / 2, 22, formatNumber(engine.score), {
    fill: TEXT_COLOR,
    size: 19,
    bold: true,
    align: 'center',
  })
  let comboTxt = `WAVE ${engine.wave}   ·   ${engine.elapsed.toFixed(1)}s`
  if (engine.combo > 1) {
    comboTxt += `   ·   COMBO x${engine.combo}`
  }
  drawText(ctx, CANVAS_WIDTH / 2, 46, comboTxt, {
    fill: engine.combo > 1 ? GOLD_COLOR : SUBTEXT_COLOR,
    size: 10,
    bold: engine.combo > 1,
    align: 'center',
  })

  // 우측 버튼들
  const fsLabel = engine.isFullscreen ? '창 (F11)' : '전체 (F11)'
  drawButton(
    ctx,
    engine,
    CANVAS_WIDTH - 284,
    15,
    CANVAS_WIDTH - 204,
    45,
    fsLabel,
    '#1E293B',
    '#475569',
    TEXT_COLOR,
    () => engine.toggleFullscreen(),
    9
  )
  drawButton(
    ctx,
    engine,
    CANVAS_WIDTH - 196,
    15,
    CANVAS_WIDTH - 114,
    45,
    '도감 (G)',
    '#1E293B',
    '#475569',
    TEXT_COLOR,
    () => engine.openGuideFromPlay(),
    9
  )
  drawButton(
    ctx,
    engine,
    CANVAS_WIDTH - 104,
    15,
    CANVAS_WIDTH - 20,
    45,
    '일시정지 (P)',
    '#1E293B',
    '#475569',
    TEXT_COLOR,
    () => engine.togglePause(),
    9
  )
}

// --------------------------------------------------------
// 플레이어 정팔각형 & 8방향 나침반
// --------------------------------------------------------
function renderAfterimages(ctx, engine, ox, oy) {
  for (const a of engine.afterimages) {
    const ratio = a.life / a.max_life
    const col = blendHex(a.color, ARENA_BG_COLOR, ratio * 0.58)
    const pts = regularPolygonPoints(
      a.x + ox,
      a.y + oy,
      PLAYER_VISUAL_R * (0.72 + 0.25 * ratio),
      8,
      Math.PI / 8.0 + a.spin
    )
    drawPolygon(ctx, pts, { fill: col })
  }
}

function renderPlayer(ctx, engine, ox, oy) {
  const px = engine.px + ox
  const py = engine.py + oy

  // 피격 무적 깜빡임
  if (engine.hitInvulnTimer > 0.0 && Math.trunc(engine.hitInvulnTimer * 18) % 2 === 0) {
    return
  }

  // 1) 8방향 미세 대쉬 가이드 도트
  const compassR = PLAYER_VISUAL_R + 13
  for (const [dx, dy] of DIRS_8) {
    const dot = dx * engine.facing[0] + dy * engine.facing[1]
    const tx = px + dx * compassR
    const ty = py + dy * compassR
    if (dot > 0.9) {
      const tipX = px + dx * (compassR + 7)
      const tipY = py + dy * (compassR + 7)
      const perpX = -dy * 4.5
      const perpY = dx * 4.5
      drawPolygon(
        ctx,
        [
          [tipX, tipY],
          [tx + perpX, ty + perpY],
          [tx - perpX, ty - perpY],
        ],
        { fill: engine.playerHighlight }
      )
    } else if (dot < -0.9) {
      drawCircle(ctx, tx, ty, 3, { fill: '#E879F9' })
    } else {
      drawCircle(ctx, tx, ty, 1.8, { fill: '#334155' })
    }
  }

  // 2) 외곽 네온 글로우 팔각형
  const rot = Math.PI / 8.0 + (engine.dashTimer > 0.0 ? engine.playerSpinOffset : 0.0)
  const glowR = PLAYER_VISUAL_R + (engine.dashInvulnTimer > 0.0 ? 7.0 : 4.0)
  const glowCol = engine.dashInvulnTimer > 0.0 ? '#FFFFFF' : engine.playerGlow
  const glowPts = regularPolygonPoints(px, py, glowR, 8, rot)
  drawPolygon(ctx, glowPts, {
    stroke: glowCol,
    lineWidth: engine.dashInvulnTimer > 0.0 ? 3 : 2,
  })

  // 3) 플레이어 본체 (정팔각형)
  const bodyPts = regularPolygonPoints(px, py, PLAYER_VISUAL_R, 8, rot)
  drawPolygon(ctx, bodyPts, {
    fill: engine.playerColor,
    stroke: engine.playerHighlight,
    lineWidth: 2.5,
  })

  // 4) 내부 장식 정팔각형 코어
  const innerPts = regularPolygonPoints(px, py, PLAYER_VISUAL_R * 0.52, 8, rot)
  drawPolygon(ctx, innerPts, {
    fill: engine.playerCore,
    stroke: engine.playerDark,
    lineWidth: 1.5,
  })

  // 5) 바라보는 방향 중심 눈/방향 표시점
  const ex = px + engine.facing[0] * 6.5
  const ey = py + engine.facing[1] * 6.5
  drawCircle(ctx, ex, ey, 3, { fill: '#0B0F1E' })
}

// --------------------------------------------------------
// 장애물 15종 + 노바 탄환 렌더링
// --------------------------------------------------------
function renderObstacles(ctx, engine, ox, oy) {
  for (const obs of engine.obstacles) {
    const otype = obs.type

    if (otype === 'octa_laser') {
      const warn = obs.warn
      const t = obs.t
      if (t < warn) {
        const p = t / warn
        const col = blendHex(obs.color, ARENA_BG_COLOR, 0.35 + 0.55 * p)
        for (const [x1, y1, x2, y2] of obs.lines) {
          drawLine(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy, {
            stroke: col,
            lineWidth: 2,
            dash: [8, 6],
          })
        }
        const rr = 26 * (1.0 - p * 0.55)
        drawCircle(ctx, obs.cx + ox, obs.cy + oy, rr, { stroke: obs.color, lineWidth: 2 })
      } else {
        const fade = 1.0 - (t - warn) / obs.active
        const w = obs.width * (0.65 + 0.55 * fade)
        for (const [x1, y1, x2, y2] of obs.lines) {
          drawLine(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy, {
            stroke: obs.color,
            lineWidth: w + 6,
          })
          drawLine(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy, {
            stroke: '#FFF1F2',
            lineWidth: Math.max(3, w * 0.45),
          })
        }
      }
    } else if (otype === 'boomerang') {
      const bx = obs.x + ox
      const by = obs.y + oy
      const ang = obs.angle
      const r = obs.r
      const pts = []
      for (let i = 0; i < 6; i++) {
        const a = ang + i * (Math.PI / 3.0)
        const rad = i % 2 === 0 ? r * 1.25 : r * 0.45
        pts.push([bx + Math.cos(a) * rad, by + Math.sin(a) * rad])
      }
      const col = obs.phase === 'hover' ? '#FDE047' : obs.color
      drawPolygon(ctx, pts, { fill: col, stroke: '#FFF7ED', lineWidth: 2 })
      if (obs.phase === 'hover') {
        drawCircle(ctx, bx, by, 26, { stroke: '#FDE047', lineWidth: 2, dash: [4, 4] })
      }
    } else if (otype === 'pulse_ring') {
      const cx = obs.cx + ox
      const cy = obs.cy + oy
      const r = obs.r
      if (obs.t < obs.warn) {
        const p = obs.t / obs.warn
        const col = blendHex(obs.color, ARENA_BG_COLOR, 0.3 + 0.6 * p)
        drawCircle(ctx, cx, cy, r, { stroke: col, lineWidth: 2, dash: [6, 6] })
        const lbl = obs.shrinking ? '▼ 수축' : '▲ 팽창'
        drawText(ctx, cx, cy, lbl, { fill: col, size: 9, bold: true })
      } else {
        drawCircle(ctx, cx, cy, r, { stroke: obs.color, lineWidth: obs.thickness })
        drawCircle(ctx, cx, cy, r, { stroke: '#ECFEFF', lineWidth: 3 })
      }
    } else if (otype === 'rear_portal') {
      const bx = obs.bx + ox
      const by = obs.by + oy
      const ex = obs.ex + ox
      const ey = obs.ey + oy
      for (const [px_, py_, col] of [
        [bx, by, '#E879F9'],
        [ex, ey, '#7E22CE'],
      ]) {
        const pts = regularPolygonPoints(px_, py_, 18, 8, obs.t * 4.0)
        drawPolygon(ctx, pts, {
          fill: blendHex(col, ARENA_BG_COLOR, 0.35),
          stroke: col,
          lineWidth: 2.5,
        })
      }
      if (!obs.fired) {
        drawLine(ctx, bx, by, ex, ey, { stroke: '#F0ABFC', lineWidth: 2, dash: [6, 5] })
        drawText(ctx, bx, by - 26, '후방 기습!', { fill: '#F5D0FE', size: 9, bold: true })
      } else {
        const sx = obs.x + ox
        const sy = obs.y + oy
        const tx = sx - obs.dx * obs.spear_len
        const ty = sy - obs.dy * obs.spear_len
        drawLine(ctx, tx, ty, sx, sy, { stroke: '#E879F9', lineWidth: 11, lineCap: 'round' })
        drawLine(ctx, tx, ty, sx, sy, { stroke: '#FAF5FF', lineWidth: 4, lineCap: 'round' })
      }
    } else if (otype === 'splitter_orb') {
      const x = obs.x + ox
      const y = obs.y + oy
      const p = clamp(obs.t / obs.fuse, 0.0, 1.0)
      const r = obs.r * (1.0 + 0.28 * Math.sin(p * 24.0))
      for (let i = 0; i < 8; i++) {
        const a = obs.offset_angle + i * (Math.PI / 4.0)
        drawLine(
          ctx,
          x + Math.cos(a) * (r + 4),
          y + Math.sin(a) * (r + 4),
          x + Math.cos(a) * (r + 22 + p * 26),
          y + Math.sin(a) * (r + 22 + p * 26),
          { stroke: blendHex('#FACC15', ARENA_BG_COLOR, 0.35 + 0.55 * p), lineWidth: 2 }
        )
      }
      const pts = regularPolygonPoints(x, y, r, 8, obs.offset_angle)
      const col = p > 0.78 ? '#EF4444' : obs.color
      drawPolygon(ctx, pts, { fill: col, stroke: '#FEF9C3', lineWidth: 2 })
      drawTkArc(ctx, x, y, 28, 90, -360 * p, { stroke: '#FEF08A', lineWidth: 3 })
    } else if (otype === 'nova_bullet') {
      const x = obs.x + ox
      const y = obs.y + oy
      drawCircle(ctx, x, y, obs.r, { fill: obs.color, stroke: '#FEF9C3', lineWidth: 2 })
    } else if (otype === 'pincer_gate') {
      const gc = obs.gap_center
      const halfG = obs.gap_size * 0.5
      const isWarn = obs.t < obs.warn
      const col = isWarn ? blendHex(obs.color, ARENA_BG_COLOR, 0.5) : obs.color
      const w = isWarn ? 4 : obs.thickness
      const dash = isWarn ? [6, 6] : null
      if (obs.axis === 'x') {
        for (const wx of [obs.pos_a + ox, obs.pos_b + ox]) {
          drawLine(ctx, wx, ARENA_TOP + oy, wx, gc - halfG + oy, { stroke: col, lineWidth: w, dash })
          drawLine(ctx, wx, gc + halfG + oy, wx, ARENA_BOTTOM + oy, {
            stroke: col,
            lineWidth: w,
            dash,
          })
          drawCircle(ctx, wx, gc - halfG + oy, 5, { fill: '#FEF3C7' })
          drawCircle(ctx, wx, gc + halfG + oy, 5, { fill: '#FEF3C7' })
        }
      } else {
        for (const wy of [obs.pos_a + oy, obs.pos_b + oy]) {
          drawLine(ctx, ARENA_LEFT + ox, wy, gc - halfG + ox, wy, { stroke: col, lineWidth: w, dash })
          drawLine(ctx, gc + halfG + ox, wy, ARENA_RIGHT + ox, wy, {
            stroke: col,
            lineWidth: w,
            dash,
          })
          drawCircle(ctx, gc - halfG + ox, wy, 5, { fill: '#FEF3C7' })
          drawCircle(ctx, gc + halfG + ox, wy, 5, { fill: '#FEF3C7' })
        }
      }
    } else if (otype === 'vortex') {
      const cx = obs.cx + ox
      const cy = obs.cy + oy
      const active = obs.t >= obs.warn
      const pr = obs.pull_r
      const ringCol = blendHex('#8B5CF6', ARENA_BG_COLOR, active ? 0.45 : 0.25)
      drawCircle(ctx, cx, cy, pr, { stroke: ringCol, lineWidth: 2, dash: [8, 8] })
      for (let k = 0; k < 3; k++) {
        const rSwirl = 38 + k * 42
        const startDeg = (((obs.spin * (1.2 + k * 0.35) + k * 2.1) * 180) / Math.PI) % 360
        drawTkArc(ctx, cx, cy, rSwirl, startDeg, 110, {
          stroke: blendHex('#A78BFA', ARENA_BG_COLOR, 0.7 - k * 0.18),
          lineWidth: 3,
        })
      }
      const cr = obs.core_r * (active ? 1.0 : 0.65)
      drawCircle(ctx, cx, cy, cr, {
        fill: active ? '#1E1B4B' : ARENA_BG_COLOR,
        stroke: active ? '#C4B5FD' : '#6D28D9',
        lineWidth: 3,
      })
    } else if (otype === 'clock_beam') {
      const cx = obs.cx + ox
      const cy = obs.cy + oy
      const ex = cx + Math.cos(obs.angle) * obs.length
      const ey = cy + Math.sin(obs.angle) * obs.length
      if (obs.t < obs.warn) {
        drawLine(ctx, cx, cy, ex, ey, { stroke: '#F472B6', lineWidth: 2, dash: [6, 5] })
        const ext = obs.ang_speed > 0 ? -55 : 55
        const startDeg = (-obs.angle * 180) / Math.PI
        drawTkArc(ctx, cx, cy, 55, startDeg, ext, { stroke: '#F9A8D4', lineWidth: 2 })
      } else {
        drawLine(ctx, cx, cy, ex, ey, {
          stroke: obs.color,
          lineWidth: obs.width + 4,
          lineCap: 'round',
        })
        drawLine(ctx, cx, cy, ex, ey, { stroke: '#FDF2F8', lineWidth: 4, lineCap: 'round' })
      }
      const pts = regularPolygonPoints(cx, cy, 12, 8, obs.angle)
      drawPolygon(ctx, pts, { fill: '#BE185D', stroke: '#FBCFE8', lineWidth: 2 })
    } else if (otype === 'chaser_drone') {
      const x = obs.x + ox
      const y = obs.y + oy
      const ang = Math.atan2(obs.dy, obs.dx)
      if (obs.phase === 'aim' || obs.phase === 'lock') {
        const col = obs.phase === 'aim' ? '#FCA5A5' : '#EF4444'
        drawLine(ctx, x, y, x + obs.dx * 520, y + obs.dy * 520, {
          stroke: col,
          lineWidth: obs.phase === 'aim' ? 2 : 3,
          dash: obs.phase === 'aim' ? [5, 5] : null,
        })
      }
      const tip = [x + Math.cos(ang) * 20, y + Math.sin(ang) * 20]
      const left = [x + Math.cos(ang + 2.45) * 16, y + Math.sin(ang + 2.45) * 16]
      const right = [x + Math.cos(ang - 2.45) * 16, y + Math.sin(ang - 2.45) * 16]
      drawPolygon(ctx, [tip, left, right], { fill: obs.color, stroke: '#FEE2E2', lineWidth: 2 })
    } else if (otype === 'octagon_trap') {
      const warn = obs.warn
      const t = obs.t
      const zr = obs.zone_r
      if (t < warn) {
        const p = t / warn
        const sx = obs.safe_pos[0] + ox
        const sy = obs.safe_pos[1] + oy
        const sPts = regularPolygonPoints(sx, sy, zr * 0.88, 8, Math.PI / 8)
        drawPolygon(ctx, sPts, {
          fill: blendHex(SAFE_COLOR, ARENA_BG_COLOR, 0.18),
          stroke: SAFE_COLOR,
          lineWidth: 2,
          dash: [4, 4],
        })
        drawText(ctx, sx, sy, 'SAFE', { fill: SAFE_COLOR, size: 9, bold: true })

        const fillCol = blendHex(DANGER_COLOR, ARENA_BG_COLOR, 0.12 + 0.35 * p)
        for (const [zx, zy] of obs.zones) {
          const pts = regularPolygonPoints(zx + ox, zy + oy, zr, 8, Math.PI / 8)
          drawPolygon(ctx, pts, { fill: fillCol, stroke: DANGER_COLOR, lineWidth: 1.8 })
          const innerR = zr * p
          const iPts = regularPolygonPoints(zx + ox, zy + oy, innerR, 8, Math.PI / 8)
          drawPolygon(ctx, iPts, { stroke: '#FDA4AF', lineWidth: 1.2 })
        }
      } else {
        const fade = 1.0 - (t - warn) / obs.active
        const col = blendHex('#FB7185', ARENA_BG_COLOR, 0.4 + 0.6 * fade)
        for (const [zx, zy] of obs.zones) {
          const pts = regularPolygonPoints(zx + ox, zy + oy, zr, 8, Math.PI / 8)
          drawPolygon(ctx, pts, { fill: col, stroke: '#FFF1F2', lineWidth: 2.5 })
        }
      }
    } else if (otype === 'homing_missile') {
      const trail = obs.trail
      for (let idxT = 0; idxT < trail.length; idxT++) {
        const [tx, ty] = trail[idxT]
        const ratio = (idxT + 1) / Math.max(1, trail.length)
        const tr = 3.0 + 4.5 * ratio
        const tcol = blendHex(obs.color, ARENA_BG_COLOR, ratio * 0.7)
        drawCircle(ctx, tx + ox, ty + oy, tr, { fill: tcol })
      }
      const x = obs.x + ox
      const y = obs.y + oy
      const ang = Math.atan2(obs.dy, obs.dx)
      const tip = [x + Math.cos(ang) * 18, y + Math.sin(ang) * 18]
      const left = [x + Math.cos(ang + 2.35) * 13, y + Math.sin(ang + 2.35) * 13]
      const tail = [x - Math.cos(ang) * 6, y - Math.sin(ang) * 6]
      const right = [x + Math.cos(ang - 2.35) * 13, y + Math.sin(ang - 2.35) * 13]
      drawPolygon(ctx, [tip, left, tail, right], { fill: obs.color, stroke: '#FFE4E6', lineWidth: 2 })
    } else if (otype === 'spin_laser_4' || otype === 'spin_laser_8') {
      const cx = obs.cx + ox
      const cy = obs.cy + oy
      const arms = obs.arms
      const step = (2.0 * Math.PI) / arms
      const isWarn = obs.t < obs.warn
      if (isWarn) {
        const p = obs.t / obs.warn
        const col = blendHex(obs.color, ARENA_BG_COLOR, 0.35 + 0.55 * p)
        for (let k = 0; k < arms; k++) {
          const a = obs.angle + k * step
          const ex = cx + Math.cos(a) * obs.length
          const ey = cy + Math.sin(a) * obs.length
          drawLine(ctx, cx, cy, ex, ey, { stroke: col, lineWidth: 2, dash: [6, 5] })
        }
        const ext = obs.ang_speed > 0 ? -50 : 50
        const startDeg = (-obs.angle * 180) / Math.PI
        drawTkArc(ctx, cx, cy, 48, startDeg, ext, { stroke: obs.color, lineWidth: 2.5 })
      } else {
        for (let k = 0; k < arms; k++) {
          const a = obs.angle + k * step
          const ex = cx + Math.cos(a) * obs.length
          const ey = cy + Math.sin(a) * obs.length
          drawLine(ctx, cx, cy, ex, ey, {
            stroke: obs.color,
            lineWidth: obs.width + 4,
            lineCap: 'round',
          })
          drawLine(ctx, cx, cy, ex, ey, { stroke: '#FDF4FF', lineWidth: 3.5, lineCap: 'round' })
        }
      }
      const pts = regularPolygonPoints(cx, cy, 14, 8, obs.angle)
      drawPolygon(ctx, pts, {
        fill: darkenHex(obs.color, 0.35),
        stroke: '#FFFFFF',
        lineWidth: 2,
      })
      drawText(ctx, cx, cy, String(arms), { fill: '#FFFFFF', size: 9, bold: true })
    } else if (otype === 'touch_orb') {
      const x = obs.x + ox
      const y = obs.y + oy
      const remain = Math.max(0.0, obs.fuse - obs.t)
      const ratio = remain / obs.fuse
      const urgent = remain < 0.75
      const col = urgent ? '#FB7185' : obs.color
      drawLine(ctx, engine.px + ox, engine.py + oy, x, y, {
        stroke: blendHex(col, ARENA_BG_COLOR, 0.45),
        lineWidth: 1.5,
        dash: [4, 6],
      })
      const pulseR = obs.r + 7 + 5 * Math.sin(obs.t * 14.0)
      drawCircle(ctx, x, y, pulseR, { stroke: col, lineWidth: 2, dash: [4, 4] })
      const arcR = obs.r + 12
      drawTkArc(ctx, x, y, arcR, 90, 360 * ratio, { stroke: col, lineWidth: 4 })
      const pts = regularPolygonPoints(x, y, obs.r, 8, obs.t * 2.5)
      drawPolygon(ctx, pts, {
        fill: blendHex(col, ARENA_BG_COLOR, 0.4),
        stroke: '#FFFFFF',
        lineWidth: 2.2,
      })
      drawText(ctx, x, y - 3, remain.toFixed(1), { fill: '#FFFFFF', size: 10, bold: true })
      drawText(ctx, x, y + 10, 'TOUCH!', {
        fill: urgent ? '#FEF08A' : '#CCFBF1',
        size: 7,
        bold: true,
      })
    } else if (otype === 'mega_nova') {
      const x = obs.x + ox
      const y = obs.y + oy
      const p = clamp(obs.t / obs.fuse, 0.0, 1.0)
      const r = obs.r * (1.0 + 0.28 * Math.sin(p * 28.0))
      const cnt = obs.bullet_count
      const step = (2.0 * Math.PI) / cnt
      for (let i = 0; i < cnt; i++) {
        const a = obs.offset_angle + i * step
        drawLine(
          ctx,
          x + Math.cos(a) * (r + 3),
          y + Math.sin(a) * (r + 3),
          x + Math.cos(a) * (r + 18 + p * 28),
          y + Math.sin(a) * (r + 18 + p * 28),
          { stroke: blendHex('#F59E0B', ARENA_BG_COLOR, 0.35 + 0.6 * p), lineWidth: 1.8 }
        )
      }
      const pts = regularPolygonPoints(x, y, r, 8, obs.offset_angle)
      const col = p > 0.78 ? '#EF4444' : obs.color
      drawPolygon(ctx, pts, { fill: col, stroke: '#FEF3C7', lineWidth: 2.5 })
      const inner = regularPolygonPoints(x, y, r * 0.5, 8, -obs.offset_angle)
      drawPolygon(ctx, inner, { fill: '#FEF08A' })
      drawTkArc(ctx, x, y, 32, 90, -360 * p, { stroke: '#FDE68A', lineWidth: 3.5 })
    }
  }
}

function renderCrystals(ctx, engine, ox, oy) {
  for (const c of engine.crystals) {
    const x = c.x + ox
    const y = c.y + oy
    const scale = 1.0 + 0.14 * Math.sin(c.pulse)
    const r = c.r * scale
    const pts = [
      [x, y - r * 1.25],
      [x + r, y],
      [x, y + r * 1.25],
      [x - r, y],
    ]
    drawPolygon(ctx, pts, { fill: '#38BDF8', stroke: '#E0F2FE', lineWidth: 2 })
    if (c.life < 2.2) {
      drawCircle(ctx, x, y, r * 1.5, { stroke: '#7DD3FC', lineWidth: 1.5, dash: [3, 3] })
    }
  }
}

function renderParticles(ctx, engine, ox, oy) {
  for (const p of engine.particles) {
    const ratio = p.life / p.max_life
    const r = p.r * ratio
    const col = blendHex(p.color, ARENA_BG_COLOR, ratio)
    drawCircle(ctx, p.x + ox, p.y + oy, r, { fill: col })
  }
}

function renderFloatingTexts(ctx, engine, ox, oy) {
  for (const ft of engine.floatingTexts) {
    const ratio = ft.life / ft.max_life
    const col = blendHex(ft.color, ARENA_BG_COLOR, Math.min(1.0, ratio * 1.3))
    drawText(ctx, ft.x + ox, ft.y + oy, ft.text, { fill: col, size: 11, bold: true })
  }
}

function renderBanner(ctx, engine) {
  if (engine.bannerTimer <= 0.0) return
  const alpha = Math.min(1.0, engine.bannerTimer * 1.5)
  const y = ARENA_TOP + 26
  const bg = blendHex('#1E293B', ARENA_BG_COLOR, alpha * 0.9)
  const fg = blendHex(engine.bannerColor, ARENA_BG_COLOR, alpha)
  drawRect(ctx, ARENA_CX - 250, y - 16, ARENA_CX + 250, y + 16, {
    fill: bg,
    stroke: fg,
    lineWidth: 1.5,
  })
  drawText(ctx, ARENA_CX, y, engine.bannerText, { fill: fg, size: 11, bold: true })
}

// --------------------------------------------------------
// 타이틀 / 일시정지 / 도감 / 게임오버 화면
// --------------------------------------------------------
function renderTitleScreen(ctx, engine) {
  drawRect(ctx, 70, 82, CANVAS_WIDTH - 70, CANVAS_HEIGHT - 28, {
    fill: '#121933',
    stroke: BORDER_COLOR,
    lineWidth: 2,
  })

  drawText(ctx, ARENA_CX, 124, 'OCTA DASH', {
    fill: engine.playerColor,
    size: 34,
    bold: true,
  })
  drawText(
    ctx,
    ARENA_CX,
    160,
    '주변에서 쏟아지는 15종의 창의적 장애물을 8방향(뒤쪽 포함!) 대쉬로 돌파하라',
    { fill: SUBTEXT_COLOR, size: 11 }
  )

  // 정팔각형 플레이어 라이브 프리뷰
  const previewCx = ARENA_CX
  const previewCy = 240
  const pulse = Math.sin(engine.animTime * 3.5) * 3.0
  for (let i = 0; i < DIRS_8.length; i++) {
    const [dx, dy] = DIRS_8[i]
    const dist = 48 + pulse
    const tx = previewCx + dx * dist
    const ty = previewCy + dy * dist
    const dotCol = i === 4 ? '#E879F9' : engine.playerHighlight
    drawCircle(ctx, tx, ty, 3.5, { fill: dotCol })
  }

  const rot = Math.PI / 8.0 + Math.sin(engine.animTime * 1.4) * 0.2
  const glowPts = regularPolygonPoints(previewCx, previewCy, 36 + pulse * 0.5, 8, rot)
  drawPolygon(ctx, glowPts, { stroke: engine.playerGlow, lineWidth: 3 })
  const bodyPts = regularPolygonPoints(previewCx, previewCy, 30, 8, rot)
  drawPolygon(ctx, bodyPts, {
    fill: engine.playerColor,
    stroke: engine.playerHighlight,
    lineWidth: 3,
  })
  const corePts = regularPolygonPoints(previewCx, previewCy, 15, 8, rot)
  drawPolygon(ctx, corePts, {
    fill: engine.playerCore,
    stroke: engine.playerDark,
    lineWidth: 2,
  })

  // 색상 선택 패널
  drawText(
    ctx,
    ARENA_CX,
    304,
    `플레이어 색상 선택 (숫자키 1~0 또는 클릭):  ${engine.playerColorName}`,
    { fill: TEXT_COLOR, size: 11, bold: true }
  )

  const swatchSize = 34
  const gap = 12
  const totalW = COLOR_PRESETS.length * swatchSize + (COLOR_PRESETS.length - 1) * gap
  const startX = ARENA_CX - totalW / 2
  const sy = 324
  for (let idx = 0; idx < COLOR_PRESETS.length; idx++) {
    const [cname, chex] = COLOR_PRESETS[idx]
    const x1 = startX + idx * (swatchSize + gap)
    const x2 = x1 + swatchSize
    const selected = chex.toUpperCase() === engine.playerColor.toUpperCase()
    const pts = regularPolygonPoints(
      (x1 + x2) / 2,
      sy + swatchSize / 2,
      swatchSize * 0.46,
      8,
      Math.PI / 8
    )
    drawPolygon(ctx, pts, {
      fill: chex,
      stroke: selected ? '#FFFFFF' : '#334155',
      lineWidth: selected ? 3 : 1.5,
    })
    engine.clickRegions.push([x1, sy, x2, sy + swatchSize, () => engine.setPlayerColor(chex, cname)])
  }

  // 커스텀 컬러 피커 & 모드 전환 & 도감 버튼
  drawButton(
    ctx,
    engine,
    ARENA_CX - 285,
    376,
    ARENA_CX - 105,
    412,
    '직접 색상 고르기 (C)',
    '#1E293B',
    engine.playerColor,
    TEXT_COLOR,
    () => engine.openCustomColorPicker(),
    10
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX - 95,
    376,
    ARENA_CX + 135,
    412,
    `모드(M): ${engine.modeLabel()}`,
    '#1E293B',
    GOLD_COLOR,
    GOLD_COLOR,
    () => engine.cycleGameMode(),
    9
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX + 145,
    376,
    ARENA_CX + 285,
    412,
    '장애물 15종 도감 (G)',
    '#1E293B',
    CYAN_COLOR,
    CYAN_COLOR,
    () => engine.openGuideFromTitle(),
    10
  )

  // 조작 안내 카드
  drawRect(ctx, 118, 430, CANVAS_WIDTH - 118, 560, {
    fill: '#0D1326',
    stroke: '#24315A',
    lineWidth: 1.5,
  })
  const controls = [
    ['8방향 이동 / 조준', 'WASD  또는  방향키 (↑↓←→)  ·  모바일 왼쪽 조이스틱'],
    ['8방향 대쉬 (무적 관통!)', 'Space / Shift / 모바일 DASH  (관통 시 PERFECT DASH + 충전!)'],
    ['즉시 뒤쪽(180°) 백대쉬', 'F  또는  Ctrl  /  모바일 BACK  (등 뒤로 즉시 회피!)'],
    ['원버튼 즉시 대쉬 / 화면', 'Q·E·Z·X / 숫자패드 1~9   ·   F11 (전체화면 전환)'],
  ]
  for (let i = 0; i < controls.length; i++) {
    const [k, v] = controls[i]
    const cy = 450 + i * 27
    drawText(ctx, 142, cy, `▪ ${k}`, {
      fill: engine.playerHighlight,
      size: 10,
      bold: true,
      align: 'left',
    })
    drawText(ctx, 332, cy, v, {
      fill: TEXT_COLOR,
      size: 10,
      align: 'left',
      maxWidth: CANVAS_WIDTH - 118 - 344,
    })
  }

  // 게임 시작 버튼
  drawButton(
    ctx,
    engine,
    ARENA_CX - 150,
    578,
    ARENA_CX + 150,
    632,
    '▶  게임 시작 (SPACE / ENTER)',
    engine.playerColor,
    engine.playerHighlight,
    '#0B0F1E',
    () => engine.startGame(),
    14
  )
}

function renderPauseOverlay(ctx, engine) {
  drawRect(ctx, 180, 124, CANVAS_WIDTH - 180, CANVAS_HEIGHT - 96, {
    fill: '#111830',
    stroke: engine.playerColor,
    lineWidth: 2.5,
  })
  drawText(ctx, ARENA_CX, 168, '일시정지 (PAUSED)', {
    fill: TEXT_COLOR,
    size: 24,
    bold: true,
  })
  drawText(ctx, ARENA_CX, 202, '숫자키 1~0 또는 아래 버튼으로 정팔각형 색상 변경 가능', {
    fill: SUBTEXT_COLOR,
    size: 10,
  })

  const sw = 28
  const gap = 8
  const tw = COLOR_PRESETS.length * sw + (COLOR_PRESETS.length - 1) * gap
  const sx = ARENA_CX - tw / 2
  const sy = 224
  for (let idx = 0; idx < COLOR_PRESETS.length; idx++) {
    const [cname, chex] = COLOR_PRESETS[idx]
    const x1 = sx + idx * (sw + gap)
    const x2 = x1 + sw
    const pts = regularPolygonPoints((x1 + x2) / 2, sy + sw / 2, sw * 0.46, 8, Math.PI / 8)
    const sel = chex.toUpperCase() === engine.playerColor.toUpperCase()
    drawPolygon(ctx, pts, {
      fill: chex,
      stroke: sel ? '#FFFFFF' : '#334155',
      lineWidth: sel ? 2.5 : 1,
    })
    engine.clickRegions.push([x1, sy, x2, sy + sw, () => engine.setPlayerColor(chex, cname)])
  }

  drawButton(
    ctx,
    engine,
    ARENA_CX - 140,
    274,
    ARENA_CX + 140,
    314,
    '계속하기 (P / SPACE)',
    engine.playerColor,
    engine.playerHighlight,
    '#0B0F1E',
    () => engine.togglePause(),
    12
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX - 140,
    326,
    ARENA_CX + 140,
    366,
    '직접 색상 선택 (C)',
    '#1E293B',
    engine.playerColor,
    TEXT_COLOR,
    () => engine.openCustomColorPicker(),
    11
  )
  const fsLabel = engine.isFullscreen ? '창모드로 전환 (F11)' : '전체화면으로 전환 (F11)'
  drawButton(
    ctx,
    engine,
    ARENA_CX - 140,
    378,
    ARENA_CX + 140,
    418,
    fsLabel,
    '#1E293B',
    '#64748B',
    TEXT_COLOR,
    () => engine.toggleFullscreen(),
    11
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX - 140,
    430,
    ARENA_CX + 140,
    470,
    '장애물 15종 도감 (G)',
    '#1E293B',
    CYAN_COLOR,
    CYAN_COLOR,
    () => engine.openGuideFromPause(),
    11
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX - 140,
    482,
    ARENA_CX - 8,
    522,
    '다시 시작 (R)',
    '#1E293B',
    GOLD_COLOR,
    GOLD_COLOR,
    () => engine.startGame(),
    10
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX + 8,
    482,
    ARENA_CX + 140,
    522,
    '타이틀로',
    '#1E293B',
    DANGER_COLOR,
    DANGER_COLOR,
    () => engine.goTitle(),
    10
  )
}

function renderGuideOverlay(ctx, engine) {
  drawRect(ctx, 36, 70, CANVAS_WIDTH - 36, CANVAS_HEIGHT - 22, {
    fill: '#0F172E',
    stroke: CYAN_COLOR,
    lineWidth: 2.5,
  })
  drawText(ctx, ARENA_CX, 98, '장애물 15종 도감', {
    fill: CYAN_COLOR,
    size: 18,
    bold: true,
  })
  drawText(
    ctx,
    ARENA_CX,
    124,
    '팁: 대쉬 무적으로 통과 시 콤보 + 충전  ·  11~15번은 하드 즉시 / 일반 웨이브 6~8 출현',
    { fill: GOLD_COLOR, size: 9, bold: true }
  )

  const colW = 250
  const gapX = 12
  const rowH = 76
  const gapY = 9
  const startX = (CANVAS_WIDTH - (colW * 3 + gapX * 2)) / 2

  for (let idx = 0; idx < OBSTACLE_INFO.length; idx++) {
    const [key, name, color, desc] = OBSTACLE_INFO[idx]
    const col = idx % 3
    const row = Math.floor(idx / 3)
    const x1 = startX + col * (colW + gapX)
    const y1 = 148 + row * (rowH + gapY)
    const x2 = x1 + colW
    const y2 = y1 + rowH
    const isHardExtra = HARD_EXTRA_TYPES.includes(key)
    drawRect(ctx, x1, y1, x2, y2, {
      fill: isHardExtra ? '#181D3D' : '#16203E',
      stroke: isHardExtra ? '#6D28D9' : '#283663',
      lineWidth: 1.5,
    })
    const pts = regularPolygonPoints(x1 + 22, y1 + rowH / 2, 11, 8, Math.PI / 8)
    drawPolygon(ctx, pts, { fill: color, stroke: '#FFFFFF', lineWidth: 1.4 })
    drawText(ctx, x1 + 42, y1 + 24, `${idx + 1}. ${name}`, {
      fill: color,
      size: 10,
      bold: true,
      align: 'left',
      maxWidth: colW - 48,
    })
    drawText(ctx, x1 + 42, y1 + 50, desc, {
      fill: TEXT_COLOR,
      size: 9,
      align: 'left',
      maxWidth: colW - 48,
    })
  }

  drawButton(
    ctx,
    engine,
    ARENA_CX - 110,
    594,
    ARENA_CX + 110,
    634,
    '닫기 (ESC / G / SPACE)',
    CYAN_COLOR,
    '#BAE6FD',
    '#0B0F1E',
    () => engine.closeGuide(),
    11
  )
}

function renderGameOverOverlay(ctx, engine) {
  drawRect(ctx, 180, 130, CANVAS_WIDTH - 180, CANVAS_HEIGHT - 110, {
    fill: '#121830',
    stroke: DANGER_COLOR,
    lineWidth: 2.5,
  })
  drawText(ctx, ARENA_CX, 178, 'GAME OVER', {
    fill: DANGER_COLOR,
    size: 30,
    bold: true,
  })
  drawText(ctx, ARENA_CX, 224, `FINAL SCORE   ${formatNumber(engine.score)}`, {
    fill: GOLD_COLOR,
    size: 20,
    bold: true,
  })
  drawText(
    ctx,
    ARENA_CX,
    256,
    `BEST SCORE: ${formatNumber(engine.highScore)}   ·   도달 웨이브: WAVE ${engine.wave}`,
    { fill: SUBTEXT_COLOR, size: 11 }
  )

  const stats = [
    ['생존 시간', `${engine.elapsed.toFixed(1)}초`],
    ['최대 콤보', `x${engine.maxCombo}`],
    ['퍼펙트 대쉬(관통/아슬아슬)', `${engine.perfectDashes}회`],
    ['총 대쉬 / 백대쉬', `${engine.totalDashes}회 / ${engine.backDashes}회`],
    ['에너지 크리스탈 수집', `${engine.crystalsCollected}개`],
  ]
  drawRect(ctx, 230, 282, CANVAS_WIDTH - 230, 444, {
    fill: '#0D1326',
    stroke: '#24315A',
    lineWidth: 1.5,
  })
  for (let i = 0; i < stats.length; i++) {
    const [label, val] = stats[i]
    const y = 304 + i * 29
    drawText(ctx, 254, y, label, { fill: SUBTEXT_COLOR, size: 10, align: 'left' })
    drawText(ctx, CANVAS_WIDTH - 254, y, val, {
      fill: TEXT_COLOR,
      size: 10,
      bold: true,
      align: 'right',
    })
  }

  drawButton(
    ctx,
    engine,
    ARENA_CX - 165,
    468,
    ARENA_CX + 15,
    514,
    '다시 도전 (R / 클릭)',
    engine.playerColor,
    engine.playerHighlight,
    '#0B0F1E',
    () => engine.startGame(),
    11
  )
  drawButton(
    ctx,
    engine,
    ARENA_CX + 25,
    468,
    ARENA_CX + 165,
    514,
    '타이틀 / 색상변경',
    '#1E293B',
    SUBTEXT_COLOR,
    TEXT_COLOR,
    () => engine.goTitle(),
    10
  )
}
