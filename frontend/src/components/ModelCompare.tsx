/**
 * ModelCompare — side-by-side comparison of two model outputs
 * Simple line-level diff highlighting
 */
import React, { useState, useMemo } from 'react'

interface Props {
  modelIds: string[]
  modelNames: Record<string, string>
  responses: Record<string, { content: string; completed: boolean }>
}

function diffLines(a: string, b: string): { left: string[], right: string[] } {
  const linesA = a.split('\n')
  const linesB = b.split('\n')
  const left: string[] = []
  const right: string[] = []

  const setA = new Set(linesA.map(l => l.trim()).filter(Boolean))
  const setB = new Set(linesB.map(l => l.trim()).filter(Boolean))

  for (const line of linesA) {
    const trimmed = line.trim()
    if (trimmed && !setB.has(trimmed)) {
      left.push(`[-] ${line}`)
    } else {
      left.push(line)
    }
  }
  for (const line of linesB) {
    const trimmed = line.trim()
    if (trimmed && !setA.has(trimmed)) {
      right.push(`[+] ${line}`)
    } else {
      right.push(line)
    }
  }
  return { left, right }
}

export const ModelCompare: React.FC<Props> = ({ modelIds, modelNames, responses }) => {
  const [leftModel, setLeftModel] = useState(modelIds[0] || '')
  const [rightModel, setRightModel] = useState(modelIds[1] || '')

  const completedIds = modelIds.filter(id => responses[id]?.content)

  const leftContent = responses[leftModel]?.content || ''
  const rightContent = responses[rightModel]?.content || ''

  const { left, right } = useMemo(() => diffLines(leftContent, rightContent), [leftContent, rightContent])

  if (completedIds.length < 2) {
    return <div className="text-center text-gray-500 py-8">至少需要 2 个模型有输出才能对比</div>
  }

  return (
    <div className="space-y-4">
      {/* Model selectors */}
      <div className="flex gap-4">
        <select value={leftModel} onChange={e => setLeftModel(e.target.value)}
          className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-blue-500">
          {completedIds.map(id => <option key={id} value={id}>{modelNames[id] || id}</option>)}
        </select>
        <span className="text-gray-500 self-center">vs</span>
        <select value={rightModel} onChange={e => setRightModel(e.target.value)}
          className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-blue-500">
          {completedIds.map(id => <option key={id} value={id}>{modelNames[id] || id}</option>)}
        </select>
      </div>

      {/* Side-by-side panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
          <div className="px-4 py-2 bg-gray-750 border-b border-gray-700 text-sm font-medium">
            {modelNames[leftModel] || leftModel}
          </div>
          <div className="p-4 max-h-[400px] overflow-y-auto text-sm">
            {left.map((line, i) => (
              line.startsWith('[-]') ? (
                <div key={i} className="bg-red-900/20 text-red-300 px-1 rounded">{line.slice(4)}</div>
              ) : (
                <div key={i}>{line}</div>
              )
            ))}
          </div>
        </div>
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
          <div className="px-4 py-2 bg-gray-750 border-b border-gray-700 text-sm font-medium">
            {modelNames[rightModel] || rightModel}
          </div>
          <div className="p-4 max-h-[400px] overflow-y-auto text-sm">
            {right.map((line, i) => (
              line.startsWith('[+]') ? (
                <div key={i} className="bg-green-900/20 text-green-300 px-1 rounded">{line.slice(4)}</div>
              ) : (
                <div key={i}>{line}</div>
              )
            ))}
          </div>
        </div>
      </div>

      <div className="flex gap-4 text-xs text-gray-500">
        <span><span className="inline-block w-3 h-3 bg-red-900/30 rounded mr-1" /> 左侧独有</span>
        <span><span className="inline-block w-3 h-3 bg-green-900/30 rounded mr-1" /> 右侧独有</span>
      </div>
    </div>
  )
}
