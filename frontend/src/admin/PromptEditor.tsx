import React, { useState, useEffect } from 'react'

interface Template {
  template_id: string
  name: string
  content: string
  category: string
  description: string
}

export const PromptEditor: React.FC = () => {
  const [templates, setTemplates] = useState<Template[]>([])
  const [selected, setSelected] = useState<Template | null>(null)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { loadTemplates() }, [])

  const loadTemplates = async () => {
    try {
      const res = await fetch('/api/admin/templates')
      const data = await res.json()
      setTemplates(data.templates || [])
    } catch { /* ignore */ }
  }

  const handleSelect = (t: Template) => {
    setSelected(t)
    setEditContent(t.content)
  }

  const handleSave = async () => {
    if (!selected) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/templates/${selected.template_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent }),
      })
      if (res.ok) {
        loadTemplates()
        alert('模板已更新')
      } else {
        const err = await res.json()
        alert(err.detail || '保存失败')
      }
    } catch { alert('网络错误') }
    setSaving(false)
  }

  const catColor = (c: string) => {
    switch (c) {
      case 'debate': return 'bg-purple-900/50 text-purple-300'
      case 'summary': return 'bg-blue-900/50 text-blue-300'
      default: return 'bg-gray-700 text-gray-300'
    }
  }

  return (
    <div className="flex gap-4 h-[400px]">
      {/* Template list */}
      <div className="w-52 flex-shrink-0 overflow-y-auto space-y-2">
        {templates.map(t => (
          <button key={t.template_id} onClick={() => handleSelect(t)}
            className={`w-full text-left p-2 rounded-lg transition-colors text-sm ${
              selected?.template_id === t.template_id ? 'bg-blue-900/40 border border-blue-500' : 'bg-gray-900/50 hover:bg-gray-800'}`}>
            <div className="font-medium truncate">{t.name}</div>
            <div className="flex items-center gap-1 mt-1">
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${catColor(t.category)}`}>{t.category}</span>
            </div>
          </button>
        ))}
        {templates.length === 0 && <p className="text-xs text-gray-500 text-center py-4">暂无模板</p>}
      </div>

      {/* Editor */}
      <div className="flex-1 flex flex-col">
        {selected ? (
          <>
            <div className="flex items-center justify-between mb-2">
              <div>
                <span className="font-medium text-sm">{selected.name}</span>
                <span className="text-xs text-gray-500 ml-2">{selected.description}</span>
              </div>
              <button onClick={handleSave} disabled={saving}
                className="px-3 py-1 text-xs bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded transition-colors">
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
            <textarea value={editContent} onChange={e => setEditContent(e.target.value)}
              className="flex-1 w-full p-3 bg-gray-900 border border-gray-700 rounded-lg text-sm font-mono resize-none focus:outline-none focus:border-blue-500"
              placeholder="模板内容..." />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
            选择左侧模板进行编辑
          </div>
        )}
      </div>
    </div>
  )
}
