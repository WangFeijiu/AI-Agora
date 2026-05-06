import { useState, useEffect } from 'react'
import type { PresetRole, RoundTableRoleParam } from '../types'

interface ModelInfo {
  id: string
  name: string
  provider: string
}

export type RoundTableRoleMode = 'default' | 'unified' | 'free'

interface Props {
  selectedModels: string[]
  availableModels: ModelInfo[]
  mode: RoundTableRoleMode
  onModeChange: (mode: RoundTableRoleMode) => void
  /** 统一角色模式下使用 */
  unifiedRole: RoundTableRoleParam | null
  onUnifiedRoleChange: (role: RoundTableRoleParam | null) => void
  /** 自由模式下使用 — 每个模型的角色分配 */
  freeAssignments: Record<string, RoundTableRoleParam | null>
  onFreeAssignmentsChange: (assignments: Record<string, RoundTableRoleParam | null>) => void
  /** 单模型多角色模式下使用 */
  singleModelRoles?: RoundTableRoleParam[]
  onSingleModelRolesChange?: (roles: RoundTableRoleParam[]) => void
  disabled?: boolean
}

export function RoleAssignment({
  selectedModels,
  availableModels,
  mode,
  onModeChange,
  unifiedRole,
  onUnifiedRoleChange,
  freeAssignments,
  onFreeAssignmentsChange,
  singleModelRoles = [],
  onSingleModelRolesChange,
  disabled,
}: Props) {
  const [presetRoles, setPresetRoles] = useState<PresetRole[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/round-table/preset-roles')
      .then(r => r.json())
      .then(data => setPresetRoles(data.roles || []))
      .catch(() => setPresetRoles([]))
      .finally(() => setLoading(false))
  }, [])

  // 当选中模型变化时，初始化自由模式的分配
  useEffect(() => {
    const next: Record<string, RoundTableRoleParam | null> = {}
    selectedModels.forEach(id => {
      next[id] = freeAssignments[id] ?? null
    })
    onFreeAssignmentsChange(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModels])

  const handleUnifiedRoleChange = (roleId: string) => {
    const preset = presetRoles.find(r => r.id === roleId)
    if (!preset) {
      onUnifiedRoleChange(null)
      return
    }
    onUnifiedRoleChange({
      id: preset.id,
      name: preset.name,
      description: preset.description,
      icon: preset.icon,
      color: preset.color,
    })
  }

  const handleFreeRoleChange = (modelId: string, roleId: string) => {
    const preset = presetRoles.find(r => r.id === roleId)
    onFreeAssignmentsChange({
      ...freeAssignments,
      [modelId]: preset
        ? { id: preset.id, name: preset.name, description: preset.description, icon: preset.icon, color: preset.color }
        : null,
    })
  }

  const getModelName = (id: string) => availableModels.find(m => m.id === id)?.name || id

  // 单模型多角色处理
  const handleRoleCountChange = (count: number) => {
    const current = singleModelRoles || []
    if (count > current.length) {
      // 添加空位
      const next = [...current, ...Array(count - current.length).fill(null)]
      onSingleModelRolesChange?.(next)
    } else {
      // 截断
      onSingleModelRolesChange?.(current.slice(0, count))
    }
  }

  const handleSingleModelRoleChange = (index: number, roleId: string) => {
    const preset = presetRoles.find(r => r.id === roleId)
    const current = [...(singleModelRoles || [])]
    current[index] = preset
      ? { id: preset.id, name: preset.name, description: preset.description, icon: preset.icon, color: preset.color }
      : null
    onSingleModelRolesChange?.(current)
  }

  if (loading) return <div className="text-xs text-gray-500 py-2">加载角色列表...</div>
  if (presetRoles.length === 0) return <div className="text-xs text-gray-500 py-2">暂无可用角色</div>

  return (
    <div className="space-y-4">
      {/* 模式选择 */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'default' as const, label: '默认模式', desc: '模型以自身身份讨论' },
          { key: 'unified' as const, label: '统一角色', desc: '所有模型扮演同一角色' },
          { key: 'free' as const, label: '自由分配', desc: '为每个模型分配不同角色' },
        ].map(opt => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onModeChange(opt.key)}
            disabled={disabled}
            className={`flex-1 min-w-[140px] px-4 py-3 rounded-lg border-2 text-left transition-all ${
              mode === opt.key
                ? 'border-green-500 bg-green-900/20'
                : 'border-gray-600 bg-gray-700/50 hover:border-gray-500'
            } disabled:opacity-50`}
          >
            <div className="text-sm font-medium text-gray-200">{opt.label}</div>
            <div className="text-xs text-gray-400 mt-0.5">{opt.desc}</div>
          </button>
        ))}
      </div>

      {/* 统一角色模式 */}
      {mode === 'unified' && (
        <div className="bg-gray-750 rounded-lg p-4 border border-gray-700">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            选择统一角色
          </label>
          <select
            value={unifiedRole?.id || ''}
            onChange={e => handleUnifiedRoleChange(e.target.value)}
            disabled={disabled}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-green-500"
          >
            <option value="">请选择角色...</option>
            {presetRoles.map(r => (
              <option key={r.id} value={r.id}>
                {r.icon} {r.name} — {r.description}
              </option>
            ))}
          </select>
          {unifiedRole && (
            <div className="mt-3 flex items-center gap-2 text-sm text-gray-300">
              <span style={{ color: unifiedRole.color }}>{unifiedRole.icon}</span>
              <span>
                所有 {selectedModels.length} 个模型将以「{unifiedRole.name}」身份参与讨论
              </span>
            </div>
          )}
        </div>
      )}

      {/* 自由分配模式 — 每个模型都可以选角色，或单模型多角色 */}
      {mode === 'free' && (
        <div className="bg-gray-750 rounded-lg p-4 border border-gray-700 space-y-2">
          {selectedModels.length === 1 ? (
            <>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                单模型多角色 — 为 {getModelName(selectedModels[0])} 分配多个角色
              </label>
              <div className="flex items-center gap-3 mb-3">
                <span className="text-sm text-gray-400">角色数量</span>
                <select
                  value={singleModelRoles?.length || 2}
                  onChange={e => handleRoleCountChange(Number(e.target.value))}
                  disabled={disabled}
                  className="px-2 py-1.5 bg-gray-700 border border-gray-600 rounded-md text-sm focus:outline-none focus:border-green-500"
                >
                  {[2, 3, 4].map(n => (
                    <option key={n} value={n}>{n} 个角色</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                {Array.from({ length: singleModelRoles?.length || 2 }).map((_, idx) => {
                  const role = singleModelRoles?.[idx]
                  return (
                    <div key={idx} className="flex items-center gap-3">
                      <span className="text-sm text-gray-400 min-w-[60px]">角色 {idx + 1}</span>
                      <select
                        value={role?.id || ''}
                        onChange={e => handleSingleModelRoleChange(idx, e.target.value)}
                        disabled={disabled}
                        className="flex-1 px-2 py-1.5 bg-gray-700 border border-gray-600 rounded-md text-sm focus:outline-none focus:border-green-500"
                      >
                        <option value="">选择角色...</option>
                        {presetRoles.map(r => (
                          <option key={r.id} value={r.id}>
                            {r.icon} {r.name}
                          </option>
                        ))}
                      </select>
                      {role && (
                        <span style={{ color: role.color }} className="text-lg">
                          {role.icon}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                为每个模型分配角色
              </label>
              {selectedModels.map(id => {
                const model = availableModels.find(m => m.id === id)
                const role = freeAssignments[id]
                return (
                  <div key={id} className="flex items-center gap-3">
                    <span className="text-sm text-gray-300 min-w-[140px]">
                      {model?.name || id}
                    </span>
                    <select
                      value={role?.id || ''}
                      onChange={e => handleFreeRoleChange(id, e.target.value)}
                      disabled={disabled}
                      className="flex-1 px-2 py-1.5 bg-gray-700 border border-gray-600 rounded-md text-sm focus:outline-none focus:border-green-500"
                    >
                      <option value="">选择角色...</option>
                      {presetRoles.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.icon} {r.name}
                        </option>
                      ))}
                    </select>
                    {role && (
                      <span style={{ color: role.color }} className="text-lg">
                        {role.icon}
                      </span>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}

      {/* 默认模式提示 */}
      {mode === 'default' && (
        <div className="bg-gray-750 rounded-lg p-4 border border-gray-700 text-sm text-gray-400">
          {selectedModels.length === 1
            ? '单个模型将以自身身份参与圆桌讨论。'
            : '所有模型将以自身身份参与圆桌讨论，不设角色扮演。'}
        </div>
      )}
    </div>
  )
}
