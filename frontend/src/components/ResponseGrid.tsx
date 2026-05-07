import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ModelResponse, AVAILABLE_MODELS as ModelsType } from '../hooks/useAppState'

interface Props {
  models: typeof ModelsType
  selectedModels: string[]
  responses: Record<string, ModelResponse>
  errors: Record<string, string>
  tokenCounts?: Record<string, number>
}

// 模型主题色
const MODEL_COLORS = [
  'from-blue-500 to-blue-600',
  'from-green-500 to-green-600',
  'from-purple-500 to-purple-600',
  'from-orange-500 to-orange-600',
  'from-pink-500 to-pink-600',
  'from-cyan-500 to-cyan-600',
  'from-yellow-500 to-yellow-600',
  'from-red-500 to-red-600',
]

const markdownComponents = {
  code: ({ inline, className, children, ...props }: any) => inline
    ? <code className={className} {...props}>{children}</code>
    : <code className={`${className} block overflow-x-auto`} {...props}>{children}</code>,
  table: ({ children, ...props }: any) => <div className="overflow-x-auto"><table {...props}>{children}</table></div>,
}

export const ResponseGrid: React.FC<Props> = ({ models, selectedModels, responses, errors, tokenCounts }) => {
  // 响应式列数：卡片最小宽度 420px
  const cols = selectedModels.length <= 2 ? selectedModels.length : selectedModels.length <= 4 ? 2 : 3

  return (
    <div className="mt-8">
      {/* 标题 */}
      <div className="flex items-center gap-3 mb-6">
        <h2 className="text-xl font-semibold text-gray-100">模型回答</h2>
        <span className="px-2 py-0.5 bg-gray-700 rounded text-sm text-gray-400">{selectedModels.length} 个模型</span>
      </div>

      {/* 响应式网格：卡片最小420px，自动换行 */}
      <div className="flex flex-wrap -mx-4">
        {selectedModels.map((modelId, idx) => {
          const model = models.find(m => m.id === modelId)
          const r = responses[modelId]
          if (!model) return null

          const colorClass = MODEL_COLORS[idx % MODEL_COLORS.length]
          const borderColor = colorClass.replace('from-', 'border-').replace(' to-', '-')

          return (
            <div
              key={modelId}
              className="w-full px-4 mb-6"
              style={{ minWidth: '420px', flex: `${cols > 1 ? 1 : 'none'}` }}
            >
              <div className={`bg-gray-800 rounded-xl border-2 ${borderColor} overflow-hidden h-full flex flex-col`}>
                {/* 头部 */}
                <div className={`px-5 py-4 bg-gradient-to-r ${colorClass}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                        <span className="text-xl">🤖</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-white/20 rounded text-xs text-white/80">模型{idx + 1}</span>
                          <h3 className="font-bold text-white text-lg">{model.name}</h3>
                        </div>
                        <p className="text-white/70 text-sm">{model.provider}</p>
                      </div>
                    </div>
                    <div>
                      {r?.streaming && (
                        <span className="px-3 py-1 bg-white/20 rounded-full text-sm text-white animate-pulse">
                          生成中...
                        </span>
                      )}
                      {r?.completed && !r?.streaming && (
                        <span className="px-3 py-1 bg-green-500/80 rounded-full text-sm text-white">
                          ✓ 完成
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 内容区 */}
                <div className="p-5 min-h-[200px] max-h-[500px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800">
                  {r?.content ? (
                    <div className="prose prose-invert prose-sm max-w-none text-gray-200 leading-relaxed">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{r.content}</ReactMarkdown>
                    </div>
                  ) : errors[modelId] ? (
                    <div className="bg-red-900/30 border border-red-700 rounded-lg p-4">
                      <div className="flex items-start gap-3">
                        <span className="text-2xl">⚠️</span>
                        <div>
                          <p className="font-medium text-red-400">生成失败</p>
                          <p className="text-red-300/80 text-sm mt-1">{errors[modelId]}</p>
                        </div>
                      </div>
                    </div>
                  ) : r?.completed ? (
                    <div className="bg-gray-700/50 rounded-lg p-4 text-center">
                      <p className="text-gray-500">该模型未生成任何内容</p>
                      <p className="text-gray-600 text-sm mt-1">可能原因：Token已耗尽或API配置错误</p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <div className="text-center">
                        <div className="w-12 h-12 mx-auto mb-3 rounded-full border-4 border-gray-700 border-t-blue-500 animate-spin" />
                        <p className="text-gray-500">等待回答...</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 底部 */}
                <div className="mt-auto px-5 py-3 bg-gray-750 border-t border-gray-700 flex items-center justify-between text-sm text-gray-500">
                  <div className="flex items-center gap-3">
                    <span>{r?.content?.length || 0} 字符</span>
                    {tokenCounts?.[modelId] && (
                      <span className="text-blue-400">~{tokenCounts[modelId].toLocaleString()} tokens</span>
                    )}
                  </div>
                  {r?.content && (
                    <button
                      onClick={() => navigator.clipboard.writeText(r.content)}
                      className="px-3 py-1 hover:bg-gray-700 rounded transition-colors"
                      title="复制内容"
                    >
                      📋 复制
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
