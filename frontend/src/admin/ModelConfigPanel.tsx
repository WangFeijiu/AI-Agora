import React, { useState, useEffect } from 'react'

interface ModelInfo {
  id: string
  name: string
  provider: string
  health?: string
  latency_ms?: number | null
}

export const ModelConfigPanel: React.FC = () => {
  const [models, setModels] = useState<ModelInfo[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newKey, setNewKey] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => { loadModels() }, [])

  const loadModels = async (refresh = false) => {
    try {
      const url = `/api/admin/models${refresh ? '?refresh_health=true' : ''}`
      const res = await fetch(url)
      const data = await res.json()
      setModels(data.models || [])
    } catch { /* ignore */ }
  }

  const handleCheckHealth = async () => {
    setChecking(true)
    await loadModels(true)
    setChecking(false)
  }

  const handleUpdateKey = async (modelId: string) => {
    if (!newKey.trim()) return
    try {
      const res = await fetch(`/api/admin/models/${modelId}/key`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: newKey }),
      })
      if (res.ok) {
        setEditingId(null)
        setNewKey('')
        loadModels()
      } else {
        const err = await res.json()
        alert(err.detail || '更新失败')
      }
    } catch { alert('网络错误') }
  }

  const healthColor = (h?: string) => {
    switch (h) {
      case 'healthy': return 'bg-green-500'
      case 'degraded': return 'bg-yellow-500'
      case 'unavailable': return 'bg-red-500'
      default: return 'bg-gray-500'
    }
  }

  const healthText = (h?: string) => {
    switch (h) {
      case 'healthy': return '健康'
      case 'degraded': return '降级'
      case 'unavailable': return '不可用'
      default: return '已注册'
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium text-gray-300">已配置模型</h3>
        <button onClick={handleCheckHealth} disabled={checking}
          className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded transition-colors">
          {checking ? '检测中...' : '健康检查'}
        </button>
      </div>

      {models.map(m => (
        <div key={m.id} className="bg-gray-900/50 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 flex-1">
              <div className={`w-2.5 h-2.5 rounded-full ${healthColor(m.health)}`} />
              <div>
                <div className="font-medium text-sm">{m.name}</div>
                <div className="text-xs text-gray-500">{m.provider} {m.latency_ms ? `· ${m.latency_ms.toFixed(0)}ms` : ''}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2 py-0.5 rounded ${healthColor(m.health)} text-white`}>{healthText(m.health)}</span>
              {editingId === m.id ? (
                <>
                  <input type="password" value={newKey} onChange={e => setNewKey(e.target.value)}
                    className="px-2 py-1 text-xs bg-gray-700 border border-gray-600 rounded w-32" placeholder="新 API Key" />
                  <button onClick={() => handleUpdateKey(m.id)} className="px-2 py-1 text-xs bg-green-600 hover:bg-green-700 rounded">保存</button>
                  <button onClick={() => { setEditingId(null); setNewKey('') }} className="px-2 py-1 text-xs bg-gray-600 hover:bg-gray-500 rounded">取消</button>
                </>
              ) : (
                <button onClick={() => setEditingId(m.id)} className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded">更新 Key</button>
              )}
            </div>
          </div>
        </div>
      ))}

      {models.length === 0 && <p className="text-sm text-gray-500 text-center py-4">暂无已配置的模型</p>}
    </div>
  )
}
