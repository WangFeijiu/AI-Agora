import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useDebateSSE } from './hooks'
import type {
  Rebuttal,
  DebateRound,
  DebateModelChunkPayload,
  DebateModelEndPayload,
  DebateRoundStartPayload,
  DebateCompletePayload
} from './types'

interface ModelResponse {
  modelId: string
  content: string
  streaming: boolean
  completed: boolean
}

// Meta-Model Summary types
interface SummaryData {
  rawMarkdown: string
}

function App() {
  const [question, setQuestion] = useState('')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [selectedModels, setSelectedModels] = useState<string[]>(['glm-4-flash'])
  const [modelResponses, setModelResponses] = useState<Record<string, ModelResponse>>({})
  const [modelErrors, setModelErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [hasEmptyOutputs, setHasEmptyOutputs] = useState(false) // 跟踪是否有空输出

  // Debate state
  const [debateMode, setDebateMode] = useState<'sequential' | 'concurrent'>('sequential')
  const [isDebating, setIsDebating] = useState(false)
  const [debateRounds, setDebateRounds] = useState<DebateRound[]>([])
  const [debateLoading, setDebateLoading] = useState(false)
  const [debateRebuttalBuffer, setDebateRebuttalBuffer] = useState<Map<string, string>>(new Map())
  const [currentDebateRound, setCurrentDebateRound] = useState<number>(0)

  // Summary state
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [showSummary, setShowSummary] = useState(false)

  // Dynamic Expansion state
  const [showModelSelector, setShowModelSelector] = useState(false)
  const [expanding, setExpanding] = useState(false)

  // Admin Panel state
  const [showAdminPanel, setShowAdminPanel] = useState(false)

  const availableModels = [
    { id: 'glm-4-flash', name: 'GLM-4-Flash', provider: '智谱AI' },
    { id: 'MiniMax-M2.5-highspeed', name: 'MiniMax M2.5', provider: 'MiniMax' },
    { id: 'kimi-k2-thinking', name: 'Kimi K2 Thinking', provider: 'Kimi' },
    { id: 'claude-opus-4-6', name: 'Claude Opus 4.6', provider: 'Anthropic' },
    { id: 'claude-opus-4-6-thinking', name: 'Claude Opus 4.6 Thinking', provider: 'Anthropic' },
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', provider: 'Anthropic' },
    { id: 'gpt-5.4', name: 'GPT-5.4', provider: 'OpenAI' }
  ]

  const toggleModel = (modelId: string) => {
    setSelectedModels(prev =>
      prev.includes(modelId)
        ? prev.filter(id => id !== modelId)
        : [...prev, modelId]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!question.trim() || selectedModels.length === 0) return

    setLoading(true)
    setModelResponses({})
    setModelErrors({})
    setHasEmptyOutputs(false)

    // 初始化所有选中模型的响应状态
    const initialResponses: Record<string, ModelResponse> = {}
    selectedModels.forEach(modelId => {
      initialResponses[modelId] = {
        modelId,
        content: '',
        streaming: false,
        completed: false
      }
    })
    setModelResponses(initialResponses)

    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question,
          modelIds: selectedModels,
          mode: selectedModels.length > 1 ? 'multi' : 'single'
        })
      })

      const data = await res.json()
      setSessionId(data.sessionId)
      setLoading(false)

      // 连接 SSE 流获取 AI 回答
      setStreaming(true)
      const eventSource = new EventSource(`/api/session/${data.sessionId}/stream`)

      eventSource.addEventListener('model:stream:chunk', (event) => {
        try {
          console.log('Raw SSE data:', event.data)
          const chunkData = JSON.parse(event.data)
          console.log('Parsed chunk data:', chunkData)

          if (chunkData.chunk && chunkData.modelId) {
            setModelResponses(prev => ({
              ...prev,
              [chunkData.modelId]: {
                ...prev[chunkData.modelId],
                content: prev[chunkData.modelId].content + chunkData.chunk,
                streaming: true,
                completed: chunkData.isComplete || false
              }
            }))
          } else {
            console.warn('Invalid chunk data structure:', chunkData)
          }
        } catch (err) {
          console.error('解析流数据失败:', err)
          console.error('Event data that failed to parse:', event.data)
        }
      })

      eventSource.addEventListener('state:change', (event) => {
        try {
          console.log('State change event:', event.data)
          const stateData = JSON.parse(event.data)
          console.log('Parsed state data:', stateData)

          if (stateData.to === 'completed') {
            eventSource.close()
            setStreaming(false)
            // 标记所有模型为完成，并检查空输出
            setModelResponses(prev => {
              const updated = { ...prev }
              const emptyModels: string[] = []

              Object.keys(updated).forEach(modelId => {
                updated[modelId] = { ...updated[modelId], streaming: false, completed: true }
                // 检查空输出
                if (!updated[modelId].content || updated[modelId].content.trim().length === 0) {
                  emptyModels.push(modelId)
                }
              })

              // 如果有模型输出为空，显示警告并设置状态
              if (emptyModels.length > 0) {
                setHasEmptyOutputs(true) // 标记有空输出，禁用辩论

                const modelNames = emptyModels.map(id => {
                  const nameMap: Record<string, string> = {
                    'glm-4-flash': 'GLM-4-Flash',
                    'kimi-k2-thinking': 'Kimi K2 Thinking',
                    'MiniMax-M2.5-highspeed': 'MiniMax',
                    'claude-opus-4-6': 'Claude Opus 4.6',
                    'claude-opus-4-6-thinking': 'Claude Opus 4.6 Thinking',
                    'claude-sonnet-4-6': 'Claude Sonnet 4.6',
                    'gpt-5.4': 'GPT-5.4'
                  }
                  return nameMap[id] || id
                }).join('、')

                alert(`⚠️ 以下模型未生成回答：${modelNames}\n\n可能原因：\n1. API Token已耗尽\n2. API密钥配置错误\n3. 网络连接问题\n\n注意：辩论功能已被禁用，请使用有输出的模型进行辩论，或检查API配置后重新提问。`)
              } else {
                setHasEmptyOutputs(false) // 所有模型都有输出
              }

              return updated
            })
          }
        } catch (err) {
          console.error('解析状态失败:', err)
          console.error('Event data that failed to parse:', event.data)
        }
      })

      eventSource.addEventListener('model:stream:error', (event) => {
        try {
          const errorData = JSON.parse(event.data)
          console.error('模型错误:', errorData)

          // 保存错误信息
          if (errorData.modelId) {
            setModelErrors(prev => ({
              ...prev,
              [errorData.modelId]: errorData.error || '未知错误'
            }))
          }

          // 显示友好的错误提示
          const errorMsg = errorData.error || '未知错误'
          if (errorMsg.includes('余额不足') || errorMsg.includes('token已耗尽')) {
            alert(`⚠️ ${errorData.modelId || '某个模型'} Token已耗尽！\n\n请充值后重试，或使用其他模型。`)
          } else if (errorMsg.includes('请求限流')) {
            alert(`⚠️ ${errorData.modelId || '某个模型'} 请求过于频繁！\n\n请稍后重试。`)
          }
        } catch (err) {
          console.error('解析错误失败:', err)
        }
      })

      eventSource.onerror = () => {
        console.error('SSE 连接错误')
        eventSource.close()
        setStreaming(false)
      }

    } catch (error) {
      console.error('请求失败:', error)
      setLoading(false)
      setStreaming(false)
    }
  }

  // Start debate - 触发辩论（SSE 事件由 useDebateSSE 处理）
  const startDebate = async () => {
    if (!sessionId) return

    setDebateLoading(true)
    setIsDebating(true)
    setDebateRounds([])
    setDebateRebuttalBuffer(new Map())
    setCurrentDebateRound(0)

    // 注意：实际的辩论流由 useDebateSSE hook 通过 SSE 接收
    // 这里只是标记状态，真正的数据流在 useDebateSSE 的回调中处理
    // SSE 连接会自动建立（因为 isDebating 变为 true）
  }

  // Stop debate (人工中断)
  const stopDebate = async () => {
    if (!sessionId) return

    try {
      await fetch(`/api/session/${sessionId}/stop`, {
        method: 'POST'
      })
      setIsDebating(false)
    } catch (error) {
      console.error('停止辩论失败:', error)
    }
  }

  // Generate Meta-Model Summary
  const generateSummary = async () => {
    if (!sessionId || Object.keys(modelResponses).length === 0) return

    setSummaryLoading(true)
    setShowSummary(true)

    try {
      console.log('[App] Generating summary for session:', sessionId)

      const response = await fetch(`http://localhost:8000/api/session/${sessionId}/summary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.detail || '生成决策建议失败')
      }

      const data = await response.json()
      console.log('[App] Summary response:', data)

      const summaryData: SummaryData = {
        rawMarkdown: data.summary || '综合分析报告已生成'
      }

      setSummaryData(summaryData)
      console.log('[App] Summary data:', summaryData)

    } catch (error) {
      console.error('生成汇总失败:', error)
      // 显示错误提示
      alert(`生成决策建议失败: ${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setSummaryLoading(false)
    }
  }

  // Expand models dynamically
  const expandModels = async (newModels: string[]) => {
    setExpanding(true)
    setShowModelSelector(false)

    try {
      // Add new models to selection
      const allModels = [...new Set([...selectedModels, ...newModels])]
      setSelectedModels(allModels)

      // If session exists, call expand API
      if (sessionId) {
        await fetch(`/api/session/${sessionId}/expand`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modelIds: newModels })
        })
      }

      // Simulate expansion delay
      await new Promise(resolve => setTimeout(resolve, 500))
    } catch (error) {
      console.error('扩容失败:', error)
    } finally {
      setExpanding(false)
    }
  }

  // 计算网格列数（智能响应式）
  const getGridCols = () => {
    const count = selectedModels.length
    if (count === 1) return 'grid-cols-1'
    if (count === 2) return 'sm:grid-cols-1 md:grid-cols-2'
    if (count === 3) return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
    if (count === 4) return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
    if (count <= 6) return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
    return 'sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
  }

  // 调试：暴露状态到全局
  React.useEffect(() => {
    (window as any).debugDebate = {
      debateRounds,
      debateRebuttalBuffer,
      currentDebateRound,
      isDebating
    };
  }, [debateRounds, debateRebuttalBuffer, currentDebateRound, isDebating]);

  // 使用 useDebateSSE Hook 监听辩论事件
  useDebateSSE({
    sessionId: isDebating ? sessionId : null,
    debateMode: debateMode,
    onRoundStart: (payload: DebateRoundStartPayload) => {
      console.log('[App] Debate round start:', payload)
      console.log('[App] Current debateRounds:', debateRounds)
      setCurrentDebateRound(payload.roundNumber)
      setDebateLoading(false)
    },
    onModelStart: (payload) => {
      console.log('[App] Model start:', payload)
      // 初始化该 rebuttal 的缓冲区
      setDebateRebuttalBuffer(prev => {
        const newMap = new Map(prev)
        newMap.set(payload.rebuttalId, '')
        return newMap
      })

      // 立即创建一个空的 rebuttal 到 rounds 中，让流式内容有地方显示
      const roundNum = payload.roundNumber || currentDebateRound
      setDebateRounds(prev => {
        const updated = [...prev]
        let roundIndex = updated.findIndex(r => r.roundNumber === roundNum)

        const newRebuttal: Rebuttal = {
          id: payload.rebuttalId,
          modelId: payload.modelId,
          targetModelId: payload.targetModelId || null,
          content: '',
          quotedText: null,
          timestamp: payload.timestamp || new Date().toISOString(),
          isComplete: false
        }

        if (roundIndex === -1) {
          // 创建新轮次
          updated.push({
            roundNumber: roundNum,
            rebuttals: [newRebuttal],
            timestamp: payload.timestamp || new Date().toISOString()
          })
        } else {
          // 检查是否已存在同 id 的 rebuttal，避免重复添加
          const exists = updated[roundIndex].rebuttals.some(r => r.id === payload.rebuttalId)
          if (!exists) {
            updated[roundIndex] = {
              ...updated[roundIndex],
              rebuttals: [...updated[roundIndex].rebuttals, newRebuttal]
            }
          }
        }
        return updated
      })
    },
    onModelChunk: (payload: DebateModelChunkPayload) => {
      console.log('[App] Model chunk received:', payload.chunk?.substring(0, 10))
      // 累积流式内容到 buffer
      setDebateRebuttalBuffer(prev => {
        const newMap = new Map(prev)
        const current = newMap.get(payload.rebuttalId) || ''
        newMap.set(payload.rebuttalId, current + payload.chunk)
        console.log(`[App] Buffer size for ${payload.rebuttalId}: ${(current + payload.chunk).length}`)
        return newMap
      })
    },
    onModelEnd: (payload: DebateModelEndPayload) => {
      console.log('[App] Model end:', payload)

      // 创建完整的 Rebuttal 对象
      const newRebuttal: Rebuttal = {
        id: payload.rebuttalId,
        modelId: payload.modelId,
        targetModelId: null,
        content: payload.content,
        quotedText: null,
        timestamp: payload.timestamp,
        isComplete: true
      }

      // 添加到对应的轮次
      setDebateRounds(prev => {
        const updated = [...prev]

        // ✅ 修复：使用 payload 中的 roundNumber，避免闭包陷阱
        const roundNum = payload.roundNumber
        let roundIndex = updated.findIndex(r => r.roundNumber === roundNum)

        if (roundIndex === -1) {
          // 创建新轮次
          console.log(`[App] Creating new round ${roundNum}`)
          updated.push({
            roundNumber: roundNum,
            rebuttals: [newRebuttal],
            timestamp: payload.timestamp
          })
        } else {
          // 添加到现有轮次
          console.log(`[App] Adding rebuttal to existing round ${roundNum}`)
          updated[roundIndex] = {
            ...updated[roundIndex],
            rebuttals: [...updated[roundIndex].rebuttals, newRebuttal]
          }
        }

        console.log(`[App] Updated debateRounds:`, updated)
        return updated
      })

      // 从缓冲区移除
      setDebateRebuttalBuffer(prev => {
        const newMap = new Map(prev)
        newMap.delete(payload.rebuttalId)
        return newMap
      })
    },
    onRoundEnd: (payload) => {
      console.log('[App] Round end:', payload)
    },
    onComplete: (payload: DebateCompletePayload) => {
      console.log('[App] Debate complete:', payload)
      setIsDebating(false)
      setDebateLoading(false)
    },
    onError: (payload) => {
      console.error('[App] Debate error:', payload)
      setIsDebating(false)
      setDebateLoading(false)
      alert(`辩论出错: ${payload.error}`)
    }
  })

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="border-b border-gray-800 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">AI 决策与辩论协作系统</h1>
            <p className="text-gray-400 text-sm mt-2">多模型并发回答、辩论与决策支持</p>
          </div>
          <button
            onClick={() => setShowAdminPanel(true)}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            管理后台
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto p-8 max-w-7xl">
        {/* Question Input & Model Selection */}
        <div className="bg-gray-800 rounded-lg p-6 shadow-lg mb-6">
          <form onSubmit={handleSubmit}>
            <div className="space-y-4">
              {/* Model Selection */}
              <div>
                <label className="block text-sm font-medium mb-3">
                  选择模型（可多选）
                </label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {availableModels.map(model => (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => toggleModel(model.id)}
                      disabled={loading || streaming}
                      className={`
                        px-4 py-3 rounded-lg border-2 transition-all text-left
                        ${selectedModels.includes(model.id)
                          ? 'border-blue-500 bg-blue-900/30'
                          : 'border-gray-600 bg-gray-700 hover:border-gray-500'
                        }
                        disabled:opacity-50 disabled:cursor-not-allowed
                      `}
                    >
                      <div className="font-medium text-sm">{model.name}</div>
                      <div className="text-xs text-gray-400 mt-1">{model.provider}</div>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  已选择 {selectedModels.length} 个模型
                </p>
              </div>

              {/* Question Input */}
              <div>
                <label className="block text-sm font-medium mb-2">
                  输入你的问题
                </label>
                <textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="例如：什么是人工智能？"
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 min-h-[100px]"
                  disabled={loading || streaming}
                />
              </div>

              <button
                type="submit"
                disabled={loading || streaming || !question.trim() || selectedModels.length === 0}
                className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
              >
                {loading ? '创建会话中...' : streaming ? `${selectedModels.length} 个模型回答中...` : '开始提问'}
              </button>
            </div>
          </form>
        </div>

        {/* Model Responses Grid */}
        {Object.keys(modelResponses).length > 0 && (
          <div className={`grid ${getGridCols()} gap-6 lg:gap-8`} style={{ gridAutoRows: '1fr' }}>
            {selectedModels.map(modelId => {
              const model = availableModels.find(m => m.id === modelId)
              const response = modelResponses[modelId]

              if (!model || !response) return null

              return (
                <div key={modelId} className="bg-gray-800 rounded-lg border-2 border-gray-700 overflow-hidden flex flex-col h-full">
                  {/* Header */}
                  <div className="px-4 py-3 bg-gray-750 border-b border-gray-700">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-lg">{model.name}</h3>
                        <p className="text-xs text-gray-400">{model.provider}</p>
                      </div>
                      {response.streaming && (
                        <span className="text-xs text-blue-400 animate-pulse">生成中...</span>
                      )}
                      {response.completed && !response.streaming && (
                        <span className="text-xs text-green-400">✓ 完成</span>
                      )}
                    </div>
                  </div>

                  {/* Content */}
                  <div className="flex-1 p-4 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800">
                    {response.content ? (
                      <div className="prose prose-sm md:prose-base prose-invert max-w-none text-sm md:text-base">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            // 自定义代码块样式，防止溢出
                            code: ({node, inline, className, children, ...props}: any) => {
                              return inline ? (
                                <code className={className} {...props}>{children}</code>
                              ) : (
                                <code className={`${className} block overflow-x-auto`} {...props}>
                                  {children}
                                </code>
                              )
                            },
                            // 表格响应式包装
                            table: ({node, children, ...props}: any) => (
                              <div className="overflow-x-auto">
                                <table {...props}>{children}</table>
                              </div>
                            )
                          }}
                        >
                          {response.content}
                        </ReactMarkdown>
                      </div>
                    ) : modelErrors[modelId] ? (
                      <div className="text-red-400 text-sm">
                        <div className="flex items-start gap-2">
                          <span className="text-red-500 text-lg">⚠️</span>
                          <div>
                            <p className="font-semibold mb-1">生成失败</p>
                            <p className="text-red-300 text-xs">{modelErrors[modelId]}</p>
                          </div>
                        </div>
                      </div>
                    ) : response.completed ? (
                      <div className="text-gray-500 text-sm italic">
                        <p>该模型未生成任何内容。</p>
                        <p className="text-xs mt-1 text-gray-600">可能原因：Token已耗尽或API配置错误</p>
                      </div>
                    ) : (
                      <div className="text-gray-500 text-sm italic">
                        等待回答...
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="px-4 py-2 border-t border-gray-700 text-xs text-gray-500">
                    {response.content && (
                      <span>{response.content.length} 字符</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Debate Controls */}
        {Object.keys(modelResponses).length > 0 && !streaming && (
          <div className="mt-8">
            {/* Debate Mode Selector */}
            <div className="bg-gray-800 rounded-lg p-6">
              <h3 className="text-xl font-semibold mb-4">辩论模式</h3>

              <div className="flex flex-wrap gap-3 mb-4">
                <button
                  onClick={() => setDebateMode('sequential')}
                  disabled={isDebating || debateLoading}
                  className={`
                    px-4 py-2 rounded-lg border-2 transition-all
                    ${debateMode === 'sequential'
                      ? 'border-blue-500 bg-blue-900/30'
                      : 'border-gray-600 bg-gray-700 hover:border-gray-500'
                    }
                    disabled:opacity-50
                  `}
                >
                  顺序模式
                  <span className="block text-xs text-gray-400">模型轮流发言</span>
                </button>

                <button
                  onClick={() => setDebateMode('concurrent')}
                  disabled={isDebating || debateLoading}
                  className={`
                    px-4 py-2 rounded-lg border-2 transition-all
                    ${debateMode === 'concurrent'
                      ? 'border-blue-500 bg-blue-900/30'
                      : 'border-gray-600 bg-gray-700 hover:border-gray-500'
                    }
                    disabled:opacity-50
                  `}
                >
                  并发模式
                  <span className="block text-xs text-gray-400">模型同时发言</span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-4">
                {!isDebating ? (
                  <button
                    onClick={startDebate}
                    disabled={debateLoading || selectedModels.length < 2 || hasEmptyOutputs}
                    className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
                  >
                    {debateLoading ? '辩论中...' : '开启辩论'}
                  </button>
                ) : (
                  <button
                    onClick={stopDebate}
                    disabled={debateLoading}
                    className="px-6 py-3 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
                  >
                    停止辩论
                  </button>
                )}

                {/* 提示信息 */}
                {hasEmptyOutputs && !isDebating && (
                  <div className="flex items-center text-yellow-500 text-sm px-4 py-2 bg-yellow-900/20 rounded-lg border border-yellow-700">
                    <span className="mr-2">⚠️</span>
                    <span>部分模型未生成回答，辩论功能已禁用。请重新提问或检查API配置。</span>
                  </div>
                )}
              </div>

              {selectedModels.length < 2 && (
                <p className="text-xs text-yellow-400 mt-3">
                  选择至少 2 个模型才能开始辩论
                </p>
              )}
            </div>

            {/* Debate Timeline */}
            {debateRounds.length > 0 && (
              <div className="mt-6 bg-gray-800 rounded-lg p-6">
                <h3 className="text-xl font-semibold mb-4">辩论时间轴</h3>

                {debateRounds.map((round, roundIdx) => (
                  <div key={round.roundNumber} className="mb-6">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="px-3 py-1 bg-blue-900/50 rounded-full text-sm">
                        第 {round.roundNumber} 轮
                      </span>
                      <span className="text-xs text-gray-400">
                        {debateMode === 'sequential' ? '顺序发言' : '并发发言'}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {round.rebuttals.map((rebuttal, idx) => {
                        const model = availableModels.find(m => m.id === rebuttal.modelId)
                        const targetModel = availableModels.find(m => m.id === rebuttal.targetModelId)

                        // 检查是否有流式内容
                        const streamingContent = debateRebuttalBuffer.get(rebuttal.id)
                        const displayContent = streamingContent || rebuttal.content
                        const isStreaming = !!streamingContent

                        return (
                          <div
                            key={rebuttal.id}
                            className="bg-gray-750 border-l-4 border-red-500 rounded-r-lg p-4"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="font-medium text-red-400">
                                {model?.name} {targetModel ? `反驳 ${targetModel.name}` : '的观点'}
                              </span>
                              {isStreaming && (
                                <span className="flex items-center gap-2 text-xs text-blue-400">
                                  <span className="w-2 h-2 bg-blue-400 rounded-full animate-pulse"></span>
                                  生成中...
                                </span>
                              )}
                            </div>

                            {/* Quoted Text - 如果有的话 */}
                            {rebuttal.quotedText && targetModel && (
                              <div className="bg-gray-900/50 rounded p-3 mb-3">
                                <p className="text-xs text-gray-500 mb-1">引用 {targetModel.name} 的回答：</p>
                                <p className="text-sm text-gray-400 italic">
                                  "{rebuttal.quotedText}"
                                </p>
                              </div>
                            )}

                            {/* Rebuttal Content - 支持流式和 Markdown */}
                            <div className="text-gray-300 prose prose-sm prose-invert max-w-none">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {displayContent}
                              </ReactMarkdown>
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
        )}

        {/* Meta-Model Summary Button */}
        {Object.keys(modelResponses).length > 0 && !streaming && (
          <div className="mt-8">
            <button
              onClick={generateSummary}
              disabled={summaryLoading}
              className="w-full px-6 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 disabled:from-gray-600 disabled:to-gray-600 rounded-lg font-medium transition-all flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              {summaryLoading ? '分析中...' : '生成决策建议'}
            </button>
          </div>
        )}

        {/* Summary Panel (Drawer Style) */}
        {/* Magic Button (Floating) */}
        {sessionId && !streaming && (
          <button
            onClick={() => setShowModelSelector(true)}
            disabled={expanding}
            className="fixed bottom-8 right-8 z-40 w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-full shadow-lg hover:shadow-xl transition-all flex items-center justify-center animate-bounce"
            title="召唤更多模型"
          >
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </button>
        )}

        {/* Admin Panel Modal */}
        {showAdminPanel && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowAdminPanel(false)}
            />

            {/* Modal */}
            <div className="relative w-full max-w-3xl bg-gray-800 rounded-xl shadow-2xl p-6 m-4 max-h-[80vh] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold">管理后台</h2>
                  <p className="text-sm text-gray-400">配置 API Keys 和系统设置</p>
                </div>
                <button
                  onClick={() => setShowAdminPanel(false)}
                  className="p-2 hover:bg-gray-700 rounded-lg transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Tabs */}
              <div className="flex gap-2 mb-6 border-b border-gray-700 pb-2">
                <button className="px-4 py-2 bg-blue-600 rounded-lg text-sm">API Keys</button>
                <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm">Prompt 模板</button>
                <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm">路由策略</button>
              </div>

              {/* API Keys Section */}
              <div className="space-y-4 overflow-y-auto flex-1">
                <div className="bg-gray-750 rounded-lg p-4">
                  <h3 className="font-semibold mb-3">已配置的 API Keys</h3>

                  <div className="space-y-3">
                    {availableModels.map(model => (
                      <div key={model.id} className="flex items-center justify-between bg-gray-900/50 rounded-lg p-3">
                        <div>
                          <div className="font-medium">{model.name}</div>
                          <div className="text-xs text-gray-500">{model.provider}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-1 bg-green-900/50 text-green-400 rounded text-xs">
                            已配置
                          </span>
                          <button className="text-blue-400 text-sm hover:text-blue-300">
                            编辑
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-gray-750 rounded-lg p-4">
                  <h3 className="font-semibold mb-3">系统状态</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-900/50 rounded-lg p-3">
                      <div className="text-2xl font-bold text-green-400">4</div>
                      <div className="text-sm text-gray-400">可用模型</div>
                    </div>
                    <div className="bg-gray-900/50 rounded-lg p-3">
                      <div className="text-2xl font-bold text-blue-400">1</div>
                      <div className="text-sm text-gray-400">活跃会话</div>
                    </div>
                  </div>
                </div>

                <div className="bg-yellow-900/20 border border-yellow-700 rounded-lg p-4">
                  <h3 className="font-semibold text-yellow-400 mb-2">安全提示</h3>
                  <p className="text-sm text-gray-400">
                    API Keys 已加密存储在 .env 文件中。请勿将包含真实 API Keys 的 .env 文件提交到版本控制系统。
                  </p>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-6 pt-4 border-t border-gray-700 flex justify-end gap-3">
                <button
                  onClick={() => setShowAdminPanel(false)}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Model Selector Modal */}
        {showModelSelector && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowModelSelector(false)}
            />

            {/* Modal */}
            <div className="relative w-full max-w-md bg-gray-800 rounded-xl shadow-2xl p-6 m-4">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-bold">召唤更多验证</h2>
                  <p className="text-sm text-gray-400">选择要添加的 AI 模型</p>
                </div>
                <button
                  onClick={() => setShowModelSelector(false)}
                  className="p-2 hover:bg-gray-700 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="space-y-3">
                {availableModels.map(model => {
                  const isSelected = selectedModels.includes(model.id)
                  const isCurrent = modelResponses[model.id]?.completed

                  return (
                    <button
                      key={model.id}
                      onClick={() => {
                        if (!isSelected) {
                          expandModels([model.id])
                        }
                      }}
                      disabled={isSelected || isCurrent}
                      className={`
                        w-full px-4 py-3 rounded-lg border-2 transition-all flex items-center justify-between
                        ${isSelected
                          ? 'border-green-500 bg-green-900/20'
                          : isCurrent
                            ? 'border-gray-600 bg-gray-700/50 opacity-50'
                            : 'border-gray-600 hover:border-blue-500 hover:bg-gray-700'
                        }
                      `}
                    >
                      <div className="text-left">
                        <div className="font-medium">{model.name}</div>
                        <div className="text-xs text-gray-400">{model.provider}</div>
                      </div>
                      {isSelected && (
                        <span className="text-green-400 text-sm">已添加</span>
                      )}
                      {isCurrent && (
                        <span className="text-gray-500 text-sm">已有回答</span>
                      )}
                    </button>
                  )
                })}
              </div>

              <p className="text-xs text-gray-500 mt-4 text-center">
                点击模型卡片即可添加到当前会话
              </p>
            </div>
          </div>
        )}

        {/* Summary Panel (Drawer Style) */}
        {showSummary && (
          <div className="fixed inset-0 z-50 flex items-end justify-end">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setShowSummary(false)}
            />

            {/* Drawer Panel */}
            <div className="relative w-full max-w-2xl h-[80vh] bg-gray-900 rounded-t-2xl shadow-2xl overflow-hidden flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
                <div>
                  <h2 className="text-xl font-bold">Meta-Model 决策分析</h2>
                  <p className="text-sm text-gray-400">综合多个 AI 模型的输出</p>
                </div>
                <button
                  onClick={() => setShowSummary(false)}
                  className="p-2 hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto p-6">
                {summaryLoading ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
                      <p className="text-gray-400">AI 正在分析中...</p>
                    </div>
                  </div>
                ) : summaryData ? (
                  <div className="prose prose-sm md:prose-base prose-invert max-w-none">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({node, children, ...props}: any) => (
                          <h2 className="text-xl font-bold mt-6 mb-3 flex items-center gap-2" {...props}>
                            <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                            {children}
                          </h2>
                        ),
                        h2: ({node, children, ...props}: any) => (
                          <h3 className="text-lg font-semibold mt-4 mb-2" {...props}>{children}</h3>
                        ),
                        ul: ({node, children, ...props}: any) => (
                          <ul className="space-y-1 list-disc list-inside text-gray-300" {...props}>{children}</ul>
                        ),
                        ol: ({node, children, ...props}: any) => (
                          <ol className="space-y-1 list-decimal list-inside text-gray-300" {...props}>{children}</ol>
                        ),
                        blockquote: ({node, children, ...props}: any) => (
                          <blockquote className="border-l-4 border-gray-500 pl-4 italic text-gray-400" {...props}>{children}</blockquote>
                        ),
                        strong: ({node, children, ...props}: any) => (
                          <strong className="text-white font-semibold" {...props}>{children}</strong>
                        ),
                        hr: () => (
                          <hr className="border-gray-700 my-4" />
                        )
                      }}
                    >
                      {summaryData.rawMarkdown}
                    </ReactMarkdown>
                  </div>
                ) : null}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-gray-700 flex gap-3">
                <button
                  onClick={() => {
                    // Copy to clipboard
                    if (summaryData) {
                      const text = `问题: ${question}\n\n${summaryData.rawMarkdown}`
                      navigator.clipboard.writeText(text)
                      alert('已复制到剪贴板')
                    }
                  }}
                  className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
                >
                  复制报告
                </button>
                <button
                  onClick={() => setShowSummary(false)}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
