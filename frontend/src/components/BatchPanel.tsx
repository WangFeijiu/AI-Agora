/**
 * BatchPanel — CSV upload, progress tracking, results table with export
 */
import React, { useState, useRef, useCallback } from 'react'

interface BatchResult {
  question: string
  model_id: string
  answer: string
  tokens: number
}

interface BatchStatus {
  batch_id: string
  total: number
  completed: number
  status: 'pending' | 'running' | 'completed' | 'failed'
  results: BatchResult[]
}

interface Props {
  availableModels: { id: string; name: string }[]
  onClose: () => void
}

export const BatchPanel: React.FC<Props> = ({ availableModels, onClose }) => {
  const [file, setFile] = useState<File | null>(null)
  const [selectedModels, setSelectedModels] = useState<string[]>([])
  const [batch, setBatch] = useState<BatchStatus | null>(null)
  const [error, setError] = useState('')
  const [expandedRow, setExpandedRow] = useState<number | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval>>()

  const toggleModel = (id: string) => {
    setSelectedModels(prev =>
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    )
  }

  const handleUpload = useCallback(async () => {
    if (!file || selectedModels.length === 0) return
    setError('')
    setBatch(null)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('model_ids', selectedModels.join(','))

    try {
      const res = await fetch('/api/batch/upload', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) {
        setError(data.detail || 'Upload failed')
        return
      }

      const initial: BatchStatus = {
        batch_id: data.batchId,
        total: data.total,
        completed: 0,
        status: 'running',
        results: [],
      }
      setBatch(initial)

      // Poll for status
      pollRef.current = setInterval(async () => {
        try {
          const sr = await fetch(`/api/batch/${data.batchId}/status`)
          const sd = await sr.json()
          setBatch(sd)
          if (sd.status === 'completed' || sd.status === 'failed') {
            if (pollRef.current) clearInterval(pollRef.current)
          }
        } catch { /* ignore poll errors */ }
      }, 2000)
    } catch (e: any) {
      setError(e.message || 'Upload failed')
    }
  }, [file, selectedModels])

  const handleExport = async (format: string) => {
    if (!batch) return
    const url = `/api/batch/${batch.batch_id}/export?format=${format}`
    if (format === 'json') {
      const res = await fetch(url)
      const data = await res.json()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `batch-${batch.batch_id}.json`
      a.click()
    } else {
      window.open(url, '_blank')
    }
  }

  const progress = batch ? Math.round((batch.completed / batch.total) * 100) : 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">批量问答</h3>
        <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Model selection */}
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">选择模型</label>
        <div className="flex flex-wrap gap-2">
          {availableModels.map(m => (
            <button key={m.id} onClick={() => toggleModel(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                selectedModels.includes(m.id)
                  ? 'border-blue-500 bg-blue-900/30 text-blue-300'
                  : 'border-gray-600 bg-gray-700 text-gray-400 hover:border-gray-500'
              }`}>
              {m.name}
            </button>
          ))}
        </div>
        {selectedModels.length === 0 && (
          <p className="text-xs text-yellow-500 mt-1">请至少选择 1 个模型</p>
        )}
      </div>

      {/* File upload */}
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">上传 CSV 文件</label>
        <div className="flex items-center gap-3">
          <label className={`flex-1 px-4 py-3 border-2 border-dashed rounded-lg text-center cursor-pointer transition-colors ${
            file ? 'border-green-500 bg-green-900/10' : 'border-gray-600 hover:border-gray-500'
          }`}>
            <input type="file" accept=".csv" className="hidden" onChange={e => setFile(e.target.files?.[0] || null)} />
            <span className="text-sm">{file ? file.name : '点击选择 CSV 文件'}</span>
          </label>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          CSV 格式：首行为表头（question 或 问题），每行一个问题
        </p>
      </div>

      {/* Upload button */}
      <button onClick={handleUpload}
        disabled={!file || selectedModels.length === 0 || batch?.status === 'running'}
        className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors">
        开始批量问答
      </button>

      {error && <div className="p-3 bg-red-900/30 border border-red-700 rounded-lg text-sm text-red-300">{error}</div>}

      {/* Progress */}
      {batch && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">
              {batch.status === 'running' ? '处理中...' : batch.status === 'completed' ? '已完成' : batch.status}
            </span>
            <span className="font-mono">{batch.completed}/{batch.total}</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-3">
            <div className="bg-blue-500 h-3 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }} />
          </div>
          <div className="text-xs text-gray-500">
            {batch.total} 个问题 x {selectedModels.length} 个模型 = {batch.total * selectedModels.length} 个回答
          </div>
        </div>
      )}

      {/* Results table */}
      {batch?.results && batch.results.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-gray-300">结果预览 ({batch.results.length} 条)</h4>
            <div className="flex gap-2">
              <button onClick={() => handleExport('csv')}
                className="px-3 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors">
                导出 CSV
              </button>
              <button onClick={() => handleExport('json')}
                className="px-3 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors">
                导出 JSON
              </button>
            </div>
          </div>

          <div className="max-h-[400px] overflow-y-auto space-y-2">
            {batch.results.map((r, i) => (
              <div key={i} className="bg-gray-700/50 rounded-lg p-3">
                <div className="flex items-start justify-between gap-2 cursor-pointer"
                  onClick={() => setExpandedRow(expandedRow === i ? null : i)}>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-gray-400 truncate">Q: {r.question}</div>
                    <div className="text-xs text-blue-400 mt-0.5">{r.model_id} · {r.tokens} tokens</div>
                  </div>
                  <svg className={`w-4 h-4 text-gray-500 transition-transform flex-shrink-0 ${expandedRow === i ? 'rotate-180' : ''}`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
                {expandedRow === i && (
                  <div className="mt-2 pt-2 border-t border-gray-600 text-sm text-gray-300 whitespace-pre-wrap max-h-[200px] overflow-y-auto">
                    {r.answer}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
