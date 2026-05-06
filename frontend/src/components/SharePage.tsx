import React, { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface SharedSession {
  id: string
  question: string
  mode: string
  model_outputs: Record<string, string>
  debate_rounds: Array<{
    round_number: number
    rebuttals: Array<{
      model_id: string
      content: string
      role?: string
    }>
  }>
  summary: string | null
  created_at: number
}

const ROLE_STYLES: Record<string, { border: string; text: string; icon: string }> = {
  '支持者': { border: 'border-green-500', text: 'text-green-400', icon: '👍' },
  '反对者': { border: 'border-red-500', text: 'text-red-400', icon: '👎' },
  '主持人': { border: 'border-blue-500', text: 'text-blue-400', icon: '🎯' },
}

export const SharePage: React.FC = () => {
  const [data, setData] = useState<SharedSession | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const shareId = window.location.pathname.split('/share/')[1]
    if (!shareId) { setError('无效的分享链接'); setLoading(false); return }

    fetch(`/api/share/${shareId}`)
      .then(res => {
        if (!res.ok) throw new Error('分享链接无效或已过期')
        return res.json()
      })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
      <div className="text-center">
        <div className="text-4xl mb-4 animate-pulse">🤖</div>
        <p className="text-gray-400">加载中...</p>
      </div>
    </div>
  )

  if (error) return (
    <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
      <div className="text-center">
        <div className="text-4xl mb-4">😕</div>
        <p className="text-xl font-medium mb-2">无法加载分享内容</p>
        <p className="text-gray-400">{error}</p>
      </div>
    </div>
  )

  if (!data) return null

  const modelEntries = Object.entries(data.model_outputs || {})
  const hasDebate = data.debate_rounds && data.debate_rounds.length > 0

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <span className="text-3xl">🎯</span>
          <div>
            <h1 className="text-2xl font-bold">AI Agora 分享</h1>
            <p className="text-gray-400 text-sm">多模型决策与辩论系统</p>
          </div>
        </div>

        {/* Question */}
        <div className="bg-gray-800 rounded-lg p-6 mb-6">
          <h2 className="text-sm text-gray-400 mb-2">讨论问题</h2>
          <p className="text-xl font-medium">{data.question}</p>
          {data.created_at && (
            <p className="text-xs text-gray-500 mt-2">
              {new Date(data.created_at * 1000).toLocaleString('zh-CN')}
            </p>
          )}
        </div>

        {/* Model Outputs */}
        {modelEntries.length > 0 && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <span>💬</span> 模型回答
              <span className="text-sm text-gray-400">({modelEntries.length} 个模型)</span>
            </h2>
            <div className={`grid gap-4 ${modelEntries.length === 1 ? 'grid-cols-1' : modelEntries.length === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
              {modelEntries.map(([modelId, content]) => (
                <div key={modelId} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
                  <div className="text-sm font-medium text-blue-400 mb-3 pb-2 border-b border-gray-700">{modelId}</div>
                  <div className="text-sm text-gray-300 prose prose-sm prose-invert max-w-none max-h-80 overflow-y-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Debate Rounds */}
        {hasDebate && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <span>⚔️</span> 辩论记录
              <span className="text-sm text-gray-400">({data.debate_rounds.length} 轮)</span>
            </h2>
            {data.debate_rounds.map((round, i) => (
              <div key={i} className="mb-4">
                <div className="flex items-center gap-2 mb-3">
                  <span className="px-3 py-1 bg-purple-900/50 rounded-full text-sm text-purple-300">第 {round.round_number} 轮</span>
                </div>
                <div className="space-y-3">
                  {round.rebuttals.map((reb, j) => {
                    const roleName = reb.model_id?.split(':')[1]
                    const styles = roleName && ROLE_STYLES[roleName] ? ROLE_STYLES[roleName] : null
                    return (
                      <div key={j} className={`bg-gray-800 rounded-lg p-4 border-l-4 ${styles ? styles.border : 'border-purple-500'}`}>
                        <div className="flex items-center gap-2 mb-2">
                          {styles && <span>{styles.icon}</span>}
                          <span className={`font-medium text-sm ${styles ? styles.text : 'text-purple-400'}`}>
                            {roleName || reb.model_id}
                          </span>
                        </div>
                        <div className="text-sm text-gray-300 prose prose-sm prose-invert max-w-none">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{reb.content}</ReactMarkdown>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Summary */}
        {data.summary && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <span>📋</span> 综合分析
            </h2>
            <div className="bg-gray-800 rounded-lg p-6 border border-purple-700/50">
              <div className="text-gray-300 prose prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.summary}</ReactMarkdown>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-gray-500 text-sm mt-8 pb-8">
          由 AI Agora 生成 · 多模型决策与辩论系统
        </div>
      </div>
    </div>
  )
}
