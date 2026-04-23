/**
 * PromptTemplateBar — preset and custom quick-fill templates
 */
import React, { useState, useEffect } from 'react'

interface Template {
  id: string
  name: string
  content: string
  category?: string
}

const DEFAULT_TEMPLATES: Template[] = [
  { id: 'swot', name: 'SWOT 分析', content: '请对 {topic} 进行 SWOT 分析，包括优势(Strengths)、劣势(Weaknesses)、机会(Opportunities)和威胁(Threats)', category: 'quick' },
  { id: 'pros_cons', name: '利弊对比', content: '请分析 {topic} 的利与弊，给出平衡的观点', category: 'quick' },
  { id: 'evaluation', name: '方案评估', content: '请评估以下方案的可行性和优劣：{topic}', category: 'quick' },
  { id: 'trend', name: '趋势预测', content: '请分析 {topic} 的发展趋势和未来展望', category: 'quick' },
  { id: 'risk', name: '风险评估', content: '请对 {topic} 进行全面的风险评估，包括潜在风险和应对策略', category: 'quick' },
  { id: 'compare', name: '对比分析', content: '请对比分析 {A} 和 {B} 的异同，给出推荐选择', category: 'quick' },
]

interface Props {
  onApply: (text: string) => void
}

export const PromptTemplateBar: React.FC<Props> = ({ onApply }) => {
  const [templates, setTemplates] = useState<Template[]>(DEFAULT_TEMPLATES)
  const [varValues, setVarValues] = useState<Record<string, string>>({})
  const [activeTemplate, setActiveTemplate] = useState<Template | null>(null)

  useEffect(() => {
    fetch('/api/admin/templates?category=quick')
      .then(r => r.json())
      .then(data => {
        const custom = (data.templates || []).map((t: any) => ({
          id: t.id || t.name, name: t.name, content: t.content, category: t.category
        }))
        if (custom.length > 0) setTemplates(prev => [...prev, ...custom])
      })
      .catch(() => {})
  }, [])

  const extractVars = (text: string): string[] => {
    const matches = text.match(/\{(\w+)\}/g)
    if (!matches) return []
    return [...new Set(matches.map(m => m.slice(1, -1)))]
  }

  const handleApply = (tpl: Template) => {
    const vars = extractVars(tpl.content)
    if (vars.length === 0) {
      onApply(tpl.content)
      return
    }
    setActiveTemplate(tpl)
    setVarValues(Object.fromEntries(vars.map(v => [v, ''])))
  }

  const confirmApply = () => {
    if (!activeTemplate) return
    let text = activeTemplate.content
    for (const [k, v] of Object.entries(varValues)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), v || k)
    }
    onApply(text)
    setActiveTemplate(null)
    setVarValues({})
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-gray-500">快捷模板:</span>
        {templates.map(tpl => (
          <button key={tpl.id} onClick={() => handleApply(tpl)}
            className="px-2.5 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded-full transition-colors text-gray-300">
            {tpl.name}
          </button>
        ))}
      </div>

      {/* Variable fill dialog */}
      {activeTemplate && (
        <div className="bg-gray-700/50 rounded-lg p-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400">填写变量:</span>
          {Object.keys(varValues).map(v => (
            <input key={v} type="text" placeholder={v}
              value={varValues[v]} onChange={e => setVarValues(prev => ({ ...prev, [v]: e.target.value }))}
              className="px-2 py-1 text-xs bg-gray-600 border border-gray-500 rounded w-28 focus:outline-none focus:border-blue-500"
            />
          ))}
          <button onClick={confirmApply}
            className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 rounded transition-colors">
            应用
          </button>
          <button onClick={() => { setActiveTemplate(null); setVarValues({}) }}
            className="px-3 py-1 text-xs bg-gray-600 hover:bg-gray-500 rounded transition-colors">
            取消
          </button>
        </div>
      )}
    </div>
  )
}
