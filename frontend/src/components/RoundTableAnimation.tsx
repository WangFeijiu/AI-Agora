import React, { useMemo, useState, useEffect } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { DebateRound } from '../types/debate'
import { getModelThemeColor } from '../config/theme'

// ── Model Logo Configuration ──────────────────────────────────────────────────

const MODEL_LOGOS: Record<string, { abbr: string; version: string; vendor: string }> = {
  'glm-4-flash':              { abbr: 'GLM',  version: '4 Flash',    vendor: '智谱AI' },
  'glm-5.1':                  { abbr: 'GLM',  version: '5.1',        vendor: '智谱AI' },
  'MiniMax-M2.5-highspeed':   { abbr: 'MM',   version: 'M2.5',       vendor: 'MiniMax' },
  'kimi-k2-thinking':         { abbr: 'KIMI', version: 'K2',         vendor: 'Moonshot' },
  'claude-opus-4-6':          { abbr: 'CLD',  version: 'Opus 4.6',   vendor: 'Anthropic' },
  'claude-opus-4-6-thinking': { abbr: 'CLD',  version: 'Opus 4.6 T', vendor: 'Anthropic' },
  'claude-sonnet-4-6':        { abbr: 'CLD',  version: 'Son 4.6',    vendor: 'Anthropic' },
  'claude-3-opus':            { abbr: 'CLD',  version: '3 Opus',     vendor: 'Anthropic' },
  'gpt-5.4':                  { abbr: 'GPT',  version: '5.4',        vendor: 'OpenAI' },
  'gpt-4':                    { abbr: 'GPT',  version: '4',          vendor: 'OpenAI' },
  'gpt-4-turbo':              { abbr: 'GPT',  version: '4 Turbo',    vendor: 'OpenAI' },
  'gemini-pro':               { abbr: 'GEM',  version: 'Pro',        vendor: 'Google' },
}

function getLogoConfig(modelId: string) {
  return MODEL_LOGOS[modelId] || { abbr: modelId.slice(0, 3).toUpperCase(), version: '', vendor: '' }
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface RoleConfig {
  name: string
  modelId: string
  icon: string
  color: string
  roleName?: string
}

type Phase = 'waiting' | 'active' | 'complete'

interface RoleState {
  role: string
  status: 'idle' | 'active' | 'complete'
  content: string
  streamingContent: string
  rebuttalId: string | null
  config: RoleConfig
}

interface Position {
  x: number
  y: number
  angle: number
}

interface Props {
  debateRounds: DebateRound[]
  rebuttalBuffer: Map<string, string>
  isDebating: boolean
  debateLoading: boolean
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function extractRoleConfigs(rounds: DebateRound[]): RoleConfig[] {
  const roleMap = new Map<string, RoleConfig>()
  for (const round of rounds) {
    for (const reb of round.rebuttals) {
      const parts = reb.modelId?.split(':')
      if (parts && parts.length >= 2) {
        const modelId = parts[0]
        const roleName = parts.slice(1).join(':')
        if (!roleMap.has(roleName)) {
          roleMap.set(roleName, {
            name: roleName,
            modelId,
            icon: reb.icon || '💬',
            color: reb.color || getModelThemeColor(modelId),
            roleName,
          })
        }
      } else if (reb.modelId && !roleMap.has(reb.modelId)) {
        roleMap.set(reb.modelId, {
          name: reb.modelId,
          modelId: reb.modelId,
          icon: reb.icon || '💬',
          color: reb.color || getModelThemeColor(reb.modelId),
        })
      }
    }
  }
  return Array.from(roleMap.values())
}

function derivePhase(
  rounds: DebateRound[],
  buffer: Map<string, string>,
  isDebating: boolean,
  loading: boolean,
  roleConfigs: RoleConfig[]
): Phase {
  if (loading && rounds.length === 0) return 'waiting'
  const latest = rounds[rounds.length - 1]
  if (!latest) return 'waiting'

  const completed = new Set<string>()
  const streaming = new Set<string>()
  for (const r of latest.rebuttals) {
    const parts = r.modelId?.split(':')
    if (parts && parts.length >= 2) {
      const key = parts.slice(1).join(':')
      if (r.isComplete) completed.add(key)
      else if (buffer.has(r.id)) streaming.add(key)
    } else if (r.modelId) {
      if (r.isComplete) completed.add(r.modelId)
      else if (buffer.has(r.id)) streaming.add(r.modelId)
    }
  }

  if (completed.size === roleConfigs.length && roleConfigs.length > 0) return 'complete'
  if (streaming.size > 0 || isDebating) return 'active'
  return 'waiting'
}

function computeRoleStates(
  rounds: DebateRound[],
  buffer: Map<string, string>,
  roleConfigs: RoleConfig[]
): RoleState[] {
  if (rounds.length === 0) {
    return roleConfigs.map((cfg) => ({
      role: cfg.name,
      status: 'idle' as const,
      content: '',
      streamingContent: '',
      rebuttalId: null,
      config: cfg,
    }))
  }

  const latest = rounds[rounds.length - 1]

  return roleConfigs.map((cfg) => {
    // Accumulate content from ALL rounds for this role
    let allContent = ''
    for (const round of rounds) {
      const reb = round.rebuttals.find((r) => {
        if (cfg.roleName) {
          const parts = r.modelId?.split(':')
          return parts && parts.length >= 2 && parts.slice(1).join(':') === cfg.roleName
        }
        return r.modelId === cfg.modelId
      })
      if (reb?.content) {
        if (allContent) allContent += '\n\n---\n\n'
        allContent += `**第 ${round.roundNumber} 轮**\n\n${reb.content}`
      }
    }

    const latestReb = latest.rebuttals.find((r) => {
      if (cfg.roleName) {
        const parts = r.modelId?.split(':')
        return parts && parts.length >= 2 && parts.slice(1).join(':') === cfg.roleName
      }
      return r.modelId === cfg.modelId
    })

    if (!latestReb) {
      return { role: cfg.name, status: 'idle' as const, content: allContent, streamingContent: '', rebuttalId: null, config: cfg }
    }

    const streaming = buffer.get(latestReb.id) || ''
    const status = latestReb.isComplete ? 'complete' : streaming ? 'active' : 'idle'
    return { role: cfg.name, status, content: allContent, streamingContent: streaming, rebuttalId: latestReb.id, config: cfg }
  })
}

function computePositions(count: number, cx: number, cy: number, radius: number): Position[] {
  const startAngle = -Math.PI / 2
  const step = (2 * Math.PI) / count
  return Array.from({ length: count }, (_, i) => {
    const angle = startAngle + i * step
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle), angle }
  })
}

// ── Sub-components ────────────────────────────────────────────────────────────

function TableDecoration({ size }: { size: number }) {
  const cx = size / 2
  const cy = size / 2
  const r = size / 2 - 4
  const prefersReduced = useReducedMotion()

  const tickMarks = useMemo(() => {
    const marks: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = []
    for (let i = 0; i < 48; i++) {
      const a = (i * 2 * Math.PI) / 48 - Math.PI / 2
      const major = i % 6 === 0
      const ir = r - (major ? 18 : 10)
      marks.push({
        x1: cx + ir * Math.cos(a), y1: cy + ir * Math.sin(a),
        x2: cx + r * Math.cos(a),  y2: cy + r * Math.sin(a),
        major,
      })
    }
    return marks
  }, [cx, cy, r])

  return (
    <>
      {/* Outer glow */}
      <div style={{
        position: 'absolute', inset: '-12%', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(0,212,255,0.08) 0%, transparent 70%)',
        animation: prefersReduced ? 'none' : 'rt-tableGlow 4s ease-in-out infinite',
        pointerEvents: 'none',
      }} />

      {/* Dashed outer ring */}
      <div style={{
        position: 'absolute', inset: '-4%', borderRadius: '50%',
        border: '1.5px dashed rgba(0,212,255,0.12)', pointerEvents: 'none',
      }} />

      {/* Dotted inner ring */}
      <div style={{
        position: 'absolute', inset: '8%', borderRadius: '50%',
        border: '2px dotted rgba(168,85,247,0.1)', pointerEvents: 'none',
      }} />

      {/* Main table circle */}
      <div style={{
        position: 'absolute', inset: 0, borderRadius: '50%',
        background: 'radial-gradient(circle at 40% 35%, #1a1a3e 0%, #0d0d24 60%, #080818 100%)',
        border: '2px solid rgba(0,212,255,0.25)',
        boxShadow: '0 0 40px rgba(0,212,255,0.08), inset 0 0 60px rgba(0,0,0,0.5)',
      }} />

      {/* Grid pattern */}
      <div style={{
        position: 'absolute', inset: 0, borderRadius: '50%',
        backgroundImage: 'linear-gradient(rgba(0,212,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,212,255,0.03) 1px, transparent 1px)',
        backgroundSize: '20px 20px', pointerEvents: 'none',
      }} />

      {/* SVG tick marks + inner rings */}
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} viewBox={`0 0 ${size} ${size}`}>
        {tickMarks.map((m, i) => (
          <line key={i} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}
            stroke={m.major ? 'rgba(0,212,255,0.2)' : 'rgba(0,212,255,0.08)'}
            strokeWidth={m.major ? 1.5 : 0.5} />
        ))}
        <circle cx={cx} cy={cy} r={r * 0.84} fill="none" stroke="rgba(168,85,247,0.1)" strokeWidth="2" strokeDasharray="4 6" />
        <circle cx={cx} cy={cy} r={r * 0.68} fill="none" stroke="rgba(0,212,255,0.06)" strokeWidth="1" strokeDasharray="2 8" />
      </svg>

      {/* Ripple pulses */}
      {!prefersReduced && [0, 1.5, 3].map((delay, i) => (
        <div key={i} style={{
          position: 'absolute', inset: '15%', borderRadius: '50%',
          border: `1px solid ${['rgba(0,212,255,0.3)', 'rgba(168,85,247,0.2)', 'rgba(0,212,255,0.15)'][i]}`,
          animation: `rt-rippleExpand ${4 + i * 0.5}s ease-out infinite`,
          animationDelay: `${delay}s`, pointerEvents: 'none',
        }} />
      ))}

      {/* Rotating conic ring */}
      {!prefersReduced && (
        <div style={{
          position: 'absolute', inset: '30%', borderRadius: '50%',
          background: 'conic-gradient(from 0deg, transparent 0%, rgba(0,212,255,0.1) 25%, transparent 50%, rgba(168,85,247,0.08) 75%, transparent 100%)',
          animation: 'rt-ringRotate 6s linear infinite', pointerEvents: 'none',
        }} />
      )}

      {/* Core glow */}
      <div style={{
        position: 'absolute', inset: '38%', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(0,212,255,0.15) 0%, transparent 70%)',
        animation: prefersReduced ? 'none' : 'rt-corePulse 3s ease-in-out infinite',
        pointerEvents: 'none',
      }} />

      {/* Center dot */}
      <div style={{
        position: 'absolute', top: '50%', left: '50%',
        width: 12, height: 12, marginTop: -6, marginLeft: -6, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(0,212,255,0.8) 0%, rgba(0,212,255,0.3) 100%)',
        animation: prefersReduced ? 'none' : 'rt-centerPulse 2s ease-in-out infinite',
        pointerEvents: 'none',
      }} />
    </>
  )
}

function ModelNode({ config, status, position, totalCount }: {
  config: RoleConfig
  status: 'idle' | 'active' | 'complete'
  position: Position
  totalCount: number
}) {
  const prefersReduced = useReducedMotion()
  const logo = getLogoConfig(config.modelId)
  const color = config.color
  const isActive = status === 'active'
  const isComplete = status === 'complete'
  const compact = totalCount > 4
  const nodeSize = compact ? 64 : 76
  const badgeSize = compact ? 48 : 58

  return (
    <motion.div
      initial={prefersReduced ? { opacity: 0.75 } : { scale: 0, opacity: 0 }}
      animate={{
        scale: isActive ? 1.18 : isComplete ? 0.92 : 1,
        opacity: isComplete ? 0.65 : isActive ? 1 : 0.75,
      }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      style={{
        position: 'absolute',
        left: position.x - nodeSize / 2,
        top: position.y - nodeSize / 2,
        width: nodeSize,
        height: nodeSize,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        animation: isActive && !prefersReduced
          ? 'rt-speakerPulse 2s ease-in-out infinite'
          : !isActive && !isComplete && !prefersReduced
            ? 'rt-idleBreathe 3s ease-in-out infinite'
            : 'none',
        ['--glow-color' as string]: color,
        zIndex: isActive ? 15 : 10,
      }}
    >
      {/* Border ring */}
      <div style={{
        width: nodeSize, height: nodeSize, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        border: `2.5px solid ${isActive ? color : isComplete ? `${color}88` : 'rgba(100,100,140,0.35)'}`,
        backgroundColor: isActive ? `${color}18` : 'transparent',
        transition: 'all 0.4s ease',
      }}>
        {/* Logo badge */}
        <div style={{
          width: badgeSize, height: badgeSize, borderRadius: '50%',
          background: `linear-gradient(135deg, ${color}dd, ${color}88)`,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          boxShadow: isActive ? `0 0 24px ${color}55` : 'none',
          transition: 'box-shadow 0.4s ease',
        }}>
          <span style={{
            fontSize: compact ? '0.9rem' : '1.05rem', fontWeight: 800, color: '#fff', lineHeight: 1,
            letterSpacing: '-0.5px', textShadow: '0 1px 3px rgba(0,0,0,0.4)',
          }}>
            {logo.abbr}
          </span>
          {logo.version && (
            <span style={{
              fontSize: '0.5rem', fontWeight: 500, color: 'rgba(255,255,255,0.85)',
              lineHeight: 1, marginTop: 2,
            }}>
              {logo.version}
            </span>
          )}
        </div>
      </div>

      {/* Vendor + role label */}
      <div style={{
        position: 'absolute', top: nodeSize + 3, left: '50%', transform: 'translateX(-50%)',
        textAlign: 'center', whiteSpace: 'nowrap', pointerEvents: 'none',
      }}>
        <div style={{ fontSize: compact ? '0.55rem' : '0.6rem', color: 'rgba(255,255,255,0.5)', fontWeight: 500 }}>
          {logo.vendor}
        </div>
        {config.roleName && (
          <div style={{ fontSize: compact ? '0.5rem' : '0.55rem', color, fontWeight: 600, marginTop: 1 }}>
            {config.roleName}
          </div>
        )}
      </div>

      {/* Active indicator dot */}
      {isActive && (
        <div style={{
          position: 'absolute', bottom: -1, right: -1,
          width: 10, height: 10, borderRadius: '50%',
          backgroundColor: color,
          animation: prefersReduced ? 'none' : 'rt-centerPulse 1s ease-in-out infinite',
          boxShadow: `0 0 6px ${color}`,
        }} />
      )}
    </motion.div>
  )
}

function SpeechBubble({ config, content, streamingContent, isActive, position, containerSize }: {
  config: RoleConfig
  content: string
  streamingContent: string
  isActive: boolean
  position: Position
  containerSize: number
}) {
  const prefersReduced = useReducedMotion()
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const display = streamingContent || content
  if (!display) return null

  // Auto-scroll to bottom when content changes
  React.useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [display])

  const cx = containerSize / 2
  const isRight = position.x >= cx
  const bubbleW = 220
  const bubbleH = 140

  // Extend outward from table center
  const extendDir = isRight ? 1 : -1
  const bubbleLeft = position.x + extendDir * 48 - (isRight ? 0 : bubbleW)
  const bubbleTop = Math.max(8, Math.min(position.y - bubbleH / 2, containerSize - bubbleH - 8))

  return (
    <AnimatePresence>
      <motion.div
        initial={prefersReduced ? {} : { opacity: 0, scale: 0.92, filter: 'blur(4px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={prefersReduced ? {} : { opacity: 0, scale: 0.92, filter: 'blur(4px)' }}
        transition={{ duration: 0.25 }}
        style={{
          position: 'absolute',
          left: bubbleLeft,
          top: bubbleTop,
          width: bubbleW,
          height: bubbleH,
          padding: '9px 13px',
          backgroundColor: 'rgba(12,12,30,0.93)',
          border: `1.5px solid ${config.color}44`,
          borderRadius: 10,
          boxShadow: `0 4px 20px rgba(0,0,0,0.45), 0 0 14px ${config.color}18`,
          backdropFilter: 'blur(8px)',
          zIndex: 20,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Role header */}
        <div style={{
          fontSize: '0.6rem', fontWeight: 700, color: config.color,
          marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.5px',
          flexShrink: 0,
        }}>
          {config.roleName || getLogoConfig(config.modelId).vendor}
        </div>

        <div ref={scrollRef} className="rt-bubble-scroll" style={{
          fontSize: '0.78rem', color: 'rgba(255,255,255,0.82)',
          lineHeight: 1.5, flex: 1, overflowY: 'auto', overflowX: 'hidden',
          wordBreak: 'break-word',
          minHeight: 0,
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}>
          {display}
          {isActive && (
            <span style={{
              display: 'inline-block', width: 2, height: 13,
              backgroundColor: config.color, marginLeft: 3, verticalAlign: 'text-bottom',
              animation: 'rt-cursorBlink 0.8s step-end infinite',
            }} />
          )}
        </div>

        {/* Arrow */}
        <div style={{
          position: 'absolute', top: 14,
          [isRight ? 'left' : 'right']: -6,
          width: 0, height: 0,
          [`border${isRight ? 'Left' : 'Right'}`]: `6px solid ${config.color}44`,
          [`border${isRight ? 'Right' : 'Left'}`]: '6px solid transparent',
          borderTop: '5px solid transparent',
          borderBottom: '5px solid transparent',
        }} />
      </motion.div>
    </AnimatePresence>
  )
}

function SVGConnections({ roleStates, positions, containerSize }: {
  roleStates: RoleState[]
  positions: Position[]
  containerSize: number
}) {
  const cx = containerSize / 2
  const cy = containerSize / 2

  const paths = useMemo(() => {
    const result: { key: string; d: string; color: string }[] = []
    const activeIndices = roleStates
      .map((rs, i) => (rs.status === 'active' ? i : -1))
      .filter((i) => i >= 0)

    for (const ai of activeIndices) {
      for (let i = 0; i < positions.length; i++) {
        if (i === ai) continue
        const from = positions[ai]
        const to = positions[i]
        const midX = (from.x + to.x) / 2
        const midY = (from.y + to.y) / 2
        const dx = midX - cx
        const dy = midY - cy
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const cpX = midX + (dx / dist) * 35
        const cpY = midY + (dy / dist) * 35
        result.push({
          key: `${ai}-${i}`,
          d: `M${from.x},${from.y} Q${cpX},${cpY} ${to.x},${to.y}`,
          color: roleStates[ai].config.color,
        })
      }
    }
    return result
  }, [roleStates, positions, cx, cy])

  if (paths.length === 0) return null

  return (
    <svg
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5 }}
      viewBox={`0 0 ${containerSize} ${containerSize}`}
    >
      {paths.map((p) => (
        <motion.path
          key={p.key}
          d={p.d}
          fill="none"
          stroke={p.color}
          strokeWidth={1}
          strokeOpacity={0.25}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, ease: 'easeInOut' }}
        />
      ))}
    </svg>
  )
}

function RoundCard({ round, roleConfigs }: { round: DebateRound; roleConfigs: RoleConfig[] }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const toggleExpand = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
      {round.rebuttals.map((reb) => {
        const parts = reb.modelId?.split(':')
        const modelId = parts?.[0] || reb.modelId
        const roleName = parts && parts.length >= 2 ? parts.slice(1).join(':') : undefined
        const cfg = roleConfigs.find(r => r.roleName ? r.roleName === roleName : r.modelId === modelId)
          || { name: reb.modelId, modelId, icon: reb.icon || '💬', color: reb.color || '#6b7280', roleName }
        const logo = getLogoConfig(modelId)
        const isExpanded = expanded.has(reb.id)

        return (
          <motion.div
            key={reb.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            style={{
              backgroundColor: 'rgba(12,12,30,0.85)',
              border: `1.5px solid ${cfg.color}33`,
              borderRadius: 12, padding: 14,
              backdropFilter: 'blur(4px)',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <div style={{
                width: 34, height: 34, borderRadius: '50%',
                background: `linear-gradient(135deg, ${cfg.color}dd, ${cfg.color}88)`,
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#fff', lineHeight: 1 }}>
                  {logo.abbr}
                </span>
                <span style={{ fontSize: '0.38rem', color: 'rgba(255,255,255,0.8)', lineHeight: 1 }}>
                  {logo.version}
                </span>
              </div>
              <div>
                <div style={{ fontWeight: 600, color: cfg.color, fontSize: '0.85rem' }}>
                  {logo.vendor} {logo.version}
                </div>
                {cfg.roleName && (
                  <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.45)' }}>
                    {cfg.roleName}
                  </div>
                )}
              </div>
            </div>

            {/* Content */}
            <div className="rt-card-scroll" style={{
              fontSize: '0.82rem', color: 'rgba(255,255,255,0.75)', lineHeight: 1.7,
              maxHeight: isExpanded ? 420 : 80,
              overflowY: isExpanded ? 'auto' : 'hidden',
              overflowX: 'hidden',
              wordBreak: 'break-word',
              transition: 'max-height 0.3s ease',
              padding: isExpanded ? '0 4px' : 0,
            }}>
              <div className="rt-card-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {reb.content || '暂无内容'}
                </ReactMarkdown>
              </div>
            </div>

            {/* Expand toggle */}
            {reb.content && reb.content.length > 80 && (
              <button
                onClick={() => toggleExpand(reb.id)}
                style={{
                  marginTop: 8, fontSize: '0.7rem', color: cfg.color,
                  background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0',
                  opacity: 0.8,
                }}
              >
                {isExpanded ? '收起 ↑' : '展开全文 ↓'}
              </button>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

function SummaryView({ debateRounds, roleConfigs }: { debateRounds: DebateRound[]; roleConfigs: RoleConfig[] }) {
  const [activeRound, setActiveRound] = useState(() =>
    debateRounds.length > 0 ? debateRounds[debateRounds.length - 1].roundNumber : 1
  )

  // Keep active round in sync when new rounds arrive
  useEffect(() => {
    if (debateRounds.length > 0) {
      const latest = debateRounds[debateRounds.length - 1].roundNumber
      setActiveRound(prev => Math.max(prev, latest))
    }
  }, [debateRounds.length])

  const currentRound = debateRounds.find(r => r.roundNumber === activeRound)

  return (
    <div style={{ marginTop: 20 }}>
      {/* Round tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {debateRounds.map(round => (
          <button
            key={round.roundNumber}
            onClick={() => setActiveRound(round.roundNumber)}
            style={{
              padding: '6px 16px',
              borderRadius: 8,
              fontSize: '0.85rem',
              fontWeight: 600,
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              backgroundColor: activeRound === round.roundNumber
                ? 'rgba(0,212,255,0.2)'
                : 'rgba(255,255,255,0.05)',
              color: activeRound === round.roundNumber ? '#00d4ff' : 'rgba(255,255,255,0.5)',
              boxShadow: activeRound === round.roundNumber
                ? '0 0 12px rgba(0,212,255,0.15)'
                : 'none',
            }}
          >
            第 {round.roundNumber} 轮
          </button>
        ))}
      </div>

      {/* Active round content */}
      {currentRound ? (
        <RoundCard round={currentRound} roleConfigs={roleConfigs} />
      ) : (
        <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.3)', padding: 40 }}>
          暂无内容
        </div>
      )}
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function RoundTableAnimation({
  debateRounds,
  rebuttalBuffer,
  isDebating,
  debateLoading,
}: Props) {
  const prefersReduced = useReducedMotion()
  const roleConfigs = useMemo(() => extractRoleConfigs(debateRounds), [debateRounds])
  const phase = useMemo(
    () => derivePhase(debateRounds, rebuttalBuffer, isDebating, debateLoading, roleConfigs),
    [debateRounds, rebuttalBuffer, isDebating, debateLoading, roleConfigs]
  )
  const roleStates = useMemo(
    () => computeRoleStates(debateRounds, rebuttalBuffer, roleConfigs),
    [debateRounds, rebuttalBuffer, roleConfigs]
  )

  const containerSize = Math.max(380, Math.min(560, roleConfigs.length * 130))
  const seatRadius = containerSize / 2 - (roleConfigs.length > 4 ? 20 : 30)
  const positions = useMemo(
    () => computePositions(roleConfigs.length, containerSize / 2, containerSize / 2, seatRadius),
    [roleConfigs.length, containerSize, seatRadius]
  )

  const getPhaseLabel = () => {
    if (phase === 'waiting') return '等待辩论开始...'
    if (phase === 'active') return '辩论进行中'
    return '辩论完成'
  }

  return (
    <div style={{
      width: '100%',
      minHeight: containerSize + 50,
      background: 'linear-gradient(145deg, #0a0a1a 0%, #0f172a 50%, #0a0a1a 100%)',
      borderRadius: 16, padding: '20px 16px',
      position: 'relative', overflow: 'hidden',
    }}>
      {/* Title */}
      <div style={{
        textAlign: 'center', marginBottom: 12,
        fontSize: '1.15rem', fontWeight: 700,
        color: 'rgba(255,255,255,0.9)',
        textShadow: '0 0 20px rgba(0,212,255,0.3)',
      }}>
        圆桌辩论
      </div>

      {phase === 'complete' ? (
        <SummaryView debateRounds={debateRounds} roleConfigs={roleConfigs} />
      ) : (
        <motion.div
          initial={prefersReduced ? {} : { scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          style={{
            position: 'relative',
            width: containerSize, height: containerSize,
            margin: '0 auto',
          }}
        >
          <TableDecoration size={containerSize} />

          {/* Phase label in center */}
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            fontSize: '0.8rem', fontWeight: 600,
            color: phase === 'active' ? '#00d4ff' : 'rgba(255,255,255,0.3)',
            textAlign: 'center', zIndex: 10, pointerEvents: 'none',
            textShadow: phase === 'active' ? '0 0 10px rgba(0,212,255,0.5)' : 'none',
          }}>
            {getPhaseLabel()}
          </div>

          <SVGConnections roleStates={roleStates} positions={positions} containerSize={containerSize} />

          {roleStates.map((rs, idx) => (
            <React.Fragment key={rs.role}>
              <ModelNode
                config={rs.config} status={rs.status}
                position={positions[idx]} totalCount={roleConfigs.length}
              />
              {rs.status !== 'idle' && (
                <SpeechBubble
                  config={rs.config} content={rs.content}
                  streamingContent={rs.streamingContent}
                  isActive={rs.status === 'active'}
                  position={positions[idx]} containerSize={containerSize}
                />
              )}
            </React.Fragment>
          ))}
        </motion.div>
      )}
    </div>
  )
}
