/**
 * CostDashboard — shows cost summary by period and per-session breakdown
 */
import React, { useState, useEffect } from 'react'

interface CostItem {
  model_id: string
  prompt_tokens: number
  completion_tokens: number
  cost_usd: number
}

interface CostSummary {
  period: string
  items: CostItem[]
  total: number
}

const MODEL_NAMES: Record<string, string> = {
  'gpt-4': 'GPT-4',
  'claude-3-opus': 'Claude 3 Opus',
  'gemini-3-flash-preview': 'Gemini 3 Flash',
  'glm-4-flash': 'GLM-4-Flash',
  'MiniMax-M2.5-highspeed': 'MiniMax M2.5',
  'kimi-k2-thinking': 'Kimi K2',
  'claude-opus-4-6': 'Claude Opus 4.6',
  'claude-opus-4-6-thinking': 'Claude Opus 4.6 Thinking',
  'claude-sonnet-4-6': 'Claude Sonnet 4.6',
  'gpt-5.4': 'GPT-5.4',
}

const BAR_COLORS = [
  'bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500',
  'bg-pink-500', 'bg-cyan-500', 'bg-yellow-500', 'bg-red-500',
]

export const CostDashboard: React.FC = () => {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day')
  const [summary, setSummary] = useState<CostSummary | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/costs/summary?period=${period}`)
      .then(r => r.json())
      .then(data => setSummary(data))
      .catch(() => setSummary(null))
      .finally(() => setLoading(false))
  }, [period])

  const maxCost = Math.max(...(summary?.items.map(i => i.cost_usd) || [0]), 0.001)

  return (
    <div className="space-y-6">
      {/* Period selector */}
      <div className="flex gap-2">
        {(['day', 'week', 'month'] as const).map(p => (
          <button key={p} onClick={() => setPeriod(p)}
            className={`px-4 py-1.5 rounded-lg text-sm transition-colors ${
              period === p ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}>
            {p === 'day' ? '今日' : p === 'week' ? '本周' : '本月'}
          </button>
        ))}
      </div>

      {/* Total */}
      <div className="bg-gray-700/50 rounded-lg p-4">
        <div className="text-sm text-gray-400">总花费</div>
        <div className="text-2xl font-bold text-white">
          ${summary?.total?.toFixed(4) || '0.0000'}
        </div>
      </div>

      {/* Per-model breakdown */}
      {loading ? (
        <div className="flex justify-center py-6">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500" />
        </div>
      ) : summary?.items?.length ? (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-gray-400">模型明细</h3>
          {summary.items.map((item, idx) => (
            <div key={item.model_id} className="bg-gray-700/30 rounded-lg p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium">
                  {MODEL_NAMES[item.model_id] || item.model_id}
                </span>
                <span className="text-sm font-mono text-blue-400">${item.cost_usd.toFixed(4)}</span>
              </div>
              {/* Bar */}
              <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full ${BAR_COLORS[idx % BAR_COLORS.length]} rounded-full transition-all`}
                  style={{ width: `${(item.cost_usd / maxCost) * 100}%` }}
                />
              </div>
              <div className="flex justify-between mt-1 text-xs text-gray-500">
                <span>Prompt: {item.prompt_tokens.toLocaleString()} tokens</span>
                <span>Completion: {item.completion_tokens.toLocaleString()} tokens</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8 text-gray-500 text-sm">
          暂无{period === 'day' ? '今日' : period === 'week' ? '本周' : '本月'}消耗数据
        </div>
      )}
    </div>
  )
}
