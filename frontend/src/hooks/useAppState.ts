/**
 * App-wide state management hook
 * Extracts all state, SSE handling, and API calls from App.tsx
 */
import { useState, useCallback, useEffect } from 'react'
import { useDebateSSE } from './useDebateSSE'
import type {
  Rebuttal,
  DebateRound,
  DebateModelChunkPayload,
  DebateModelEndPayload,
  DebateRoundStartPayload,
  DebateCompletePayload,
} from '../types'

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

  // Debate state
  const [debateMode, setDebateMode] = useState<'sequential' | 'concurrent'>('sequential')
  const [debateStrategy, setDebateStrategy] = useState<'free' | 'critical' | 'defensive'>('free')
  const [isDebating, setIsDebating] = useState(false)
  // 场景选择
  const [debateScenario, setDebateScenario] = useState<'multi_model' | 'single_model'>('multi_model')
  const [debateRounds, setDebateRounds] = useState<DebateRound[]>([])
  const [debateLoading, setDebateLoading] = useState(false)
  const [debateRebuttalBuffer, setDebateRebuttalBuffer] = useState<Map<string, string>>(new Map())
  const [currentDebateRound, setCurrentDebateRound] = useState(0)

  // Summary state
  const [summaryData, setSummaryData] = useState<{ rawMarkdown: string } | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [showSummary, setShowSummary] = useState(false)

  // Modals
  const [showModelSelector, setShowModelSelector] = useState(false)
  const [expanding, setExpanding] = useState(false)
  const [showAdminPanel, setShowAdminPanel] = useState(false)

  const toggleModel = useCallback((modelId: string) => {
    setSelectedModels(prev => {
      // 单模型圆桌模式：只能选择一个
      if (debateScenario === 'single_model') {
        if (prev.includes(modelId)) {
          // 如果点击已选中的，取消选择
          return []
        } else {
          // 如果点击未选中的，直接替换
          return [modelId]
        }
      }
      // 多模型辩论模式：可以多选
      return prev.includes(modelId)
        ? prev.filter(id => id !== modelId)
        : [...prev, modelId]
    })
  }, [debateScenario])

  // Debug exposure
  useEffect(() => {
    ;(window as any).debugDebate = { debateRounds, debateRebuttalBuffer, currentDebateRound, isDebating }
  }, [debateRounds, debateRebuttalBuffer, currentDebateRound, isDebating])

  // 切换场景时，清空模型选择
  useEffect(() => {
    setSelectedModels([])
  }, [debateScenario])

  // ── Submit handler ──────────────────────────────────────────────────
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

  // ── Debate SSE ──────────────────────────────────────────────────────
  useDebateSSE({
    sessionId: isDebating ? sessionId : null,
    debateMode,
    debateStrategy,
    debateScenario,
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
        if (ri === -1) updated.push({ roundNumber: p.roundNumber, rebuttals: [reb], timestamp: p.timestamp })
        else updated[ri] = { ...updated[ri], rebuttals: [...updated[ri].rebuttals, reb] }
        return updated
      })
      setDebateRebuttalBuffer(prev => { const m = new Map(prev); m.delete(p.rebuttalId); return m })
    },
    onRoundEnd: () => {},
    onComplete: () => { setIsDebating(false); setDebateLoading(false) },
    onError: (p) => { setIsDebating(false); setDebateLoading(false); alert(`辩论出错: ${p.error}`) },
  })

  // ── Debate handlers ─────────────────────────────────────────────────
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
    // Don't clear existing rounds for multi-round continuation
    if (debateRounds.length === 0) {
      setDebateRebuttalBuffer(new Map())
      setCurrentDebateRound(0)
    }
  }, [sessionId, debateRounds.length])

  // 单模型圆桌辩论
  const startSingleModelDebate = useCallback(async () => {
    if (!sessionId || selectedModels.length !== 1) return
    setDebateLoading(true)
    setIsDebating(true)
    setDebateRounds([])
    setDebateRebuttalBuffer(new Map())
    setCurrentDebateRound(0)

    try {
      const res = await fetch(`/api/session/${sessionId}/round-table`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: selectedModels[0], maxRounds: 1 }),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || '启动圆桌辩论失败')
      }
    } catch (e) {
      alert(`启动圆桌辩论失败: ${e instanceof Error ? e.message : '未知错误'}`)
      setIsDebating(false)
      setDebateLoading(false)
    }
  }, [sessionId, selectedModels])

  const stopDebate = useCallback(async () => {
    if (!sessionId) return
    try { await fetch(`/api/session/${sessionId}/stop`, { method: 'POST' }) } catch { /* ignore */ }
    setIsDebating(false)
  }, [sessionId])

  // ── Summary handler ─────────────────────────────────────────────────
  const generateSummary = useCallback(async () => {
    if (!sessionId || !Object.keys(modelResponses).length) return
    setSummaryLoading(true)
    setShowSummary(true)
    try {
      const res = await fetch(`/api/session/${sessionId}/summary`, { method: 'POST', headers: { 'Content-Type': 'application/json' } })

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

  // ── Expand handler ──────────────────────────────────────────────────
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

  // ── Save history handler ────────────────────────────────────────────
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

  // ── Grid helpers ────────────────────────────────────────────────────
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
    // Handlers
    handleSubmit, startDebate, startDebateWithRounds, startSingleModelDebate, stopDebate, generateSummary, expandModels, saveToHistory,
  }
}
