import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ModelResponse, AVAILABLE_MODELS as ModelsType } from '../hooks/useAppState'

interface Props {
  models: typeof ModelsType
  selectedModels: string[]
  responses: Record<string, ModelResponse>
  errors: Record<string, string>
  gridCols: string
}

const markdownComponents = {
  code: ({ inline, className, children, ...props }: any) => inline
    ? <code className={className} {...props}>{children}</code>
    : <code className={`${className} block overflow-x-auto`} {...props}>{children}</code>,
  table: ({ children, ...props }: any) => <div className="overflow-x-auto"><table {...props}>{children}</table></div>,
}

export const ResponseGrid: React.FC<Props> = ({ models, selectedModels, responses, errors, gridCols }) => (
  <div className={`grid ${gridCols} gap-6 lg:gap-8`} style={{ gridAutoRows: '1fr' }}>
    {selectedModels.map(modelId => {
      const model = models.find(m => m.id === modelId)
      const r = responses[modelId]
      if (!model || !r) return null
      return (
        <div key={modelId} className="bg-gray-800 rounded-lg border-2 border-gray-700 overflow-hidden flex flex-col h-full">
          <div className="px-4 py-3 border-b border-gray-700">
            <div className="flex items-center justify-between">
              <div><h3 className="font-semibold text-lg">{model.name}</h3><p className="text-xs text-gray-400">{model.provider}</p></div>
              {r.streaming && <span className="text-xs text-blue-400 animate-pulse">生成中...</span>}
              {r.completed && !r.streaming && <span className="text-xs text-green-400">✓ 完成</span>}
            </div>
          </div>
          <div className="flex-1 p-4 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800">
            {r.content ? (
              <div className="prose prose-sm md:prose-base prose-invert max-w-none text-sm md:text-base">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{r.content}</ReactMarkdown>
              </div>
            ) : errors[modelId] ? (
              <div className="text-red-400 text-sm">
                <span className="text-red-500 text-lg mr-2">⚠️</span>
                <span><strong>生成失败</strong><br /><span className="text-red-300 text-xs">{errors[modelId]}</span></span>
              </div>
            ) : r.completed ? (
              <div className="text-gray-500 text-sm italic">该模型未生成任何内容。<br /><span className="text-xs text-gray-600">可能原因：Token已耗尽或API配置错误</span></div>
            ) : <div className="text-gray-500 text-sm italic">等待回答...</div>}
          </div>
          <div className="px-4 py-2 border-t border-gray-700 text-xs text-gray-500">
            {r.content && <span>{r.content.length} 字符</span>}
          </div>
        </div>
      )
    })}
  </div>
)
