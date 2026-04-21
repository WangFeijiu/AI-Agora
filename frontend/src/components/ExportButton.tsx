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
 * 导出为 PDF（html2canvas 截图方式，完整支持中文）
 */
const exportToPDF = async (report: any) => {
  const { default: jsPDF } = await import('jspdf');
  const { default: html2canvas } = await import('html2canvas-pro');

  // Build a hidden DOM element with the report content
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-9999px;top:0;width:794px;padding:40px;background:#fff;color:#000;font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;font-size:14px;line-height:1.8;';
  container.innerHTML = buildReportHTML(report);
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, { scale: 2, useCORS: true, logging: false });
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    const imgWidth = 210; // A4 mm
    const pageHeight = 297;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    let heightLeft = imgHeight;
    let position = 0;
    doc.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 0) {
      position -= pageHeight;
      doc.addPage();
      doc.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }

    doc.save(`analysis-report-${report.sessionId?.slice(0, 8) || 'export'}-${Date.now()}.pdf`);
  } finally {
    document.body.removeChild(container);
  }
};

function buildReportHTML(report: any): string {
  const ts = report.timestamp ? new Date(report.timestamp).toLocaleString('zh-CN') : new Date().toLocaleString('zh-CN');
  let html = `<div style="border-bottom:2px solid #2563eb;padding-bottom:12px;margin-bottom:20px;">`;
  html += `<h1 style="font-size:22px;margin:0 0 8px 0;color:#1e293b;">AI 决策分析报告</h1>`;
  html += `<p style="margin:0;color:#64748b;font-size:12px;">生成时间: ${ts} &nbsp;|&nbsp; 会话 ID: ${report.sessionId || '-'} &nbsp;|&nbsp; 参与模型: ${(report.models || []).join(', ')}</p>`;
  html += `</div>`;
  html += `<h2 style="font-size:16px;color:#1e293b;border-left:4px solid #2563eb;padding-left:8px;">问题</h2>`;
  html += `<p style="background:#f8fafc;padding:12px;border-radius:6px;">${report.question || ''}</p>`;

  if (report.consensus?.length) {
    html += `<h2 style="font-size:16px;color:#16a34a;border-left:4px solid #16a34a;padding-left:8px;margin-top:20px;">共识点</h2>`;
    report.consensus.forEach((item: any, i: number) => {
      html += `<p style="margin:4px 0;"><strong>${i + 1}. ${item.title}</strong> — ${item.description}</p>`;
    });
  }
  if (report.conflicts?.length) {
    html += `<h2 style="font-size:16px;color:#dc2626;border-left:4px solid #dc2626;padding-left:8px;margin-top:20px;">冲突点</h2>`;
    report.conflicts.forEach((item: any, i: number) => {
      html += `<p style="margin:4px 0;"><strong>${i + 1}. ${item.title}</strong> — ${item.description}</p>`;
    });
  }
  if (report.recommendations?.length) {
    html += `<h2 style="font-size:16px;color:#2563eb;border-left:4px solid #2563eb;padding-left:8px;margin-top:20px;">推荐方案</h2>`;
    report.recommendations.forEach((item: any, i: number) => {
      html += `<p style="margin:4px 0;"><strong>${i + 1}. ${item.title}</strong> — ${item.description}</p>`;
    });
  }
  return html;
}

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
