import React from 'react'
import { useAppState } from './hooks/useAppState'
import { ResponseGrid } from './components/ResponseGrid'
import { DebateSection } from './components/DebateSection'
import { SummaryDrawer } from './components/SummaryDrawer'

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

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="border-b border-gray-800 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">AI 决策与辩论协作系统</h1>
            <p className="text-gray-400 text-sm mt-2">多模型并发回答、辩论与决策支持</p>
          </div>
          <button onClick={() => s.setShowAdminPanel(true)}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            管理后台
          </button>
        </div>
      </header>

      <main className="container mx-auto p-8 max-w-7xl">
        {/* Question Form */}
        <div className="bg-gray-800 rounded-lg p-6 shadow-lg mb-6">
          <form onSubmit={s.handleSubmit}>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-3">选择模型（可多选）</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {s.AVAILABLE_MODELS.map(model => (
                    <button key={model.id} type="button" onClick={() => s.toggleModel(model.id)} disabled={s.loading || s.streaming}
                      className={`px-4 py-3 rounded-lg border-2 transition-all text-left
                        ${s.selectedModels.includes(model.id) ? 'border-blue-500 bg-blue-900/30' : 'border-gray-600 bg-gray-700 hover:border-gray-500'} disabled:opacity-50 disabled:cursor-not-allowed`}>
                      <div className="font-medium text-sm">{model.name}</div>
                      <div className="text-xs text-gray-400 mt-1">{model.provider}</div>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">已选择 {s.selectedModels.length} 个模型</p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">输入你的问题</label>
                <textarea value={s.question} onChange={e => s.setQuestion(e.target.value)} placeholder="例如：什么是人工智能？"
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 min-h-[100px]"
                  disabled={s.loading || s.streaming} />
              </div>
              <button type="submit" disabled={s.loading || s.streaming || !s.question.trim() || s.selectedModels.length === 0}
                className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors">
                {s.loading ? '创建会话中...' : s.streaming ? `${s.selectedModels.length} 个模型回答中...` : '开始提问'}
              </button>
            </div>
          </form>
        </div>

        {/* Model Responses */}
        {hasResponses && <ResponseGrid models={s.AVAILABLE_MODELS} selectedModels={s.selectedModels} responses={s.modelResponses} errors={s.modelErrors} gridCols={s.getGridCols()} />}

        {/* Debate */}
        {hasResponses && !s.streaming && (
          <DebateSection debateMode={s.debateMode} debateRounds={s.debateRounds} rebuttalBuffer={s.debateRebuttalBuffer}
            isDebating={s.isDebating} debateLoading={s.debateLoading} selectedCount={s.selectedModels.length}
            hasEmptyOutputs={s.hasEmptyOutputs} availableModels={s.AVAILABLE_MODELS}
            onStartDebate={s.startDebate} onStopDebate={s.stopDebate} onModeChange={s.setDebateMode} />
        )}

        {/* Summary Button */}
        {hasResponses && !s.streaming && (
          <div className="mt-8">
            <button onClick={s.generateSummary} disabled={s.summaryLoading}
              className="w-full px-6 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 disabled:from-gray-600 disabled:to-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
              {s.summaryLoading ? '分析中...' : '生成决策建议'}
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
        {s.showAdminPanel && (
          <Modal onClose={() => s.setShowAdminPanel(false)} title="管理后台" subtitle="配置 API Keys 和系统设置" wide>
            <div className="flex gap-2 mb-6 border-b border-gray-700 pb-2">
              <button className="px-4 py-2 bg-blue-600 rounded-lg text-sm">API Keys</button>
              <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm">Prompt 模板</button>
              <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm">路由策略</button>
            </div>
            <div className="space-y-4 overflow-y-auto flex-1">
              <div className="rounded-lg p-4">
                <h3 className="font-semibold mb-3">已配置的 API Keys</h3>
                <div className="space-y-3">
                  {s.AVAILABLE_MODELS.map(model => (
                    <div key={model.id} className="flex items-center justify-between bg-gray-900/50 rounded-lg p-3">
                      <div><div className="font-medium">{model.name}</div><div className="text-xs text-gray-500">{model.provider}</div></div>
                      <span className="px-2 py-1 bg-green-900/50 text-green-400 rounded text-xs">已配置</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-yellow-900/20 border border-yellow-700 rounded-lg p-4">
                <h3 className="font-semibold text-yellow-400 mb-2">安全提示</h3>
                <p className="text-sm text-gray-400">API Keys 已加密存储在 .env 文件中。请勿将包含真实 API Keys 的 .env 文件提交到版本控制系统。</p>
              </div>
            </div>
          </Modal>
        )}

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
      </main>
    </div>
  )
}

export default App
