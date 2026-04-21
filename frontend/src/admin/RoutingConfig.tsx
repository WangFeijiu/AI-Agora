import React, { useState, useEffect } from 'react'

interface ModelInfo {
  id: string
  name: string
  provider: string
}

interface RoutingView {
  generators: string[]
  summarizer: string | null
  total: number
}

export const RoutingConfig: React.FC = () => {
  const [models, setModels] = useState<ModelInfo[]>([])
  const [summarizer, setSummarizer] = useState<string>('')

  useEffect(() => { loadModels() }, [])

  const loadModels = async () => {
    try {
      const res = await fetch('/api/admin/models')
      const data = await res.json()
      setModels(data.models || [])
      // Read current summarizer from first session context (simplified)
      setSummarizer('MiniMax-M2.5-highspeed')
    } catch { /* ignore */ }
  }

  const generators = models.map(m => m.id)
  const summarizerModel = models.find(m => m.id === summarizer)

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-green-900/20 border border-green-800 rounded-lg p-3">
          <div className="text-xs text-green-400 mb-1">输出者模型</div>
          <div className="text-xl font-bold text-green-300">{generators.length}</div>
          <div className="text-[10px] text-green-500">参与生成和辩论</div>
        </div>
        <div className="bg-blue-900/20 border border-blue-800 rounded-lg p-3">
          <div className="text-xs text-blue-400 mb-1">汇总者模型</div>
          <div className="text-lg font-bold text-blue-300">{summarizerModel?.name || '未配置'}</div>
          <div className="text-[10px] text-blue-500">负责最终汇总</div>
        </div>
        <div className="bg-purple-900/20 border border-purple-800 rounded-lg p-3">
          <div className="text-xs text-purple-400 mb-1">总模型数</div>
          <div className="text-xl font-bold text-purple-300">{models.length}</div>
          <div className="text-[10px] text-purple-500">已注册模型</div>
        </div>
      </div>

      {/* Model roles */}
      <div>
        <h3 className="text-sm font-medium text-gray-300 mb-2">角色分配</h3>
        <div className="space-y-2">
          {models.map(m => {
            const isSummarizer = m.id === summarizer
            return (
              <div key={m.id} className="flex items-center justify-between bg-gray-900/50 rounded-lg p-2">
                <div className="flex items-center gap-2">
                  <div className="font-medium text-sm">{m.name}</div>
                  <span className="text-xs text-gray-500">{m.provider}</span>
                </div>
                <div className="flex gap-1">
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-900/50 text-green-300">输出者</span>
                  {isSummarizer && <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-900/50 text-blue-300">汇总者</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {generators.length < 2 && (
        <div className="bg-yellow-900/20 border border-yellow-700 rounded-lg p-3">
          <p className="text-xs text-yellow-300">至少需要 2 个模型才能启动辩论</p>
        </div>
      )}
    </div>
  )
}
