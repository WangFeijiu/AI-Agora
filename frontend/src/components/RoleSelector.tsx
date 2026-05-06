import React, { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { PresetRole, RoundTableRoleParam } from '../types/debate'

interface Props {
  selectedRoles: RoundTableRoleParam[]
  onRolesChange: (roles: RoundTableRoleParam[]) => void
  disabled?: boolean
  maxRoles?: number
  minRoles?: number
}

export const RoleSelector: React.FC<Props> = ({
  selectedRoles,
  onRolesChange,
  disabled = false,
  maxRoles = 5,
  minRoles = 2,
}) => {
  const [presetRoles, setPresetRoles] = useState<PresetRole[]>([])
  const [loading, setLoading] = useState(true)
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customDesc, setCustomDesc] = useState('')

  // 加载预设角色
  useEffect(() => {
    fetch('/api/round-table/preset-roles')
      .then(res => res.json())
      .then(data => {
        setPresetRoles(data.roles || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const isSelected = useCallback(
    (roleId: string) => selectedRoles.some(r => r.id === roleId),
    [selectedRoles]
  )

  const toggleRole = useCallback(
    (preset: PresetRole) => {
      if (disabled) return
      if (isSelected(preset.id)) {
        onRolesChange(selectedRoles.filter(r => r.id !== preset.id))
      } else if (selectedRoles.length < maxRoles) {
        onRolesChange([...selectedRoles, {
          id: preset.id,
          name: preset.name,
          description: preset.description,
          icon: preset.icon,
          color: preset.color,
        }])
      }
    },
    [disabled, isSelected, selectedRoles, onRolesChange, maxRoles]
  )
  const addCustomRole = useCallback(() => {
    if (!customName.trim() || disabled) return
    if (selectedRoles.length >= maxRoles) return
    const customRole: RoundTableRoleParam = {
      name: customName.trim(),
      description: customDesc.trim() || `自定义角色：${customName.trim()}`,
      icon: '✨',
      color: '#6b7280',
    }
    onRolesChange([...selectedRoles, customRole])
    setCustomName('')
    setCustomDesc('')
    setShowCustomForm(false)
  }, [customName, customDesc, disabled, selectedRoles, onRolesChange, maxRoles])

  const removeRole = useCallback(
    (index: number) => {
      if (disabled) return
      onRolesChange(selectedRoles.filter((_, i) => i !== index))
    },
    [disabled, selectedRoles, onRolesChange]
  )

  const atMax = selectedRoles.length >= maxRoles
  const validCount = selectedRoles.length >= minRoles

  return (
    <div className="space-y-4">
      {/* 已选角色标签 */}
      {selectedRoles.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedRoles.map((role, idx) => (
            <motion.span
              key={role.id || `custom-${idx}`}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border"
              style={{
                borderColor: role.color || '#6b7280',
                backgroundColor: `${role.color || '#6b7280'}20`,
                color: role.color || '#9ca3af',
              }}
            >
              <span>{role.icon || '✨'}</span>
              <span>{role.name}</span>
              {!disabled && (
                <button
                  onClick={() => removeRole(idx)}
                  className="ml-1 w-4 h-4 rounded-full bg-gray-600 hover:bg-red-500 flex items-center justify-center transition-colors"
                  aria-label={`移除 ${role.name}`}
                >
                  <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </motion.span>
          ))}
          <span className={`text-xs self-center ${validCount ? 'text-green-400' : 'text-yellow-400'}`}>
            {selectedRoles.length}/{maxRoles} 角色
            {!validCount && ` (至少选 ${minRoles} 个)`}
          </span>
        </div>
      )}

      {/* 预设角色网格 */}
      {loading ? (
        <div className="text-sm text-gray-500">加载角色中...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {presetRoles.map(preset => {
            const selected = isSelected(preset.id)
            return (
              <button
                key={preset.id}
                onClick={() => toggleRole(preset)}
                disabled={disabled || (!selected && atMax)}
                className={`flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-all text-center
                  ${selected
                    ? 'border-opacity-100 bg-opacity-20'
                    : 'border-gray-600 bg-gray-700/50 hover:border-gray-500'}
                  ${disabled || (!selected && atMax) ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                style={selected ? {
                  borderColor: preset.color,
                  backgroundColor: `${preset.color}15`,
                } : undefined}
                title={preset.description}
              >
                <span className="text-xl">{preset.icon}</span>
                <span className={`text-xs font-medium ${selected ? '' : 'text-gray-300'}`}
                  style={selected ? { color: preset.color } : undefined}>
                  {preset.name}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* 自定义角色 */}
      <div>
        {!showCustomForm ? (
          <button
            onClick={() => setShowCustomForm(true)}
            disabled={disabled || atMax}
            className="text-sm text-blue-400 hover:text-blue-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-colors"
          >
            + 添加自定义角色
          </button>
        ) : (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            className="flex flex-wrap gap-2 items-end"
          >
            <div className="flex-1 min-w-[120px]">
              <label className="text-xs text-gray-400 block mb-1">角色名称</label>
              <input
                value={customName}
                onChange={e => setCustomName(e.target.value)}
                placeholder="如：数据科学家"
                className="w-full px-3 py-1.5 bg-gray-700 border border-gray-600 rounded text-sm focus:outline-none focus:border-blue-500"
                maxLength={20}
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className="text-xs text-gray-400 block mb-1">角色描述（可选）</label>
              <input
                value={customDesc}
                onChange={e => setCustomDesc(e.target.value)}
                placeholder="从数据分析角度..."
                className="w-full px-3 py-1.5 bg-gray-700 border border-gray-600 rounded text-sm focus:outline-none focus:border-blue-500"
                maxLength={100}
              />
            </div>
            <button
              onClick={addCustomRole}
              disabled={!customName.trim()}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded text-sm font-medium transition-colors"
            >
              添加
            </button>
            <button
              onClick={() => { setShowCustomForm(false); setCustomName(''); setCustomDesc('') }}
              className="px-3 py-1.5 text-gray-400 hover:text-white text-sm transition-colors"
            >
              取消
            </button>
          </motion.div>
        )}
      </div>
    </div>
  )
}