/**
 * ExportButton 组件
 * 支持 PDF、Markdown 和剪贴板导出
 */

import React, { useState } from 'react';
import type { ExportButtonProps, ExportStatus } from '../types/analysis';

export const ExportButton: React.FC<ExportButtonProps> = ({
  report,
  format,
  onExportStart,
  onExportComplete,
  onExportError,
  disabled = false,
  className = ''
}) => {
  const [status, setStatus] = useState<ExportStatus>('idle');

  const handleExport = async () => {
    if (disabled || status === 'exporting') return;

    setStatus('exporting');
    onExportStart?.();

    try {
      switch (format) {
        case 'pdf':
          await exportToPDF(report);
          break;
        case 'markdown':
          await exportToMarkdown(report);
          break;
        case 'clipboard':
          await exportToClipboard(report);
          break;
      }

      setStatus('success');
      onExportComplete?.();

      // 重置状态
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      setStatus('error');
      onExportError?.(error as Error);
      setTimeout(() => setStatus('idle'), 3000);
    }
  };

  const getButtonContent = () => {
    switch (status) {
      case 'exporting':
        return (
          <>
            <LoadingSpinner />
            <span>导出中...</span>
          </>
        );
      case 'success':
        return (
          <>
            <CheckIcon />
            <span>导出成功</span>
          </>
        );
      case 'error':
        return (
          <>
            <ErrorIcon />
            <span>导出失败</span>
          </>
        );
      default:
        return (
          <>
            {getFormatIcon()}
            <span>{getFormatLabel()}</span>
          </>
        );
    }
  };

  const getFormatIcon = () => {
    switch (format) {
      case 'pdf':
        return <PDFIcon />;
      case 'markdown':
        return <MarkdownIcon />;
      case 'clipboard':
        return <ClipboardIcon />;
    }
  };

  const getFormatLabel = () => {
    switch (format) {
      case 'pdf':
        return '导出 PDF';
      case 'markdown':
        return '导出 Markdown';
      case 'clipboard':
        return '复制到剪贴板';
    }
  };

  return (
    <button
      onClick={handleExport}
      disabled={disabled || status === 'exporting'}
      className={`
        inline-flex items-center gap-2 px-4 py-2 rounded-lg
        font-medium text-sm transition-all duration-200
        ${status === 'success'
          ? 'bg-green-500 text-white'
          : status === 'error'
          ? 'bg-red-500 text-white'
          : 'bg-blue-500 hover:bg-blue-600 text-white'
        }
        ${disabled || status === 'exporting'
          ? 'opacity-50 cursor-not-allowed'
          : 'hover:shadow-lg active:scale-95'
        }
        ${className}
      `}
    >
      {getButtonContent()}
    </button>
  );
};

/**
 * 导出为 PDF
 * 注意: 需要安装 jspdf 和 html2canvas
 * npm install jspdf html2canvas
 */
const exportToPDF = async (report: any) => {
  // 动态导入以避免打包体积过大
  const { default: jsPDF } = await import('jspdf');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let yPosition = margin;

  // 设置字体（支持中文需要额外配置）
  doc.setFont('helvetica');

  // 标题
  doc.setFontSize(20);
  doc.text('AI 决策分析报告', margin, yPosition);
  yPosition += 10;

  // 元数据
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`生成时间: ${new Date(report.timestamp).toLocaleString('zh-CN')}`, margin, yPosition);
  yPosition += 6;
  doc.text(`会话 ID: ${report.sessionId}`, margin, yPosition);
  yPosition += 6;
  doc.text(`参与模型: ${report.models.join(', ')}`, margin, yPosition);
  yPosition += 12;

  // 问题
  doc.setFontSize(14);
  doc.setTextColor(0);
  doc.text('问题', margin, yPosition);
  yPosition += 8;
  doc.setFontSize(10);
  const questionLines = doc.splitTextToSize(report.question, pageWidth - 2 * margin);
  doc.text(questionLines, margin, yPosition);
  yPosition += questionLines.length * 5 + 10;

  // 共识点
  if (report.consensus && report.consensus.length > 0) {
    doc.setFontSize(14);
    doc.setTextColor(0, 128, 0);
    doc.text('✓ 共识点', margin, yPosition);
    yPosition += 8;

    report.consensus.forEach((item: any, index: number) => {
      if (yPosition > pageHeight - margin) {
        doc.addPage();
        yPosition = margin;
      }

      doc.setFontSize(11);
      doc.setTextColor(0);
      doc.text(`${index + 1}. ${item.title}`, margin + 5, yPosition);
      yPosition += 6;

      doc.setFontSize(9);
      doc.setTextColor(60);
      const descLines = doc.splitTextToSize(item.description, pageWidth - 2 * margin - 10);
      doc.text(descLines, margin + 10, yPosition);
      yPosition += descLines.length * 4 + 6;
    });

    yPosition += 6;
  }

  // 冲突点
  if (report.conflicts && report.conflicts.length > 0) {
    if (yPosition > pageHeight - margin - 30) {
      doc.addPage();
      yPosition = margin;
    }

    doc.setFontSize(14);
    doc.setTextColor(220, 38, 38);
    doc.text('⚠ 冲突点', margin, yPosition);
    yPosition += 8;

    report.conflicts.forEach((item: any, index: number) => {
      if (yPosition > pageHeight - margin - 20) {
        doc.addPage();
        yPosition = margin;
      }

      doc.setFontSize(11);
      doc.setTextColor(0);
      doc.text(`${index + 1}. ${item.title}`, margin + 5, yPosition);
      yPosition += 6;

      doc.setFontSize(9);
      doc.setTextColor(60);
      const descLines = doc.splitTextToSize(item.description, pageWidth - 2 * margin - 10);
      doc.text(descLines, margin + 10, yPosition);
      yPosition += descLines.length * 4 + 6;
    });

    yPosition += 6;
  }

  // 推荐方案
  if (report.recommendations && report.recommendations.length > 0) {
    if (yPosition > pageHeight - margin - 30) {
      doc.addPage();
      yPosition = margin;
    }

    doc.setFontSize(14);
    doc.setTextColor(37, 99, 235);
    doc.text('💡 推荐方案', margin, yPosition);
    yPosition += 8;

    report.recommendations.forEach((item: any, index: number) => {
      if (yPosition > pageHeight - margin - 20) {
        doc.addPage();
        yPosition = margin;
      }

      doc.setFontSize(11);
      doc.setTextColor(0);
      doc.text(`${index + 1}. ${item.title}`, margin + 5, yPosition);
      yPosition += 6;

      doc.setFontSize(9);
      doc.setTextColor(60);
      const descLines = doc.splitTextToSize(item.description, pageWidth - 2 * margin - 10);
      doc.text(descLines, margin + 10, yPosition);
      yPosition += descLines.length * 4 + 6;
    });
  }

  // 保存文件
  const filename = `analysis-report-${report.sessionId.slice(0, 8)}-${Date.now()}.pdf`;
  doc.save(filename);
};

/**
 * 导出为 Markdown
 */
const exportToMarkdown = async (report: any) => {
  let markdown = `# AI 决策分析报告\n\n`;
  markdown += `**生成时间**: ${new Date(report.timestamp).toLocaleString('zh-CN')}\n`;
  markdown += `**会话 ID**: ${report.sessionId}\n`;
  markdown += `**参与模型**: ${report.models.join(', ')}\n\n`;
  markdown += `---\n\n`;
  markdown += `## 问题\n\n${report.question}\n\n`;

  // 共识点
  if (report.consensus && report.consensus.length > 0) {
    markdown += `## ✓ 共识点\n\n`;
    report.consensus.forEach((item: any, index: number) => {
      markdown += `### ${index + 1}. ${item.title}\n\n`;
      markdown += `${item.description}\n\n`;
      markdown += `**支持模型**: ${item.supportingModels.join(', ')}\n`;
      markdown += `**置信度**: ${item.confidence}\n\n`;
    });
  }

  // 冲突点
  if (report.conflicts && report.conflicts.length > 0) {
    markdown += `## ⚠ 冲突点\n\n`;
    report.conflicts.forEach((item: any, index: number) => {
      markdown += `### ${index + 1}. ${item.title}\n\n`;
      markdown += `${item.description}\n\n`;
      markdown += `**严重程度**: ${item.severity}\n\n`;
      if (item.positions && item.positions.length > 0) {
        markdown += `**各方立场**:\n\n`;
        item.positions.forEach((pos: any) => {
          markdown += `- **${pos.modelId}**: ${pos.stance}\n`;
          markdown += `  - 理由: ${pos.reasoning}\n`;
        });
        markdown += `\n`;
      }
    });
  }

  // 风险提示
  if (report.risks && report.risks.length > 0) {
    markdown += `## 🚨 风险提示\n\n`;
    report.risks.forEach((item: any, index: number) => {
      markdown += `### ${index + 1}. ${item.category} (${item.level})\n\n`;
      markdown += `${item.description}\n\n`;
      if (item.mitigation) {
        markdown += `**缓解措施**: ${item.mitigation}\n\n`;
      }
    });
  }

  // 推荐方案
  if (report.recommendations && report.recommendations.length > 0) {
    markdown += `## 💡 推荐方案\n\n`;
    report.recommendations.forEach((item: any, index: number) => {
      markdown += `### ${index + 1}. ${item.title}\n\n`;
      markdown += `${item.description}\n\n`;
      markdown += `**优先级**: ${item.priority}\n`;
      markdown += `**理由**: ${item.rationale}\n`;
      if (item.tradeoffs) {
        markdown += `**权衡**: ${item.tradeoffs}\n`;
      }
      markdown += `\n`;
    });
  }

  markdown += `---\n\n`;
  markdown += `*本报告由 AI 决策与辩论协作系统自动生成*\n`;

  // 创建 Blob 并下载
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `analysis-report-${report.sessionId.slice(0, 8)}-${Date.now()}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * 复制到剪贴板
 */
const exportToClipboard = async (report: any) => {
  // 使用与 Markdown 导出相同的格式
  let markdown = `# AI 决策分析报告\n\n`;
  markdown += `**生成时间**: ${new Date(report.timestamp).toLocaleString('zh-CN')}\n`;
  markdown += `**会话 ID**: ${report.sessionId}\n`;
  markdown += `**参与模型**: ${report.models.join(', ')}\n\n`;
  markdown += `---\n\n`;
  markdown += `## 问题\n\n${report.question}\n\n`;

  if (report.consensus && report.consensus.length > 0) {
    markdown += `## ✓ 共识点\n\n`;
    report.consensus.forEach((item: any, index: number) => {
      markdown += `${index + 1}. **${item.title}**: ${item.description}\n`;
    });
    markdown += `\n`;
  }

  if (report.conflicts && report.conflicts.length > 0) {
    markdown += `## ⚠ 冲突点\n\n`;
    report.conflicts.forEach((item: any, index: number) => {
      markdown += `${index + 1}. **${item.title}**: ${item.description}\n`;
    });
    markdown += `\n`;
  }

  if (report.recommendations && report.recommendations.length > 0) {
    markdown += `## 💡 推荐方案\n\n`;
    report.recommendations.forEach((item: any, index: number) => {
      markdown += `${index + 1}. **${item.title}**: ${item.description}\n`;
    });
  }

  await navigator.clipboard.writeText(markdown);
};

// Icon Components
const LoadingSpinner = () => (
  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
      fill="none"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

const CheckIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
  </svg>
);

const ErrorIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const PDFIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
  </svg>
);

const MarkdownIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

const ClipboardIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
  </svg>
);
