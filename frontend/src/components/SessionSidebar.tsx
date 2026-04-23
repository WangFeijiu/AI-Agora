/**
 * SessionSidebar — left collapsible sidebar for session history
 * Uses Repository-backed /api/sessions endpoints
 */
import React, { useState, useEffect, useCallback } from 'react'

interface SessionSummary {
  id: string
  question: string
  mode: string | null
  model_count: number
  has_debate: boolean
  has_summary: boolean
  created_at: string | number | null
}

interface SessionDetail {
  id: string
  question: string
  mode: string
  state: string | null
  summary: string | null
  model_outputs: Record<string, string>
  debate_rounds: Array<{ roundNumber: number; rebuttals: any[] }>
  metadata: Record<string, any>
  created_at: string | null
}

interface SessionSidebarProps {
  isOpen: boolean
  onClose: () => void
  onRestoreSession: (session: SessionDetail) => void
}

export const SessionSidebar: React.FC<SessionSidebarProps> = ({
  isOpen, onClose, onRestoreSession
}) => {
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const loadSessions = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), per_page: '20' })
      if (search) params.set('search', search)
      const res = await fetch(`/api/sessions?${params}`)
      const data = await res.json()
      setSessions(data.sessions || [])
    } catch (err) {
      console.error('Failed to load sessions:', err)
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => {
    if (isOpen) loadSessions()
  }, [isOpen, loadSessions])

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('确定删除此会话？')) return
    try {
      await fetch(`/api/sessions/${id}`, { method: 'DELETE' })
      setSessions(prev => prev.filter(s => s.id !== id))
    } catch { /* ignore */ }
  }

  const handleRestore = async (id: string) => {
    try {
      const res = await fetch(`/api/sessions/${id}`)
      const session: SessionDetail = await res.json()
      onRestoreSession(session)
      onClose()
    } catch (err) {
      console.error('Failed to restore session:', err)
    }
  }

  const formatDate = (dt: string | number | null) => {
    if (!dt) return ''
    const d = typeof dt === 'number' ? new Date(dt * 1000) : new Date(dt)
    return d.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  const modeLabel = (mode: string | null) => {
    if (mode === 'round_table') return '圆桌'
    if (mode === 'single') return '单模型'
    return '多模型'
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Overlay */}
      <div className="flex-1 bg-black/40" onClick={onClose} />

      {/* Sidebar panel */}
      <div className="w-80 bg-gray-800 border-l border-gray-700 flex flex-col h-full shadow-2xl animate-slide-in-right">
        {/* Header */}
        <div className="p-4 border-b border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">会话历史</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded transition-colors">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <input
            type="text"
            placeholder="搜索问题..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="w-full px-3 py-2 text-sm bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Session list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="text-center py-12 text-gray-500 text-sm">
              {search ? '没有匹配的会话' : '暂无历史会话'}
            </div>
          ) : (
            <div className="divide-y divide-gray-700/50">
              {sessions.map(session => (
                <div
                  key={session.id}
                  onClick={() => handleRestore(session.id)}
                  className="px-4 py-3 hover:bg-gray-700/50 cursor-pointer transition-colors group relative"
                >
                  <p className="text-sm text-white truncate font-medium">
                    {session.question || '(无问题)'}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-400">
                    <span>{formatDate(session.created_at)}</span>
                    {session.mode && (
                      <span className="px-1.5 py-0.5 bg-gray-700 rounded text-gray-300">
                        {modeLabel(session.mode)}
                      </span>
                    )}
                    {session.model_count > 0 && (
                      <span>{session.model_count} 模型</span>
                    )}
                    {session.has_debate && (
                      <span className="text-blue-400">辩论</span>
                    )}
                    {session.has_summary && (
                      <span className="text-green-400">汇总</span>
                    )}
                  </div>
                  {/* Delete button on hover */}
                  <button
                    onClick={e => handleDelete(session.id, e)}
                    className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-1 text-gray-500 hover:text-red-400 transition-all"
                    title="删除"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
