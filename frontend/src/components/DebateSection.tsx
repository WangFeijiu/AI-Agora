import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Rebuttal, DebateRound } from '../types'

interface Props {
  debateMode: 'sequential' | 'concurrent'
  debateRounds: DebateRound[]
  rebuttalBuffer: Map<string, string>
  isDebating: boolean
  debateLoading: boolean
  selectedCount: number
  hasEmptyOutputs: boolean
  availableModels: { id: string; name: string }[]
  onStartDebate: () => void
  onStopDebate: () => void
  onModeChange: (mode: 'sequential' | 'concurrent') => void
}

export const DebateSection: React.FC<Props> = ({
  debateMode, debateRounds, rebuttalBuffer, isDebating, debateLoading,
  selectedCount, hasEmptyOutputs, availableModels,
  onStartDebate, onStopDebate, onModeChange,
}) => (
  <div className="mt-8">
    <div className="bg-gray-800 rounded-lg p-6">
      <h3 className="text-xl font-semibold mb-4">辩论模式</h3>
      <div className="flex flex-wrap gap-3 mb-4">
        {(['sequential', 'concurrent'] as const).map(mode => (
          <button key={mode} onClick={() => onModeChange(mode)} disabled={isDebating || debateLoading}
            className={`px-4 py-2 rounded-lg border-2 transition-all
              ${debateMode === mode ? 'border-blue-500 bg-blue-900/30' : 'border-gray-600 bg-gray-700 hover:border-gray-500'} disabled:opacity-50`}>
            {mode === 'sequential' ? '顺序模式' : '并发模式'}
            <span className="block text-xs text-gray-400">{mode === 'sequential' ? '模型轮流发言' : '模型同时发言'}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-4">
        {!isDebating ? (
          <button onClick={onStartDebate} disabled={debateLoading || selectedCount < 2 || hasEmptyOutputs}
            className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors">
            {debateLoading ? '辩论中...' : '开启辩论'}
          </button>
        ) : (
          <button onClick={onStopDebate} disabled={debateLoading}
            className="px-6 py-3 bg-gray-600 hover:bg-gray-700 rounded-lg font-medium transition-colors">停止辩论</button>
        )}
        {hasEmptyOutputs && !isDebating && (
          <div className="flex items-center text-yellow-500 text-sm px-4 py-2 bg-yellow-900/20 rounded-lg border border-yellow-700">
            ⚠️ 部分模型未生成回答，辩论功能已禁用
          </div>
        )}
      </div>
      {selectedCount < 2 && <p className="text-xs text-yellow-400 mt-3">选择至少 2 个模型才能开始辩论</p>}
    </div>

    {debateRounds.length > 0 && (
      <div className="mt-6 bg-gray-800 rounded-lg p-6">
        <h3 className="text-xl font-semibold mb-4">辩论时间轴</h3>
        {debateRounds.map(round => (
          <div key={round.roundNumber} className="mb-6">
            <div className="flex items-center gap-3 mb-3">
              <span className="px-3 py-1 bg-blue-900/50 rounded-full text-sm">第 {round.roundNumber} 轮</span>
              <span className="text-xs text-gray-400">{debateMode === 'sequential' ? '顺序发言' : '并发发言'}</span>
            </div>
            <div className="space-y-4">
              {round.rebuttals.map((rebuttal: Rebuttal) => {
                const model = availableModels.find(m => m.id === rebuttal.modelId)
                const streamContent = rebuttalBuffer.get(rebuttal.id)
                const displayContent = streamContent || rebuttal.content
                return (
                  <div key={rebuttal.id} className="bg-gray-750 border-l-4 border-red-500 rounded-r-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-red-400">{model?.name} 的观点</span>
                      {streamContent && <span className="flex items-center gap-2 text-xs text-blue-400"><span className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />生成中...</span>}
                    </div>
                    <div className="text-gray-300 prose prose-sm prose-invert max-w-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{displayContent}</ReactMarkdown>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
)
