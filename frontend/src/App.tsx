import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useAppState } from './hooks/useAppState'
import { ResponseGrid } from './components/ResponseGrid'
import { DebateSection } from './components/DebateSection'
import { SummaryDrawer } from './components/SummaryDrawer'
import { SessionSidebar } from './components/SessionSidebar'
import { ModelConfigPanel } from './admin/ModelConfigPanel'
import { PromptEditor } from './admin/PromptEditor'
import { RoutingConfig } from './admin/RoutingConfig'
import { CostDashboard } from './components/CostDashboard'
import { PromptTemplateBar } from './components/PromptTemplateBar'
import { ModelCompare } from './components/ModelCompare'
import { HealthDashboard } from './admin/HealthDashboard'
import { BatchPanel } from './components/BatchPanel'
import { RoundTableAnimation } from './components/RoundTableAnimation'
import { RoleAssignment } from './components/RoleAssignment'
import { SharePage } from './components/SharePage'
import { FactionAssignment } from './components/FactionAssignment'

interface ModelResponse {
  modelId: string
  content: string
  streaming: boolean
  completed: boolean
}

function AdminPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'models' | 'templates' | 'routing' | 'health'>('models')
  const tabs = [
    { key: 'models' as const, label: '模型管理' },
    { key: 'templates' as const, label: 'Prompt 模板' },
    { key: 'routing' as const, label: '路由策略' },
    { key: 'health' as const, label: '健康监控' },
  ]
  return (
    <Modal onClose={onClose} title="管理后台" subtitle="配置模型、模板和路由策略" wide>
      <div className="flex gap-1 mb-4 border-b border-gray-700 pb-2">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-t-lg text-sm transition-colors ${tab === t.key ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="overflow-y-auto flex-1">
        {tab === 'models' && <ModelConfigPanel />}
        {tab === 'templates' && <PromptEditor />}
        {tab === 'routing' && <RoutingConfig />}
        {tab === 'health' && <HealthDashboard />}
      </div>
    </Modal>
  )
}

function Modal({ children, onClose, title, subtitle, wide }: {
  children: React.ReactNode; onClose: () => void; title: string; subtitle?: string; wide?: boolean
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement
    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
    firstFocusable?.focus()
    return () => { previousFocusRef.current?.focus() }
  }, [])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return }
    if (e.key !== 'Tab' || !dialogRef.current) return
    const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="modal-title" onKeyDown={handleKeyDown} ref={dialogRef}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className={`relative w-full ${wide ? 'max-w-3xl' : 'max-w-md'} bg-gray-800 rounded-xl shadow-2xl p-6 m-4 ${wide ? 'max-h-[80vh] overflow-hidden flex flex-col' : ''}`}>
        <div className="flex items-center justify-between mb-6">
          <div><h2 id="modal-title" className="text-2xl font-bold">{title}</h2>{subtitle && <p className="text-sm text-gray-400">{subtitle}</p>}</div>
          <button onClick={onClose} className="p-2 hover:bg-gray-700 rounded-lg transition-colors" aria-label="关闭">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const ACCESS_TOKEN = '123456'
const STORAGE_KEY = 'ai-agora-auth'

function AuthGate({ children }: { children: React.ReactNode }) {
  const [authenticated, setAuthenticated] = useState(() => localStorage.getItem(STORAGE_KEY) === ACCESS_TOKEN)
  const [input, setInput] = useState('')
  const [error, setError] = useState(false)

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY)
    setAuthenticated(false)
  }

  // Expose logout on window for App to use
  useEffect(() => {
    if (authenticated) (window as any).__agoraLogout = logout
  }, [authenticated])

  if (authenticated) return <>{children}</>

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (input === ACCESS_TOKEN) {
      localStorage.setItem(STORAGE_KEY, ACCESS_TOKEN)
      setAuthenticated(true)
      setError(false)
    } else {
      setError(true)
    }
  }

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center">
      <div className="bg-gray-800 rounded-2xl p-8 w-full max-w-sm shadow-2xl">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-white">AI 决策与辩论协作系统</h1>
          <p className="text-gray-400 text-sm mt-2">请输入访问口令</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            value={input}
            onChange={e => { setInput(e.target.value); setError(false) }}
            placeholder="访问口令"
            autoFocus
            className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-center text-lg tracking-widest"
          />
          {error && (
            <p className="text-red-400 text-sm text-center">口令错误，请重试</p>
          )}
          <button
            type="submit"
            className="w-full px-4 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 rounded-lg font-medium text-white transition-all"
          >
            进入系统
          </button>
        </form>
      </div>
    </div>
  )
}

function App() {
  if (window.location.pathname.startsWith('/share/')) return <SharePage />

  const s = useAppState()
  const hasResponses = s.hasResponses
  const [showHistory, setShowHistory] = useState(false)
  const [showCosts, setShowCosts] = useState(false)
  const [showCompare, setShowCompare] = useState(false)
  const [showBatch, setShowBatch] = useState(false)

  const isRoundTable = s.debateScenario === 'round_table'
  const isFactionDebate = s.debateScenario === 'faction_debate'
  const isDebateMode = isRoundTable || isFactionDebate

  // Round table submit validation
  const canStartRoundTable = s.selectedModels.length >= 1 && !!s.question.trim() && (() => {
    if (s.rtMode === 'unified') return !!s.rtUnifiedRole
    if (s.rtMode === 'free') {
      if (s.selectedModels.length === 1) {
        return s.rtSingleModelRoles.length >= 2
      }
      return s.selectedModels.every(id => !!s.rtFreeAssignments[id])
    }
    return true // default mode
  })()

  // Faction debate submit validation
  const canStartFactionDebate = s.selectedModels.length >= 2 && !!s.question.trim() && (() => {
    if (!s.selectedModels.every(id => !!s.factionAssignments[id])) return false
    const factionNames = new Set(s.selectedModels.map(id => s.factionAssignments[id]?.name))
    return factionNames.size >= 2
  })()

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="border-b border-gray-800 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">AI 决策与辩论协作系统</h1>
            <p className="text-gray-400 text-sm mt-2">多模型并发回答、辩论与决策支持</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setShowBatch(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
              批量问答
            </button>
            <button onClick={() => setShowCosts(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              成本
            </button>
            <button onClick={() => setShowHistory(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              会话历史
            </button>
            <button onClick={() => s.setShowAdminPanel(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              管理后台
            </button>
            <button onClick={() => { if ((window as any).__agoraLogout) (window as any).__agoraLogout() }}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              退出
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto p-8 max-w-7xl">
        {/* 场景选择 */}
        <div className="bg-gray-800 rounded-lg p-6 shadow-lg mb-6">
          <h3 className="text-lg font-semibold mb-4">选择讨论模式</h3>
          <div className="flex flex-wrap gap-4">
            <button
              onClick={() => s.setDebateScenario('multi_model')}
              disabled={s.loading || s.streaming}
              className={`flex-1 min-w-[200px] px-6 py-4 rounded-lg border-2 transition-all ${
                s.debateScenario === 'multi_model'
                  ? 'border-blue-500 bg-blue-900/30'
                  : 'border-gray-600 bg-gray-700 hover:border-gray-500'
              } disabled:opacity-50`}
            >
              <div className="text-xl mb-1">🤖</div>
              <div className="font-medium">多模型辩论</div>
              <div className="text-xs text-gray-400 mt-1">多个模型互相辩论，取长补短</div>
            </button>

            <button
              onClick={() => s.setDebateScenario('round_table')}
              disabled={s.loading || s.streaming}
              className={`flex-1 min-w-[200px] px-6 py-4 rounded-lg border-2 transition-all ${
                s.debateScenario === 'round_table'
                  ? 'border-green-500 bg-green-900/30'
                  : 'border-gray-600 bg-gray-700 hover:border-gray-500'
              } disabled:opacity-50`}
            >
              <div className="text-xl mb-1">🤝</div>
              <div className="font-medium">圆桌会谈</div>
              <div className="text-xs text-gray-400 mt-1">多模型角色协作，专家视角讨论</div>
            </button>

            <button
              onClick={() => s.setDebateScenario('faction_debate')}
              disabled={s.loading || s.streaming}
              className={`flex-1 min-w-[200px] px-6 py-4 rounded-lg border-2 transition-all ${
                s.debateScenario === 'faction_debate'
                  ? 'border-red-500 bg-red-900/30'
                  : 'border-gray-600 bg-gray-700 hover:border-gray-500'
              } disabled:opacity-50`}
            >
              <div className="text-xl mb-1">⚔️</div>
              <div className="font-medium">辩论赛</div>
              <div className="text-xs text-gray-400 mt-1">多阵营对抗辩论，Meta裁判评分</div>
            </button>
          </div>
        </div>

        {/* Question Form */}
        <div className="bg-gray-800 rounded-xl p-6 shadow-lg mb-6">
          <form onSubmit={isRoundTable ? (e) => { e.preventDefault(); s.startRoundTableSession() } : isFactionDebate ? (e) => { e.preventDefault(); s.startFactionDebateSession() } : s.handleSubmit} className="space-y-5">
            {/* 模型选择 */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-3">
                选择模型（可多选）
              </label>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,220px))] gap-3">
                {s.AVAILABLE_MODELS.map((model, idx) => {
                  const isSelected = s.selectedModels.includes(model.id)
                  const isDisabled = s.loading || s.streaming
                  const colorIdx = idx % 8
                  const colors = [
                    { border: 'border-blue-500', bg: 'bg-blue-900/30' },
                    { border: 'border-green-500', bg: 'bg-green-900/30' },
                    { border: 'border-purple-500', bg: 'bg-purple-900/30' },
                    { border: 'border-orange-500', bg: 'bg-orange-900/30' },
                    { border: 'border-pink-500', bg: 'bg-pink-900/30' },
                    { border: 'border-cyan-500', bg: 'bg-cyan-900/30' },
                    { border: 'border-yellow-500', bg: 'bg-yellow-900/30' },
                    { border: 'border-red-500', bg: 'bg-red-900/30' },
                  ][colorIdx]

                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => s.toggleModel(model.id)}
                      disabled={isDisabled}
                      className={`px-4 py-3 rounded-lg border-2 transition-all text-left
                        ${isSelected
                          ? `${colors.border} ${colors.bg}`
                          : 'border-gray-600 bg-gray-700 hover:border-gray-500'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      <div className="font-medium text-sm">{model.name}</div>
                      <div className="text-xs text-gray-400 mt-0.5">{model.provider}</div>
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <p className="text-xs text-gray-500">
                  已选择 {s.selectedModels.length} 个模型{isDebateMode && s.selectedModels.length < (isFactionDebate ? 2 : 1) && `（${isFactionDebate ? '辩论赛需要至少 2 个' : '请至少选择 1 个'}模型）`}
                </p>
                <div className="flex gap-3">
                  {s.selectedModels.length > 0 && (
                    <button type="button" onClick={() => s.setSelectedModels([])} className="text-xs text-gray-400 hover:text-white">
                      清除选择
                    </button>
                  )}
                  {!isRoundTable && s.question.trim() && (
                    <button type="button" onClick={async () => {
                      try {
                        const res = await fetch('/api/routing/recommend', {
                          method: 'POST', headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ question: s.question })
                        })
                        const data = await res.json()
                        if (data.recommendedModels?.length) {
                          s.setSelectedModels(data.recommendedModels)
                        }
                      } catch {}
                    }} className="text-xs text-blue-400 hover:text-blue-300">
                      智能推荐模型
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 圆桌角色分配 (Tab 2 only) */}
            {isRoundTable && s.selectedModels.length >= 1 && (
              <div className="bg-gray-750 rounded-lg p-4 border border-gray-700">
                <label className="block text-sm font-medium text-gray-300 mb-3">
                  圆桌模式设置
                </label>
                <RoleAssignment
                  selectedModels={s.selectedModels}
                  availableModels={s.AVAILABLE_MODELS}
                  mode={s.rtMode}
                  onModeChange={s.setRtMode}
                  unifiedRole={s.rtUnifiedRole}
                  onUnifiedRoleChange={s.setRtUnifiedRole}
                  freeAssignments={s.rtFreeAssignments}
                  onFreeAssignmentsChange={s.setRtFreeAssignments}
                  singleModelRoles={s.rtSingleModelRoles}
                  onSingleModelRolesChange={s.setRtSingleModelRoles}
                  disabled={s.loading || s.streaming}
                />
                <div className="mt-4 flex items-center gap-4">
                  <label className="text-sm text-gray-400">讨论轮次</label>
                  <select
                    value={s.rtMaxRounds}
                    onChange={e => s.setRtMaxRounds(Number(e.target.value))}
                    disabled={s.loading || s.streaming}
                    className="px-3 py-1.5 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-green-500"
                  >
                    {[1, 2, 3].map(n => (
                      <option key={n} value={n}>{n} 轮</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 阵营分配 (Tab 3 only) */}
            {isFactionDebate && s.selectedModels.length >= 2 && (
              <div className="bg-gray-750 rounded-lg p-4 border border-gray-700">
                <label className="block text-sm font-medium text-gray-300 mb-3">
                  阵营分配
                </label>
                <FactionAssignment
                  selectedModels={s.selectedModels}
                  availableModels={s.AVAILABLE_MODELS}
                  assignments={s.factionAssignments}
                  onAssignmentsChange={s.setFactionAssignments}
                  disabled={s.loading || s.streaming}
                />
                <div className="mt-4 flex items-center gap-4">
                  <label className="text-sm text-gray-400">辩论轮次</label>
                  <select
                    value={s.fdMaxRounds}
                    onChange={e => s.setFdMaxRounds(Number(e.target.value))}
                    disabled={s.loading || s.streaming}
                    className="px-3 py-1.5 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-red-500"
                  >
                    {[1, 2, 3].map(n => (
                      <option key={n} value={n}>{n} 轮</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 问题输入 */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">输入你的问题</label>
              {!isRoundTable && !isFactionDebate && <PromptTemplateBar onApply={(text) => s.setQuestion(text)} />}
              <div className={!isRoundTable && !isFactionDebate ? 'mt-4' : ''}>
                <textarea
                  value={s.question}
                  onChange={e => s.setQuestion(e.target.value)}
                  placeholder="例如：人工智能会取代人类工作吗？"
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 min-h-[80px] resize-none placeholder-gray-500"
                  disabled={s.loading || s.streaming}
                />
              </div>
            </div>

            {/* 提交按钮 */}
            {isFactionDebate ? (
              <button
                type="submit"
                disabled={
                  s.loading || s.streaming ||
                  !s.question.trim() ||
                  s.selectedModels.length < 2 ||
                  !canStartFactionDebate
                }
                className="w-full px-6 py-3 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-700 hover:to-orange-700 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-all shadow-lg hover:shadow-xl"
              >
                {s.loading ? '创建会话中...' : s.streaming ? '辩论赛进行中...' : '开始辩论赛'}
              </button>
            ) : isRoundTable ? (
              <button
                type="submit"
                disabled={
                  s.loading || s.streaming ||
                  !s.question.trim() ||
                  s.selectedModels.length < 1 ||
                  !canStartRoundTable
                }
                className="w-full px-6 py-3 bg-gradient-to-r from-green-600 to-teal-600 hover:from-green-700 hover:to-teal-700 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-all shadow-lg hover:shadow-xl"
              >
                {s.loading ? '创建会话中...' : s.streaming ? '圆桌讨论中...' : '开始圆桌会谈'}
              </button>
            ) : (
              <button
                type="submit"
                disabled={
                  s.loading || s.streaming ||
                  !s.question.trim() ||
                  s.selectedModels.length === 0
                }
                className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-all shadow-lg hover:shadow-xl"
              >
                {s.loading ? '创建会话中...' : s.streaming
                  ? `${s.selectedModels.length} 个模型回答中...`
                  : '开始提问'}
              </button>
            )}
          </form>
        </div>

        {/* Tab 1: 多模型辩论 — Response Grid + Debate Section */}
        {!isRoundTable && hasResponses && (
          <div>
            <ResponseGrid models={s.AVAILABLE_MODELS} selectedModels={s.selectedModels} responses={s.modelResponses} errors={s.modelErrors} tokenCounts={s.modelTokenCounts} />
            {Object.values(s.modelResponses).filter((r: any) => r.completed).length >= 2 && !s.streaming && (
              <div className="mt-4 flex justify-center">
                <button onClick={() => setShowCompare(!showCompare)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${showCompare ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-700 hover:bg-gray-600'}`}>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                  {showCompare ? '隐藏对比' : '模型对比'}
                </button>
              </div>
            )}
            {showCompare && (
              <div className="mt-4 bg-gray-800 rounded-lg p-4">
                <ModelCompare
                  modelIds={Object.keys(s.modelResponses).filter(id => s.modelResponses[id]?.content)}
                  modelNames={Object.fromEntries(s.AVAILABLE_MODELS.map((m: any) => [m.id, m.name]))}
                  responses={Object.fromEntries(
                    Object.entries(s.modelResponses).map(([id, r]: [string, any]) => [id, { content: r.content, completed: r.completed }])
                  )}
                />
              </div>
            )}
          </div>
        )}

        {!isRoundTable && hasResponses && !s.streaming && (
          <DebateSection debateMode={s.debateMode} debateStrategy={s.debateStrategy} debateRounds={s.debateRounds} rebuttalBuffer={s.debateRebuttalBuffer}
            isDebating={s.isDebating} debateLoading={s.debateLoading} selectedCount={s.selectedModels.length}
            hasEmptyOutputs={s.hasEmptyOutputs} availableModels={s.AVAILABLE_MODELS}
            onStartDebate={s.startDebate} onStartDebateWithRounds={s.startDebateWithRounds}
            onStopDebate={s.stopDebate} onModeChange={s.setDebateMode} onStrategyChange={s.setDebateStrategy}
          />
        )}

        {/* Tab 2/3: RoundTableAnimation */}
        {isDebateMode && s.debateRounds.length > 0 && (
          <RoundTableAnimation
            debateRounds={s.debateRounds}
            rebuttalBuffer={s.debateRebuttalBuffer}
            isDebating={s.isDebating}
            debateLoading={s.debateLoading}
          />
        )}

        {/* Summary Button */}
        {(isDebateMode ? s.debateRounds.length > 0 : hasResponses) && !s.streaming && !s.debateLoading && !s.isDebating && (
          <div className="mt-8 flex gap-3">
            <button onClick={() => s.summaryData ? s.setShowSummary(true) : s.generateSummary()} disabled={s.summaryLoading}
              className="flex-1 px-6 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 disabled:from-gray-600 disabled:to-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              {s.summaryLoading ? '分析中...' : s.summaryData ? '查看决策建议' : '生成决策建议'}
            </button>
            <button onClick={s.saveToHistory}
              className="px-6 py-4 bg-gray-700 hover:bg-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
              保存历史
            </button>
            <button onClick={async () => {
              if (!s.sessionId) return
              try {
                const res = await fetch(`/api/sessions/${s.sessionId}/share`, { method: 'POST' })
                const data = await res.json()
                const url = `${window.location.origin}/share/${data.shareId}`
                await navigator.clipboard.writeText(url)
                alert('分享链接已复制到剪贴板！\n链接 7 天内有效')
              } catch { alert('分享失败') }
            }}
              className="px-6 py-4 bg-gray-700 hover:bg-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
              分享
            </button>
          </div>
        )}

        {/* Magic FAB */}
        {!isRoundTable && s.sessionId && !s.streaming && (
          <button onClick={() => s.setShowModelSelector(true)} disabled={s.expanding}
            className="fixed bottom-8 right-8 z-40 w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-full shadow-lg hover:shadow-xl transition-all flex items-center justify-center animate-bounce" title="召唤更多模型">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
          </button>
        )}

        {/* Modals */}
        {s.showAdminPanel && <AdminPanel onClose={() => s.setShowAdminPanel(false)} />}
        {showCosts && (
          <Modal onClose={() => setShowCosts(false)} title="成本追踪" subtitle="模型 API 消耗统计" wide>
            <CostDashboard />
          </Modal>
        )}
        {showBatch && (
          <Modal onClose={() => setShowBatch(false)} title="批量问答" subtitle="上传 CSV 文件批量执行" wide>
            <BatchPanel availableModels={s.AVAILABLE_MODELS} onClose={() => setShowBatch(false)} />
          </Modal>
        )}
        {s.showModelSelector && (
          <Modal onClose={() => s.setShowModelSelector(false)} title="召唤更多验证" subtitle="选择要添加的 AI 模型">
            <div className="space-y-3">
              {s.AVAILABLE_MODELS.map(model => {
                const isSelected = s.selectedModels.includes(model.id)
                const isCurrent = s.modelResponses[model.id]?.completed
                return (
                  <button key={model.id} onClick={() => { if (!isSelected) s.expandModels([model.id]) }} disabled={isSelected || isCurrent}
                    className={`w-full px-4 py-3 rounded-lg border-2 transition-all flex items-center justify-between
                      ${isSelected ? 'border-green-500 bg-green-900/20' : isCurrent ? 'border-gray-600 bg-gray-700/50 opacity-50' : 'border-gray-600 hover:border-blue-500 hover:bg-gray-700'}`}>
                    <div className="text-left"><div className="font-medium">{model.name}</div><div className="text-xs text-gray-400">{model.provider}</div></div>
                    {isSelected && <span className="text-green-400 text-sm">已添加</span>}
                    {isCurrent && <span className="text-gray-500 text-sm">已有回答</span>}
                  </button>
                )
              })}
            </div>
          </Modal>
        )}

        <SummaryDrawer show={s.showSummary} loading={s.summaryLoading} data={s.summaryData}
          onClose={() => s.setShowSummary(false)}
          onCopy={() => { if (s.summaryData) { navigator.clipboard.writeText(`问题: ${s.question}\n\n${s.summaryData.rawMarkdown}`); alert('已复制到剪贴板') } }} />

        <SessionSidebar
          isOpen={showHistory}
          onClose={() => setShowHistory(false)}
          onRestoreSession={(session) => {
            s.setQuestion(session.question)
            const outputs = session.model_outputs || {}
            const restoredResponses: Record<string, ModelResponse> = {}
            Object.entries(outputs).forEach(([modelId, content]) => {
              restoredResponses[modelId] = {
                modelId,
                content,
                streaming: false,
                completed: true,
              }
            })
            if (Object.keys(restoredResponses).length > 0) {
              const hook = s as any
              hook.setModelResponses(restoredResponses)
              const modelIds = Object.keys(outputs)
              hook.setSelectedModels(modelIds)
            }
            setShowHistory(false)
          }}
        />
      </main>
    </div>
  )
}

export { AuthGate }
export default App
