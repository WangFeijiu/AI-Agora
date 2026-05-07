/**
 * App-wide state management hook
 * Tab 1: 多模型辩论 (multi_model) — competitive debate
 * Tab 2: 圆桌会谈 (round_table) — collaborative multi-model discussion
 * Tab 3: 辩论赛 (faction_debate) — multi-faction debate
 */
import { useState, useCallback, useEffect, useRef } from 'react'
import { useDebateSSE } from './useDebateSSE'
import type {
  Rebuttal,
  DebateRound,
  DebateModelChunkPayload,
  DebateModelEndPayload,
  DebateRoundStartPayload,
  RoundTableRoleParam,
  FactionPreset,
} from '../types'
import type { RoundTableRoleMode } from '../components/RoleAssignment'

export interface ModelResponse {
  modelId: string
  content: string
  streaming: boolean
  completed: boolean
}

export const AVAILABLE_MODELS = [
  { id: 'glm-4-flash', name: 'GLM-4-Flash', provider: '智谱AI' },
  { id: 'MiniMax-M2.5-highspeed', name: 'MiniMax M2.5', provider: 'MiniMax' },
  { id: 'kimi-k2-thinking', name: 'Kimi K2 Thinking', provider: 'Kimi' },
  { id: 'claude-opus-4-6', name: 'Claude Opus 4.6', provider: 'Anthropic' },
  { id: 'claude-opus-4-6-thinking', name: 'Claude Opus 4.6 Thinking', provider: 'Anthropic' },
  { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'Anthropic' },
  { id: 'gpt-5.4', name: 'GPT-5.4', provider: 'OpenAI' },
]

export function useAppState() {
  const [question, setQuestion] = useState('')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [selectedModels, setSelectedModels] = useState<string[]>(['glm-4-flash'])
  const [modelResponses, setModelResponses] = useState<Record<string, ModelResponse>>({})
  const [modelErrors, setModelErrors] = useState<Record<string, string>>({})
  const [modelTokenCounts, setModelTokenCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [hasEmptyOutputs, setHasEmptyOutputs] = useState(false)

  // Debate state (Tab 1)
  const [debateMode, setDebateMode] = useState<'sequential' | 'concurrent'>('sequential')
  const [debateStrategy, setDebateStrategy] = useState<'free' | 'critical' | 'defensive'>('free')
  const [isDebating, setIsDebating] = useState(false)
  const [debateScenario, setDebateScenario] = useState<'multi_model' | 'round_table' | 'faction_debate'>('multi_model')
  const [debateRounds, setDebateRounds] = useState<DebateRound[]>([])
  const [debateLoading, setDebateLoading] = useState(false)
  const [debateRebuttalBuffer, setDebateRebuttalBuffer] = useState<Map<string, string>>(new Map())
  const [currentDebateRound, setCurrentDebateRound] = useState(0)

  // Round table state (Tab 2)
  const [rtMode, setRtMode] = useState<RoundTableRoleMode>('default')
  const [rtUnifiedRole, setRtUnifiedRole] = useState<RoundTableRoleParam | null>(null)
  const [rtFreeAssignments, setRtFreeAssignments] = useState<Record<string, RoundTableRoleParam | null>>({})
  // Single model multi-role: when only 1 model is selected in free mode
  const [rtSingleModelRoles, setRtSingleModelRoles] = useState<RoundTableRoleParam[]>([])
  const [rtMaxRounds, setRtMaxRounds] = useState(2)

  // Faction debate state (Tab 3)
  const [factionAssignments, setFactionAssignments] = useState<Record<string, FactionPreset | null>>({})
  const [fdMaxRounds, setFdMaxRounds] = useState(2)

  // Summary state
  const [summaryData, setSummaryData] = useState<{ rawMarkdown: string } | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [showSummary, setShowSummary] = useState(false)

  // Modals
  const [showModelSelector, setShowModelSelector] = useState(false)
  const [expanding, setExpanding] = useState(false)
  const [showAdminPanel, setShowAdminPanel] = useState(false)

  // Both tabs use multi-select
  const toggleModel = useCallback((modelId: string) => {
    setSelectedModels(prev =>
      prev.includes(modelId)
        ? prev.filter(id => id !== modelId)
        : [...prev, modelId]
    )
  }, [])

  // Debug exposure
  useEffect(() => {
    ;(window as any).debugDebate = { debateRounds, debateRebuttalBuffer, currentDebateRound, isDebating }
  }, [debateRounds, debateRebuttalBuffer, currentDebateRound, isDebating])

  // Clear selection when switching tabs
  useEffect(() => {
    setSelectedModels([])
    setDebateRounds([])
    setDebateRebuttalBuffer(new Map())
  }, [debateScenario])

  // ── Submit handler (Tab 1: multi_model) ──────────────────────────
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (!question.trim() || selectedModels.length === 0) return

    setLoading(true)
    setModelResponses({})
    setModelErrors({})
    setModelTokenCounts({})
    setHasEmptyOutputs(false)

    const initial: Record<string, ModelResponse> = {}
    selectedModels.forEach(id => { initial[id] = { modelId: id, content: '', streaming: false, completed: false } })
    setModelResponses(initial)

    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, modelIds: selectedModels, mode: selectedModels.length > 1 ? 'multi' : 'single' }),
      })
      const data = await res.json()
      const sid = data.session_id || data.sessionId
      setSessionId(sid)
      setLoading(false)
      setStreaming(true)

      const es = new EventSource(`/api/session/${sid}/stream`)

      es.addEventListener('model:stream:chunk', (event) => {
        try {
          const d = JSON.parse(event.data)
          if (d.chunk && d.modelId) {
            setModelResponses(prev => ({
              ...prev,
              [d.modelId]: { ...prev[d.modelId], content: prev[d.modelId].content + d.chunk, streaming: true, completed: d.isComplete || false },
            }))
            if (d.tokenCount) {
              setModelTokenCounts(prev => ({ ...prev, [d.modelId]: d.tokenCount }))
            }
          }
        } catch { /* ignore parse errors */ }
      })

      es.addEventListener('state:change', (event) => {
        try {
          const d = JSON.parse(event.data)
          if (d.to === 'completed') {
            es.close()
            setStreaming(false)
            setModelResponses(prev => {
              const updated = { ...prev }
              const empty: string[] = []
              Object.keys(updated).forEach(id => {
                updated[id] = { ...updated[id], streaming: false, completed: true }
                if (!updated[id].content?.trim()) empty.push(id)
              })
              if (empty.length > 0) {
                setHasEmptyOutputs(true)
                const names = empty.map(id => AVAILABLE_MODELS.find(m => m.id === id)?.name || id).join('、')
                alert(`⚠️ 以下模型未生成回答：${names}\n\n可能原因：\n1. API Token已耗尽\n2. API密钥配置错误\n3. 网络连接问题`)
              }
              return updated
            })
          }
        } catch { /* ignore */ }
      })

      es.addEventListener('model:stream:error', (event) => {
        try {
          const d = JSON.parse(event.data)
          if (d.modelId) setModelErrors(prev => ({ ...prev, [d.modelId]: d.error || '未知错误' }))
          if (d.error?.includes('余额不足') || d.error?.includes('token已耗尽')) {
            alert(`⚠️ ${d.modelId || '某个模型'} Token已耗尽！\n\n请充值后重试。`)
          }
        } catch { /* ignore */ }
      })

      es.addEventListener('model:stream:end', (event) => {
        try {
          const d = JSON.parse(event.data)
          if (d.modelId && d.tokenCount) {
            setModelTokenCounts(prev => ({ ...prev, [d.modelId]: d.tokenCount }))
          }
        } catch { /* ignore */ }
      })

      es.onerror = () => { es.close(); setStreaming(false) }
    } catch {
      setLoading(false)
      setStreaming(false)
    }
  }, [question, selectedModels])

  // ── Debate SSE (Tab 1 only) ──────────────────────────────────────
  useDebateSSE({
    sessionId: isDebating ? sessionId : null,
    debateMode,
    strategy: debateStrategy,
    onRoundStart: (p: DebateRoundStartPayload) => { setCurrentDebateRound(p.roundNumber); setDebateLoading(false) },
    onModelStart: (p) => {
      setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.set(p.rebuttalId, ''); return m })
      const roundNum = p.roundNumber || currentDebateRound
      setDebateRounds(prev => {
        const updated = [...prev]
        const ri = updated.findIndex(r => r.roundNumber === roundNum)
        const reb: Rebuttal = { id: p.rebuttalId, modelId: p.modelId, targetModelId: p.targetModelId || null, content: '', quotedText: null, timestamp: p.timestamp || new Date().toISOString(), isComplete: false }
        if (ri === -1) { updated.push({ roundNumber: roundNum, rebuttals: [reb], timestamp: p.timestamp || new Date().toISOString() }) }
        else if (!updated[ri].rebuttals.some(r => r.id === p.rebuttalId)) { updated[ri] = { ...updated[ri], rebuttals: [...updated[ri].rebuttals, reb] } }
        return updated
      })
    },
    onModelChunk: (p: DebateModelChunkPayload) => {
      setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.set(p.rebuttalId, (m.get(p.rebuttalId) || '') + p.chunk); return m })
    },
    onModelEnd: (p: DebateModelEndPayload) => {
      const reb: Rebuttal = { id: p.rebuttalId, modelId: p.modelId, targetModelId: null, content: p.content, quotedText: null, timestamp: p.timestamp, isComplete: true }
      setDebateRounds(prev => {
        const updated = [...prev]
        const ri = updated.findIndex(r => r.roundNumber === p.roundNumber)
        if (ri === -1) {
          updated.push({ roundNumber: p.roundNumber, rebuttals: [reb], timestamp: p.timestamp })
        } else {
          const rebuttals = [...updated[ri].rebuttals]
          const idx = rebuttals.findIndex(r => r.id === p.rebuttalId)
          if (idx !== -1) rebuttals[idx] = reb
          else rebuttals.push(reb)
          updated[ri] = { ...updated[ri], rebuttals }
        }
        return updated
      })
      setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.delete(p.rebuttalId); return m })
    },
    onRoundEnd: () => {},
    onComplete: () => { setIsDebating(false); setDebateLoading(false) },
    onError: (p) => { setIsDebating(false); setDebateLoading(false); alert(`辩论出错: ${p.error}`) },
  })

  // ── Debate handlers (Tab 1) ──────────────────────────────────────
  const startDebate = useCallback(() => {
    if (!sessionId) return
    setDebateLoading(true)
    setIsDebating(true)
    setDebateRounds([])
    setDebateRebuttalBuffer(new Map())
    setCurrentDebateRound(0)
  }, [sessionId])

  const startDebateWithRounds = useCallback((rounds: number) => {
    if (!sessionId) return
    setDebateLoading(true)
    setIsDebating(true)
    if (debateRounds.length === 0) {
      setDebateRebuttalBuffer(new Map())
      setCurrentDebateRound(0)
    }
  }, [sessionId, debateRounds.length])

  const stopDebate = useCallback(async () => {
    if (!sessionId) return
    try { await fetch(`/api/session/${sessionId}/stop`, { method: 'POST' }) } catch { /* ignore */ }
    setIsDebating(false)
  }, [sessionId])

  // ── Round table session (Tab 2) ──────────────────────────────────
  const sessionRef = useRef<string | null>(null)

  const startRoundTableSession = useCallback(async () => {
    if (!question.trim() || selectedModels.length < 1) return

    // Build assignments based on mode
    let assignments: { modelId: string; role: RoundTableRoleParam }[] = []
    if (rtMode === 'unified') {
      if (!rtUnifiedRole) {
        alert('请选择一个统一角色')
        return
      }
      assignments = selectedModels.map(id => ({ modelId: id, role: rtUnifiedRole }))
    } else if (rtMode === 'free') {
      if (selectedModels.length === 1) {
        // Single model with multiple roles
        const modelId = selectedModels[0]
        if (rtSingleModelRoles.length < 2) {
          alert('单模型圆桌需要至少分配 2 个角色')
          return
        }
        assignments = rtSingleModelRoles.map(role => ({ modelId, role }))
      } else {
        // Multi-model: every model picks a role from freeAssignments
        for (const id of selectedModels) {
          const role = rtFreeAssignments[id]
          if (!role) {
            alert(`请为 ${AVAILABLE_MODELS.find(m => m.id === id)?.name || id} 分配角色`)
            return
          }
          assignments.push({ modelId: id, role })
        }
      }
    } else {
      // default mode: each model uses its own name as role
      assignments = selectedModels.map(id => {
        const model = AVAILABLE_MODELS.find(m => m.id === id)
        return {
          modelId: id,
          role: {
            name: model?.name || id,
            description: '以自身身份参与讨论',
            icon: '🤖',
            color: '#3b82f6',
          },
        }
      })
    }

    setLoading(true)
    setDebateRounds([])
    setDebateRebuttalBuffer(new Map())
    setCurrentDebateRound(0)

    try {
      // Step 1: Create session
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, modelIds: selectedModels, mode: 'multi' }),
      })
      const data = await res.json()
      const sid = data.session_id || data.sessionId
      setSessionId(sid)
      sessionRef.current = sid
      setLoading(false)
      setIsDebating(true)
      setDebateLoading(true)

      // Step 2: Start multi-model round table
      const rtRes = await fetch(`/api/session/${sid}/multi-round-table`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignments,
          maxRounds: rtMaxRounds,
        }),
      })
      if (!rtRes.ok) {
        const e = await rtRes.json()
        throw new Error(e.detail || '启动圆桌会谈失败')
      }

      // Step 3: Parse SSE stream
      const reader = rtRes.body?.getReader()
      if (!reader) throw new Error('No response body')

      const decoder = new TextDecoder()
      let buffer = ''
      let currentEvent = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim()
            continue
          }
          if (!line.startsWith('data:')) { currentEvent = ''; continue }
          const payload = line.slice(5).trim()
          if (!payload) { currentEvent = ''; continue }
          const etype = currentEvent
          currentEvent = ''
          if (!etype) continue
          try {
            const evt = JSON.parse(payload)

            if (etype === 'debate:round:start') {
              setCurrentDebateRound(evt.roundNumber)
              setDebateLoading(false)
            } else if (etype === 'debate:model:start') {
              const rid = evt.rebuttalId
              setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.set(rid, ''); return m })
              setDebateRounds(prev => {
                const updated = [...prev]
                const rn = evt.roundNumber || 1
                const ri = updated.findIndex(r => r.roundNumber === rn)
                const reb: Rebuttal = {
                  id: rid, modelId: evt.modelId, targetModelId: null,
                  content: '', quotedText: null,
                  timestamp: evt.timestamp || new Date().toISOString(),
                  isComplete: false, icon: evt.icon, color: evt.color,
                }
                if (ri === -1) { updated.push({ roundNumber: rn, rebuttals: [reb], timestamp: evt.timestamp || new Date().toISOString() }) }
                else if (!updated[ri].rebuttals.some(r => r.id === rid)) { updated[ri] = { ...updated[ri], rebuttals: [...updated[ri].rebuttals, reb] } }
                return updated
              })
            } else if (etype === 'debate:model:chunk') {
              const rid = evt.rebuttalId
              const chunk = evt.chunk || ''
              setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.set(rid, (m.get(rid) || '') + chunk); return m })
            } else if (etype === 'debate:model:end') {
              const rid = evt.rebuttalId
              const reb: Rebuttal = {
                id: rid, modelId: evt.modelId, targetModelId: null,
                content: evt.content || '', quotedText: null,
                timestamp: evt.timestamp, isComplete: true,
                icon: evt.icon, color: evt.color,
              }
              setDebateRounds(prev => {
                const updated = [...prev]
                const rn = evt.roundNumber || 1
                const ri = updated.findIndex(r => r.roundNumber === rn)
                if (ri === -1) updated.push({ roundNumber: rn, rebuttals: [reb], timestamp: evt.timestamp })
                else {
                  const rebuttals = [...updated[ri].rebuttals]
                  const idx = rebuttals.findIndex(r => r.id === rid)
                  if (idx !== -1) rebuttals[idx] = reb
                  else rebuttals.push(reb)
                  updated[ri] = { ...updated[ri], rebuttals }
                }
                return updated
              })
              setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.delete(rid); return m })
            } else if (etype === 'debate:complete') {
              setIsDebating(false)
              setDebateLoading(false)
            } else if (etype === 'debate:error') {
              setIsDebating(false)
              setDebateLoading(false)
              alert(`圆桌会谈出错: ${evt.error}`)
            }
          } catch { /* skip malformed JSON */ }
        }
      }
    } catch (e) {
      alert(`启动圆桌会谈失败: ${e instanceof Error ? e.message : '未知错误'}`)
      setIsDebating(false)
      setDebateLoading(false)
      setLoading(false)
    }
  }, [question, selectedModels, rtMode, rtUnifiedRole, rtFreeAssignments, rtSingleModelRoles, rtMaxRounds])

  // ── Faction debate session (Tab 3) ──────────────────────────────────
  const startFactionDebateSession = useCallback(async () => {
    if (!question.trim() || selectedModels.length < 2) return

    const assignments: { modelId: string; faction: FactionPreset }[] = []
    const factionNames = new Set<string>()
    for (const id of selectedModels) {
      const faction = factionAssignments[id]
      if (!faction) {
        alert(`请为 ${AVAILABLE_MODELS.find(m => m.id === id)?.name || id} 分配阵营`)
        return
      }
      assignments.push({ modelId: id, faction })
      factionNames.add(faction.name)
    }
    if (factionNames.size < 2) {
      alert('至少需要 2 个不同阵营')
      return
    }

    setLoading(true)
    setDebateRounds([])
    setDebateRebuttalBuffer(new Map())
    setCurrentDebateRound(0)

    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, modelIds: selectedModels, mode: 'multi' }),
      })
      const data = await res.json()
      const sid = data.session_id || data.sessionId
      setSessionId(sid)
      setLoading(false)
      setIsDebating(true)
      setDebateLoading(true)

      const rtRes = await fetch(`/api/session/${sid}/faction-debate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignments, maxRounds: fdMaxRounds }),
      })
      if (!rtRes.ok) {
        const e = await rtRes.json()
        throw new Error(e.detail || '启动辩论赛失败')
      }

      const reader = rtRes.body?.getReader()
      if (!reader) throw new Error('No response body')

      const decoder = new TextDecoder()
      let buffer = ''
      let currentEvent = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim()
            continue
          }
          if (!line.startsWith('data:')) { currentEvent = ''; continue }
          const payload = line.slice(5).trim()
          if (!payload) { currentEvent = ''; continue }
          const etype = currentEvent
          currentEvent = ''
          if (!etype) continue
          try {
            const evt = JSON.parse(payload)

            if (etype === 'debate:round:start') {
              setCurrentDebateRound(evt.roundNumber)
              setDebateLoading(false)
            } else if (etype === 'debate:model:start') {
              const rid = evt.rebuttalId
              setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.set(rid, ''); return m })
              setDebateRounds(prev => {
                const updated = [...prev]
                const rn = evt.roundNumber || 1
                const ri = updated.findIndex(r => r.roundNumber === rn)
                const reb: Rebuttal = {
                  id: rid, modelId: evt.modelId, targetModelId: null,
                  content: '', quotedText: null,
                  timestamp: evt.timestamp || new Date().toISOString(),
                  isComplete: false, icon: evt.icon, color: evt.color,
                }
                if (ri === -1) { updated.push({ roundNumber: rn, rebuttals: [reb], timestamp: evt.timestamp || new Date().toISOString() }) }
                else if (!updated[ri].rebuttals.some(r => r.id === rid)) { updated[ri] = { ...updated[ri], rebuttals: [...updated[ri].rebuttals, reb] } }
                return updated
              })
            } else if (etype === 'debate:model:chunk') {
              const rid = evt.rebuttalId
              const chunk = evt.chunk || ''
              setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.set(rid, (m.get(rid) || '') + chunk); return m })
            } else if (etype === 'debate:model:end') {
              const rid = evt.rebuttalId
              const reb: Rebuttal = {
                id: rid, modelId: evt.modelId, targetModelId: null,
                content: evt.content || '', quotedText: null,
                timestamp: evt.timestamp, isComplete: true,
                icon: evt.icon, color: evt.color,
              }
              setDebateRounds(prev => {
                const updated = [...prev]
                const rn = evt.roundNumber || 1
                const ri = updated.findIndex(r => r.roundNumber === rn)
                if (ri === -1) updated.push({ roundNumber: rn, rebuttals: [reb], timestamp: evt.timestamp })
                else {
                  const rebuttals = [...updated[ri].rebuttals]
                  const idx = rebuttals.findIndex(r => r.id === rid)
                  if (idx !== -1) rebuttals[idx] = reb
                  else rebuttals.push(reb)
                  updated[ri] = { ...updated[ri], rebuttals }
                }
                return updated
              })
              setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.delete(rid); return m })
            } else if (etype === 'debate:complete') {
              setIsDebating(false)
              setDebateLoading(false)
            } else if (etype === 'debate:error') {
              setIsDebating(false)
              setDebateLoading(false)
              alert(`辩论赛出错: ${evt.error}`)
            }
          } catch { /* skip malformed JSON */ }
        }
      }
    } catch (e) {
      alert(`启动辩论赛失败: ${e instanceof Error ? e.message : '未知错误'}`)
      setIsDebating(false)
      setDebateLoading(false)
      setLoading(false)
    }
  }, [question, selectedModels, factionAssignments, fdMaxRounds])

  // ── Summary handler ──────────────────────────────────────────────
  const generateSummary = useCallback(async () => {
    if (!sessionId) return
    setSummaryLoading(true)
    setShowSummary(true)
    try {
      const url = debateScenario === 'faction_debate'
        ? `/api/session/${sessionId}/faction-summary`
        : `/api/session/${sessionId}/summary`
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' } })

      // 先克隆响应，避免流被消费
      const resClone = res.clone()

      if (!res.ok) {
        // Try to parse JSON error, fallback to text
        let errorMsg = '生成决策建议失败'
        try {
          const e = await res.json()
          errorMsg = e.detail || e.message || errorMsg
        } catch {
          const text = await resClone.text()
          errorMsg = text.substring(0, 200) || errorMsg
        }
        throw new Error(errorMsg)
      }
      const data = await res.json()
      setSummaryData({ rawMarkdown: data.summary || '综合分析报告已生成' })
    } catch (e) {
      alert(`生成决策建议失败: ${e instanceof Error ? e.message : '未知错误'}`)
      setShowSummary(false)
    } finally { setSummaryLoading(false) }
  }, [sessionId, modelResponses])

  // ── Expand handler ───────────────────────────────────────────────
  const expandModels = useCallback(async (newModels: string[]) => {
    setExpanding(true)
    setShowModelSelector(false)
    try {
      setSelectedModels(prev => [...new Set([...prev, ...newModels])])
      if (sessionId) {
        await fetch(`/api/session/${sessionId}/expand`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modelIds: newModels }),
        })
      }
    } catch { /* ignore */ }
    finally { setExpanding(false) }
  }, [sessionId])

  // ── Save history handler ─────────────────────────────────────────
  const saveToHistory = useCallback(async () => {
    if (!sessionId) return
    try {
      const res = await fetch(`/api/history?session_id=${sessionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = await res.json()
      if (data.success) {
        alert('已保存到历史记录')
        return true
      }
    } catch (e) {
      console.error('Failed to save history:', e)
    }
    return false
  }, [sessionId])

  // ── Grid helpers ─────────────────────────────────────────────────
  const getGridCols = () => {
    const n = selectedModels.length
    if (n <= 1) return 'grid-cols-1'
    if (n === 2) return 'sm:grid-cols-1 md:grid-cols-2'
    if (n === 3) return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
    if (n === 4) return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
    if (n <= 6) return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
    return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
  }

  const hasResponses = Object.keys(modelResponses).length > 0

  return {
    // State
    question, setQuestion, selectedModels, toggleModel,
    modelResponses, modelErrors, modelTokenCounts, loading, streaming, hasEmptyOutputs,
    debateMode, setDebateMode, debateStrategy, setDebateStrategy, isDebating, debateRounds, debateLoading,
    debateRebuttalBuffer, currentDebateRound,
    debateScenario, setDebateScenario,
    summaryData, summaryLoading, showSummary, setShowSummary,
    showModelSelector, setShowModelSelector, expanding, showAdminPanel, setShowAdminPanel,
    hasResponses, getGridCols, AVAILABLE_MODELS,
    sessionId,
    setModelResponses, setSelectedModels,
    // Round table (Tab 2)
    rtMode, setRtMode, rtUnifiedRole, setRtUnifiedRole,
    rtFreeAssignments, setRtFreeAssignments, rtSingleModelRoles, setRtSingleModelRoles,
    rtMaxRounds, setRtMaxRounds,
    // Faction debate (Tab 3)
    factionAssignments, setFactionAssignments, fdMaxRounds, setFdMaxRounds,
    // Handlers
    handleSubmit, startDebate, startDebateWithRounds, startRoundTableSession, startFactionDebateSession, stopDebate, generateSummary, expandModels, saveToHistory,
  }
}
