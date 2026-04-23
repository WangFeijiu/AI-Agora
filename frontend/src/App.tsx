import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useAppState } from './hooks/useAppState'
import { ResponseGrid } from './components/ResponseGrid'
import { DebateSection } from './components/DebateSection'
import { SummaryDrawer } from './components/SummaryDrawer'
import { HistoryDrawer } from './components/HistoryDrawer'
import { ModelConfigPanel } from './admin/ModelConfigPanel'
import { PromptEditor } from './admin/PromptEditor'
import { RoutingConfig } from './admin/RoutingConfig'

interface ModelResponse {
  modelId: string
  content: string
  streaming: boolean
  completed: boolean
}

// 单模型圆桌展示组件
function SingleModelRoundTable({ response }: { response?: ModelResponse }) {
  if (!response?.content) return null

  return (
    <div className="bg-gray-800 rounded-lg p-6 mb-6">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <span className="text-2xl">🎯</span> 圆桌分析
      </h3>

      {/* 圆桌角色展示 */}
      <div className="flex justify-center gap-8 mb-8">
        {[
          { role: '支持者', icon: '👍', color: 'green' },
          { role: '反对者', icon: '👎', color: 'red' },
          { role: '主持人', icon: '🎯', color: 'blue' },
        ].map(({ role, icon, color }) => (
          <div key={role} className={`w-20 h-20 rounded-full border-4 border-${color}-500 bg-${color}-900/30 flex flex-col items-center justify-center`}>
            <span className="text-xl">{icon}</span>
            <span className={`text-xs font-medium text-${color}-400`}>{role}</span>
          </div>
        ))}
      </div>

      {/* 模型回答 */}
      <div className="bg-gray-750 rounded-lg p-4 border border-gray-600">
        <div className="text-sm text-gray-400 mb-2">模型观点</div>
        <div className="prose prose-sm prose-invert max-w-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{response.content}</ReactMarkdown>
        </div>
      </div>
    </div>
  )
}

interface HistoryRecord {
  id: string;
  question: string;
  model_ids: string[];
  created_at: string;
  summary?: string;
  mode: string;
}

function AdminPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'models' | 'templates' | 'routing'>('models')
  const tabs = [
    { key: 'models' as const, label: '模型管理' },
    { key: 'templates' as const, label: 'Prompt 模板' },
    { key: 'routing' as const, label: '路由策略' },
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
      </div>
    </Modal>
  )
}

function Modal({ children, onClose, title, subtitle, wide }: {
  children: React.ReactNode; onClose: () => void; title: string; subtitle?: string; wide?: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative w-full ${wide ? 'max-w-3xl' : 'max-w-md'} bg-gray-800 rounded-xl shadow-2xl p-6 m-4 ${wide ? 'max-h-[80vh] overflow-hidden flex flex-col' : ''}`}>
        <div className="flex items-center justify-between mb-6">
          <div><h2 className="text-2xl font-bold">{title}</h2>{subtitle && <p className="text-sm text-gray-400">{subtitle}</p>}</div>
          <button onClick={onClose} className="p-2 hover:bg-gray-700 rounded-lg transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function App() {
  const s = useAppState()
  const hasResponses = s.hasResponses
  const [showHistory, setShowHistory] = useState(false)

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="border-b border-gray-800 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">AI 决策与辩论协作系统</h1>
            <p className="text-gray-400 text-sm mt-2">多模型并发回答、辩论与决策支持</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setShowHistory(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              历史记录
            </button>
            <button onClick={() => s.setShowAdminPanel(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              管理后台
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto p-8 max-w-7xl">
        {/* 场景选择 */}
        <div className="bg-gray-800 rounded-lg p-6 shadow-lg mb-6">
          <h3 className="text-lg font-semibold mb-4">选择辩论场景</h3>
          <div className="flex flex-wrap gap-4">
            <button
              onClick={() => {
                s.setDebateScenario('multi_model')
                s.toggleModel // Reset to multi-select
              }}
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
              onClick={() => {
                s.setDebateScenario('single_model')
              }}
              disabled={s.loading || s.streaming}
              className={`flex-1 min-w-[200px] px-6 py-4 rounded-lg border-2 transition-all ${
                s.debateScenario === 'single_model'
                  ? 'border-green-500 bg-green-900/30'
                  : 'border-gray-600 bg-gray-700 hover:border-gray-500'
              } disabled:opacity-50`}
            >
              <div className="text-xl mb-1">🎯</div>
              <div className="font-medium">单模型圆桌</div>
              <div className="text-xs text-gray-400 mt-1">一个模型扮演多方观点，深入分析</div>
            </button>
          </div>
        </div>

        {/* Question Form - 简化版 */}
        <div className="bg-gray-800 rounded-xl p-6 shadow-lg mb-6">
          <form onSubmit={s.handleSubmit} className="space-y-5">
            {/* 模型选择 */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-3">
                {s.debateScenario === 'multi_model' ? '选择模型（可多选）' : '选择模型'}
              </label>
              {/* 使用 flex-wrap 布局，模型卡片更大更易点击 */}
              <div className="flex flex-wrap -mx-2">
                {s.AVAILABLE_MODELS.map((model, idx) => {
                  const isSelected = s.selectedModels.includes(model.id)
                  const isDisabled = s.loading || s.streaming
                  const colorIdx = idx % 8
                  const colors = [
                    { from: 'from-blue-500', border: 'border-blue-500', bg: 'bg-blue-900/30' },
                    { from: 'from-green-500', border: 'border-green-500', bg: 'bg-green-900/30' },
                    { from: 'from-purple-500', border: 'border-purple-500', bg: 'bg-purple-900/30' },
                    { from: 'from-orange-500', border: 'border-orange-500', bg: 'bg-orange-900/30' },
                    { from: 'from-pink-500', border: 'border-pink-500', bg: 'bg-pink-900/30' },
                    { from: 'from-cyan-500', border: 'border-cyan-500', bg: 'bg-cyan-900/30' },
                    { from: 'from-yellow-500', border: 'border-yellow-500', bg: 'bg-yellow-900/30' },
                    { from: 'from-red-500', border: 'border-red-500', bg: 'bg-red-900/30' },
                  ][colorIdx]

                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => s.toggleModel(model.id)}
                      disabled={isDisabled}
                      className={`m-2 px-4 py-3 rounded-lg border-2 transition-all text-left min-w-[180px] flex-1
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
              {/* 选择提示 */}
              <div className="mt-3 flex items-center justify-between">
                <p className="text-xs text-gray-500">
                  {s.debateScenario === 'multi_model'
                    ? `已选择 ${s.selectedModels.length} 个模型`
                    : s.selectedModels.length === 1
                      ? `已选择 ${s.AVAILABLE_MODELS.find(m => m.id === s.selectedModels[0])?.name || ''}`
                      : '请选择 1 个模型'}
                </p>
                {s.selectedModels.length > 0 && (
                  <button type="button" onClick={() => s.setSelectedModels([])} className="text-xs text-gray-400 hover:text-white">
                    清除选择
                  </button>
                )}
              </div>
            </div>

            {/* 问题输入 */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">输入你的问题</label>
              <textarea
                value={s.question}
                onChange={e => s.setQuestion(e.target.value)}
                placeholder="例如：人工智能会取代人类工作吗？"
                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 min-h-[80px] resize-none placeholder-gray-500"
                disabled={s.loading || s.streaming}
              />
            </div>

            {/* 提交按钮 */}
            <button
              type="submit"
              disabled={
                s.loading || s.streaming ||
                !s.question.trim() ||
                s.selectedModels.length === 0 ||
                (s.debateScenario === 'single_model' && s.selectedModels.length !== 1)
              }
              className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-all shadow-lg hover:shadow-xl"
            >
              {s.loading ? '创建会话中...' : s.streaming
                ? `${s.selectedModels.length} 个模型回答中...`
                : s.debateScenario === 'single_model'
                  ? '开始圆桌分析'
                  : '开始提问 🚀'}
            </button>
          </form>
        </div>

        {/* Model Responses */}
        {hasResponses && (
          s.debateScenario === 'single_model' ? (
            <SingleModelRoundTable response={s.modelResponses[s.selectedModels[0]]} />
          ) : (
            <ResponseGrid models={s.AVAILABLE_MODELS} selectedModels={s.selectedModels} responses={s.modelResponses} errors={s.modelErrors} />
          )
        )}

        {/* Debate */}
        {hasResponses && !s.streaming && (
          s.debateScenario === 'single_model' ? (
            <div className="mt-8">
              <button
                onClick={s.startSingleModelDebate}
                disabled={s.debateLoading}
                className="w-full px-6 py-4 bg-gradient-to-r from-green-600 to-blue-600 hover:from-green-700 hover:to-blue-700 disabled:from-gray-600 disabled:to-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2"
              >
                {s.debateLoading ? '圆桌辩论中...' : '开启圆桌辩论'}
              </button>
            </div>
          ) : (
            <DebateSection debateMode={s.debateMode} debateRounds={s.debateRounds} rebuttalBuffer={s.debateRebuttalBuffer}
              isDebating={s.isDebating} debateLoading={s.debateLoading} selectedCount={s.selectedModels.length}
              hasEmptyOutputs={s.hasEmptyOutputs} availableModels={s.AVAILABLE_MODELS}
              onStartDebate={s.startDebate} onStopDebate={s.stopDebate} onModeChange={s.setDebateMode}
              modelResponses={s.modelResponses} />
          )
        )}

        {/* 圆桌辩论时间轴 */}
        {hasResponses && !s.streaming && s.debateScenario === 'single_model' && s.debateRounds.length > 0 && (
          <div className="mt-6 bg-gray-800 rounded-lg p-6">
            <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <span className="text-2xl">🎯</span> 圆桌辩论
            </h3>
            {s.debateRounds.map(round => (
              <div key={round.roundNumber} className="mb-6">
                <div className="flex items-center gap-3 mb-3">
                  <span className="px-3 py-1 bg-green-900/50 rounded-full text-sm">第 {round.roundNumber} 轮</span>
                </div>
                <div className="space-y-4">
                  {round.rebuttals.map((rebuttal) => {
                    const isRoundTable = rebuttal.modelId?.includes(':')
                    const roleName = isRoundTable ? rebuttal.modelId.split(':')[1] : null
                    const roleIdx = ['支持者', '反对者', '主持人'].indexOf(roleName || '')
                    const colors = roleIdx === 0
                      ? { border: 'border-green-500', text: 'text-green-400' }
                      : roleIdx === 1
                        ? { border: 'border-red-500', text: 'text-red-400' }
                        : { border: 'border-blue-500', text: 'text-blue-400' }

                    return (
                      <div key={rebuttal.id} className={`bg-gray-750 border-l-4 ${colors.border} rounded-r-lg p-4`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className={`font-medium ${colors.text}`}>
                            {roleName || rebuttal.modelId}
                          </span>
                        </div>
                        <div className="text-gray-300 prose prose-sm prose-invert max-w-none">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{rebuttal.content}</ReactMarkdown>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Summary Button */}
        {hasResponses && !s.streaming && (
          <div className="mt-8 flex gap-3">
            <button onClick={s.generateSummary} disabled={s.summaryLoading}
              className="flex-1 px-6 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 disabled:from-gray-600 disabled:to-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              {s.summaryLoading ? '分析中...' : '生成决策建议'}
            </button>
            <button onClick={s.saveToHistory}
              className="px-6 py-4 bg-gray-700 hover:bg-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
              保存历史
            </button>
          </div>
        )}

        {/* Magic FAB */}
        {s.sessionId && !s.streaming && (
          <button onClick={() => s.setShowModelSelector(true)} disabled={s.expanding}
            className="fixed bottom-8 right-8 z-40 w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-full shadow-lg hover:shadow-xl transition-all flex items-center justify-center animate-bounce" title="召唤更多模型">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
          </button>
        )}

        {/* Admin Modal */}
        {s.showAdminPanel && <AdminPanel onClose={() => s.setShowAdminPanel(false)} />}

        {/* Model Selector Modal */}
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

        {/* Summary Drawer */}
        <SummaryDrawer show={s.showSummary} loading={s.summaryLoading} data={s.summaryData}
          onClose={() => s.setShowSummary(false)}
          onCopy={() => { if (s.summaryData) { navigator.clipboard.writeText(`问题: ${s.question}\n\n${s.summaryData.rawMarkdown}`); alert('已复制到剪贴板') } }} />

        {/* History Drawer */}
        <HistoryDrawer
          isOpen={showHistory}
          onClose={() => setShowHistory(false)}
          onLoadHistory={(history: HistoryRecord) => {
            // Load history into current session
            s.setQuestion(history.question)
            // Pre-select the models from history
            const availableIds = s.AVAILABLE_MODELS.map(m => m.id)
            const validModels = history.model_ids.filter((id: string) => availableIds.includes(id))
            if (validModels.length > 0) {
              s.toggleModel // Reset models
              validModels.forEach((id: string) => {
                if (!s.selectedModels.includes(id)) {
                  s.toggleModel(id)
                }
              })
            }
            alert(`已加载历史问题: "${history.question.substring(0, 50)}..."`)
            setShowHistory(false)
          }}
        />
      </main>
    </div>
  )
}

export default App
