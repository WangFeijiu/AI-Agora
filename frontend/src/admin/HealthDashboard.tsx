/**
 * HealthDashboard — model availability and latency overview
 */
import React, { useState, useEffect } from 'react'

interface HealthCheck {
  model_id: string
  status: string
  latency_ms: number | null
  error?: string
}

interface ModelInfo {
  id: string
  name: string
  health?: string
  latency_ms?: number | null
}

export const HealthDashboard: React.FC = () => {
  const [models, setModels] = useState<ModelInfo[]>([])
  const [checks, setChecks] = useState<HealthCheck[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = async () => {
    setLoading(true)
    try {
      const [modelsRes, healthRes] = await Promise.all([
        fetch('/api/admin/models').then(r => r.json()),
        fetch('/api/admin/health').then(r => r.json()),
      ])
      setModels(modelsRes.models || [])
      setChecks(healthRes.checks || [])
    } catch { /* ignore */ }
    setLoading(false)
  }

  useEffect(() => { refresh() }, [])

  const statusColor = (status: string) => {
    if (status === 'healthy' || status === 'available' || status === 'registered') return 'text-green-400'
    if (status === 'unhealthy' || status === 'error') return 'text-red-400'
    return 'text-yellow-400'
  }

  const latencyColor = (ms: number | null | undefined) => {
    if (!ms) return 'text-gray-500'
    if (ms < 2000) return 'text-green-400'
    if (ms < 5000) return 'text-yellow-400'
    return 'text-red-400'
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-medium text-gray-400">模型健康状态</h3>
        <button onClick={refresh} disabled={loading}
          className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded transition-colors">
          {loading ? '刷新中...' : '刷新'}
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-700/50 rounded-lg p-3 text-center">
          <div className="text-2xl font-bold text-white">{models.length}</div>
          <div className="text-xs text-gray-400">已注册模型</div>
        </div>
        <div className="bg-gray-700/50 rounded-lg p-3 text-center">
          <div className="text-2xl font-bold text-green-400">
            {checks.filter(c => c.status === 'healthy').length || models.filter(m => m.health === 'registered').length}
          </div>
          <div className="text-xs text-gray-400">可用</div>
        </div>
        <div className="bg-gray-700/50 rounded-lg p-3 text-center">
          <div className="text-2xl font-bold text-yellow-400">
            {checks.length > 0 ? checks.filter(c => c.status !== 'healthy').length : '—'}
          </div>
          <div className="text-xs text-gray-400">异常</div>
        </div>
      </div>

      {/* Model list */}
      <div className="space-y-2">
        {models.map(model => {
          const check = checks.find(c => c.model_id === model.id)
          const status = check?.status || model.health || 'unknown'
          const latency = check?.latency_ms || model.latency_ms

          return (
            <div key={model.id} className="bg-gray-700/30 rounded-lg p-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{model.name}</div>
                <div className="text-xs text-gray-500">{model.provider}</div>
              </div>
              <div className="flex items-center gap-4">
                {latency != null && (
                  <span className={`text-xs font-mono ${latencyColor(latency)}`}>
                    {latency}ms
                  </span>
                )}
                <span className={`text-xs font-medium ${statusColor(status)}`}>
                  {status === 'registered' ? '● 已注册' : status === 'healthy' ? '● 正常' : `● ${status}`}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
