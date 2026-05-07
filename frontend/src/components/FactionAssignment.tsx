import { useState, useEffect } from 'react'
import type { FactionPreset } from '../types'

interface ModelInfo {
  id: string
  name: string
  provider: string
}

interface Props {
  selectedModels: string[]
  availableModels: ModelInfo[]
  assignments: Record<string, FactionPreset | null>
  onAssignmentsChange: (a: Record<string, FactionPreset | null>) => void
  disabled?: boolean
}

export function FactionAssignment({
  selectedModels,
  availableModels,
  assignments,
  onAssignmentsChange,
  disabled,
}: Props) {
  const [factions, setFactions] = useState<FactionPreset[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/faction-debate/preset-factions')
      .then(r => r.json())
      .then(data => setFactions(data.factions || []))
      .catch(() => setFactions([]))
      .finally(() => setLoading(false))
  }, [])

  const handleFactionChange = (modelId: string, factionId: string) => {
    const faction = factions.find(f => f.id === factionId) || null
    onAssignmentsChange({ ...assignments, [modelId]: faction })
  }

  // Faction stats
  const stats: Record<string, number> = {}
  for (const id of selectedModels) {
    const f = assignments[id]
    if (f) stats[f.name] = (stats[f.name] || 0) + 1
  }

  const uniqueFactions = new Set(Object.values(assignments).map(f => f?.name).filter(Boolean)).size

  if (loading) return <div className="text-xs text-gray-500 py-2">加载阵营列表...</div>
  if (factions.length === 0) return <div className="text-xs text-gray-500 py-2">暂无可用阵营</div>

  return (
    <div className="space-y-4">
      {/* Model -> Faction assignment */}
      <div className="space-y-2">
        {selectedModels.map(id => {
          const model = availableModels.find(m => m.id === id)
          const faction = assignments[id]
          return (
            <div key={id} className="flex items-center gap-3">
              <span className="text-sm text-gray-300 min-w-[160px]">
                {model?.name || id}
              </span>
              <select
                value={faction?.id || ''}
                onChange={e => handleFactionChange(id, e.target.value)}
                disabled={disabled}
                className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-red-500"
              >
                <option value="">选择阵营...</option>
                {factions.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.icon} {f.name} — {f.description}
                  </option>
                ))}
              </select>
              {faction && (
                <span style={{ color: faction.color }} className="text-lg">{faction.icon}</span>
              )}
            </div>
          )
        })}
      </div>

      {/* Stats */}
      {Object.keys(stats).length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(stats).map(([name, count]) => {
            const f = factions.find(x => x.name === name)
            return (
              <span key={name} className="px-2 py-1 rounded-full border" style={{
                borderColor: f?.color || '#6b7280',
                color: f?.color || '#9ca3af',
                backgroundColor: `${f?.color || '#6b7280'}15`,
              }}>
                {f?.icon} {name}: {count} 个模型
              </span>
            )
          })}
        </div>
      )}

      {uniqueFactions < 2 && selectedModels.length >= 2 && (
        <p className="text-xs text-yellow-400">至少需要分配 2 个不同阵营才能开始辩论赛</p>
      )}
    </div>
  )
}
