import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Rebuttal, DebateRound } from '../types'

interface Props {
  debateMode: 'sequential' | 'concurrent'
  debateStrategy: 'free' | 'critical' | 'defensive'
  debateRounds: DebateRound[]
  rebuttalBuffer: Map<string, string>
  isDebating: boolean
  debateLoading: boolean
  selectedCount: number
  hasEmptyOutputs: boolean
  availableModels: { id: string; name: string }[]
  onStartDebate: () => void
  onStartDebateWithRounds: (rounds: number) => void
  onStopDebate: () => void
  onModeChange: (mode: 'sequential' | 'concurrent') => void
  onStrategyChange: (strategy: 'free' | 'critical' | 'defensive') => void
}

// 获取模型的简短显示名称，如"模型1（G-4）"
function getModelDisplayName(modelId: string, modelIndex: number, availableModels: { id: string; name: string }[]): string {
  const model = availableModels.find(m => m.id === modelId)
  const modelName = model?.name || modelId
  // 生成简短缩写：取提供商首字母 + 型号缩写
  const shortName = modelName
    .replace(/GPT-4o-mini/g, 'G-4o-mini')
    .replace(/GPT-4/g, 'G-4')
    .replace(/GPT-3.5/g, 'G-3.5')
    .replace(/Claude-/g, 'C-')
    .replace(/Gemini-/g, 'Gem-')
    .replace(/GLM-/g, 'GLM-')
    .replace(/Kimi K2/g, 'K-k2')
    .replace(/Kimi /g, 'K-')
    .replace(/MiniMax/g, 'MM')
    .replace(/Qwen/g, 'Qw')
    .replace(/DeepSeek/g, 'DS')
    .replace(/Llama/g, 'Lm')
    .replace(/模型/g, '')
    .replace(/AI /g, '')
  return `模型${modelIndex + 1}（${shortName}）`
}

export const DebateSection: React.FC<Props> = ({
  debateMode, debateStrategy, debateRounds, rebuttalBuffer, isDebating, debateLoading,
  selectedCount, hasEmptyOutputs, availableModels,
  onStartDebate, onStartDebateWithRounds, onStopDebate, onModeChange, onStrategyChange,
}) => {
  const [maxRounds, setMaxRounds] = useState(1)

  const strategyLabels = {
    free: { label: '自由辩论', desc: '自由发表观点' },
    critical: { label: '批判审查', desc: '严格寻找谬误' },
    defensive: { label: '保守辩护', desc: '捍卫自身观点' },
  }

  return (
    <div className="mt-8">
      {/* 辩论控制区 */}
      <div className="bg-gray-800 rounded-lg p-6">
        <h3 className="text-xl font-semibold mb-4">多模型辩论</h3>
        <div className="flex flex-wrap gap-3 mb-4">
          {(['sequential', 'concurrent'] as const).map(mode => (
            <button key={mode} onClick={() => onModeChange(mode)} disabled={isDebating || debateLoading}
              className={`px-4 py-2 rounded-lg border-2 transition-all
                ${debateMode === mode ? 'border-blue-500 bg-blue-900/30' : 'border-gray-600 bg-gray-700 hover:border-gray-500'} disabled:opacity-50`}>
              {mode === 'sequential' ? '顺序模式' : '并发模式'}
              <span className="block text-xs text-gray-400">
                {mode === 'sequential' ? '模型轮流发言' : '模型同时发言'}
              </span>
            </button>
          ))}
        </div>

        <div className="flex gap-4 flex-wrap items-center">
          {!isDebating ? (
            <>
              <select value={maxRounds} onChange={e => setMaxRounds(Number(e.target.value))}
                className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-blue-500">
                {[1, 2, 3, 4, 5].map(n => (
                  <option key={n} value={n}>{n} 轮</option>
                ))}
              </select>
              <select value={debateStrategy} onChange={e => onStrategyChange(e.target.value as any)}
                className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-blue-500">
                {Object.entries(strategyLabels).map(([key, val]) => (
                  <option key={key} value={key}>{val.label} — {val.desc}</option>
                ))}
              </select>
              <button onClick={() => maxRounds > 1 ? onStartDebateWithRounds(maxRounds) : onStartDebate()}
                disabled={debateLoading || selectedCount < 2 || hasEmptyOutputs}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors">
                {debateLoading ? '辩论中...' : maxRounds > 1 ? `开启 ${maxRounds} 轮辩论` : '开启辩论'}
              </button>
            </>
          ) : (
            <button onClick={onStopDebate} disabled={debateLoading}
              className="px-6 py-3 bg-gray-600 hover:bg-gray-700 rounded-lg font-medium transition-colors">停止辩论</button>
          )}

          {hasEmptyOutputs && !isDebating && (
            <div className="flex items-center text-yellow-500 text-sm px-4 py-2 bg-yellow-900/20 rounded-lg border border-yellow-700">
              部分模型未生成回答，辩论功能已禁用
            </div>
          )}
        </div>
        {selectedCount < 2 && <p className="text-xs text-yellow-400 mt-3">选择至少 2 个模型才能开始辩论</p>}
      </div>

      {/* 辩论时间轴 */}
      {/* 辩论时间轴 */}
      {debateRounds.length > 0 && (
        <div className="mt-6 bg-gray-800 rounded-lg p-6">
          <h3 className="text-xl font-semibold mb-4">辩论时间轴</h3>
          {debateRounds.map(round => (
            <div key={round.roundNumber} className="mb-6">
              <div className="flex items-center gap-3 mb-3">
                <span className="px-3 py-1 bg-blue-900/50 rounded-full text-sm">第 {round.roundNumber} 轮</span>
                <span className="text-xs text-gray-400">
                  {debateMode === 'sequential' ? '顺序发言' : '并发发言'}
                </span>
              </div>
              <div className="space-y-4">
                {round.rebuttals.map((rebuttal: Rebuttal) => {
                  const modelIndex = availableModels.findIndex(m => m.id === rebuttal.modelId)
                  const model = availableModels.find(m => m.id === rebuttal.modelId)
                  const streamContent = rebuttalBuffer.get(rebuttal.id)
                  const displayContent = streamContent || rebuttal.content
                  const displayName = getModelDisplayName(rebuttal.modelId, modelIndex >= 0 ? modelIndex : 0, availableModels)

                  return (
                    <div key={rebuttal.id} className="bg-gray-750 border-l-4 border-red-500 rounded-r-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-red-400">
                          {displayName}
                        </span>
                        {isDebating && streamContent && !rebuttal.isComplete && (
                          <span className="flex items-center gap-2 text-xs text-blue-400">
                            <span className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />生成中...
                          </span>
                        )}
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
          {debateRounds.length > 0 && !isDebating && (
            <div className="flex gap-3 mt-4 pt-4 border-t border-gray-700">
              <button onClick={() => onStartDebateWithRounds(1)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium transition-colors">
                + 再辩论一轮
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
