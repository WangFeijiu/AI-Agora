import React, { useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface Props {
  show: boolean
  loading: boolean
  data: { rawMarkdown: string } | null
  onClose: () => void
  onCopy: () => void
}

const summaryComponents = {
  h1: ({ children, ...props }: any) => <h2 className="text-xl font-bold mt-6 mb-3 flex items-center gap-2" {...props}><span className="w-2 h-2 bg-blue-500 rounded-full" />{children}</h2>,
  h2: ({ children, ...props }: any) => <h3 className="text-lg font-semibold mt-4 mb-2" {...props}>{children}</h3>,
  ul: ({ children, ...props }: any) => <ul className="space-y-1 list-disc list-inside text-gray-300" {...props}>{children}</ul>,
  ol: ({ children, ...props }: any) => <ol className="space-y-1 list-decimal list-inside text-gray-300" {...props}>{children}</ol>,
  blockquote: ({ children, ...props }: any) => <blockquote className="border-l-4 border-gray-500 pl-4 italic text-gray-400" {...props}>{children}</blockquote>,
  strong: ({ children, ...props }: any) => <strong className="text-white font-semibold" {...props}>{children}</strong>,
  hr: () => <hr className="border-gray-700 my-4" />,
}

export const SummaryDrawer: React.FC<Props> = ({ show, loading, data, onClose, onCopy }) => {
  const contentRef = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)

  const exportPDF = async () => {
    if (!contentRef.current || exporting) return
    setExporting(true)
    try {
      const { default: jsPDF } = await import('jspdf')
      const { default: html2canvas } = await import('html2canvas-pro')
      const canvas = await html2canvas(contentRef.current, { scale: 2, useCORS: true, logging: false, backgroundColor: '#111827' })
      const imgData = canvas.toDataURL('image/jpeg', 0.92)
      const imgWidth = 210
      const pageHeight = 297
      const imgHeight = (canvas.height * imgWidth) / canvas.width
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      let heightLeft = imgHeight
      let position = 0
      doc.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight)
      heightLeft -= pageHeight
      while (heightLeft > 0) {
        position -= pageHeight
        doc.addPage()
        doc.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight)
        heightLeft -= pageHeight
      }
      doc.save(`analysis-report-${Date.now()}.pdf`)
    } catch (e) {
      console.error('PDF export failed:', e)
    } finally {
      setExporting(false)
    }
  }

  if (!show) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-2xl h-[80vh] bg-gray-900 rounded-t-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <div><h2 className="text-xl font-bold">Meta-Model 决策分析</h2><p className="text-sm text-gray-400">综合多个 AI 模型的输出</p></div>
          <button onClick={onClose} className="p-2 hover:bg-gray-800 rounded-lg transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6" ref={contentRef}>
          {loading ? (
            <div className="flex items-center justify-center h-full"><div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4" />
              <p className="text-gray-400">AI 正在分析中...</p>
            </div></div>
          ) : data ? (
            <div className="prose prose-sm md:prose-base prose-invert max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={summaryComponents}>{data.rawMarkdown}</ReactMarkdown>
            </div>
          ) : null}
        </div>
        <div className="px-6 py-4 border-t border-gray-700 flex gap-3">
          <button onClick={onCopy} className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors">复制报告</button>
          <button onClick={exportPDF} disabled={exporting || !data} className="flex-1 px-4 py-2 bg-green-700 hover:bg-green-600 disabled:opacity-50 rounded-lg transition-colors">{exporting ? '生成中...' : '导出 PDF'}</button>
          <button onClick={onClose} className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors">关闭</button>
        </div>
      </div>
    </div>
  )
}
