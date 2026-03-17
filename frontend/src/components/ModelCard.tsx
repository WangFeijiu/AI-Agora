/**
 * ModelCard 组件
 * 显示单个模型的输出内容
 *
 * 结构:
 * - Header: 厂商 Logo + 模型名称
 * - Body: 流式文本容器（支持 Markdown 渲染）
 * - Footer: Token 消耗 + 耗时
 */

import React from 'react';
import ReactMarkdown from 'react-markdown';
import { ModelOutput } from '../types';
import { getModelInfo } from '../config/theme';

interface ModelCardProps {
  output: ModelOutput;
  themeMode?: 'light' | 'dark';
  className?: string;
}

export const ModelCard: React.FC<ModelCardProps> = ({
  output,
  themeMode = 'light',
  className = ''
}) => {
  const modelInfo = getModelInfo(output.modelId, themeMode);
  const isDark = themeMode === 'dark';

  return (
    <div
      className={`
        flex flex-col h-full rounded-lg shadow-lg overflow-hidden
        ${isDark ? 'bg-gray-800' : 'bg-white'}
        ${className}
      `}
      style={{
        borderTop: `4px solid ${modelInfo.themeColor}`
      }}
      role="article"
      aria-label={`${modelInfo.name} output`}
    >
      {/* Header */}
      <div
        className={`
          px-4 py-3 border-b
          ${isDark ? 'border-gray-700' : 'border-gray-200'}
        `}
      >
        <div className="flex items-center gap-3">
          {/* Logo Placeholder */}
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm"
            style={{ backgroundColor: modelInfo.themeColor }}
            aria-hidden="true"
          >
            {modelInfo.vendor.charAt(0)}
          </div>

          {/* Model Info */}
          <div className="flex-1 min-w-0">
            <h3
              className={`
                text-sm font-semibold truncate
                ${isDark ? 'text-gray-100' : 'text-gray-900'}
              `}
            >
              {modelInfo.name}
            </h3>
            <p
              className={`
                text-xs truncate
                ${isDark ? 'text-gray-400' : 'text-gray-500'}
              `}
            >
              {modelInfo.vendor}
            </p>
          </div>

          {/* Status Indicator */}
          {!output.isComplete && (
            <div
              className="flex items-center gap-1"
              role="status"
              aria-label="Generating"
            >
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span
                className={`
                  text-xs
                  ${isDark ? 'text-gray-400' : 'text-gray-500'}
                `}
              >
                生成中
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Body - Markdown Content */}
      <div
        className={`
          flex-1 overflow-y-auto px-4 py-4
          ${isDark ? 'text-gray-200' : 'text-gray-800'}
        `}
      >
        <div className="prose prose-sm max-w-none">
          <ReactMarkdown
            components={{
              // 自定义 Markdown 渲染样式
              p: ({ children }) => (
                <p className={`mb-3 leading-relaxed ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>
                  {children}
                </p>
              ),
              h1: ({ children }) => (
                <h1 className={`text-xl font-bold mb-3 ${isDark ? 'text-gray-100' : 'text-gray-900'}`}>
                  {children}
                </h1>
              ),
              h2: ({ children }) => (
                <h2 className={`text-lg font-semibold mb-2 ${isDark ? 'text-gray-100' : 'text-gray-900'}`}>
                  {children}
                </h2>
              ),
              h3: ({ children }) => (
                <h3 className={`text-base font-semibold mb-2 ${isDark ? 'text-gray-100' : 'text-gray-900'}`}>
                  {children}
                </h3>
              ),
              code: ({ inline, children }) =>
                inline ? (
                  <code
                    className={`
                      px-1.5 py-0.5 rounded text-sm font-mono
                      ${isDark ? 'bg-gray-700 text-pink-300' : 'bg-gray-100 text-pink-600'}
                    `}
                  >
                    {children}
                  </code>
                ) : (
                  <code
                    className={`
                      block px-4 py-3 rounded-lg text-sm font-mono overflow-x-auto
                      ${isDark ? 'bg-gray-900 text-gray-200' : 'bg-gray-50 text-gray-800'}
                    `}
                  >
                    {children}
                  </code>
                ),
              ul: ({ children }) => (
                <ul className={`list-disc list-inside mb-3 space-y-1 ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>
                  {children}
                </ul>
              ),
              ol: ({ children }) => (
                <ol className={`list-decimal list-inside mb-3 space-y-1 ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>
                  {children}
                </ol>
              ),
              blockquote: ({ children }) => (
                <blockquote
                  className={`
                    border-l-4 pl-4 py-2 my-3 italic
                    ${isDark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-600'}
                  `}
                >
                  {children}
                </blockquote>
              )
            }}
          >
            {output.content || '等待模型响应...'}
          </ReactMarkdown>
        </div>
      </div>

      {/* Footer - Metrics */}
      <div
        className={`
          px-4 py-3 border-t
          ${isDark ? 'border-gray-700 bg-gray-750' : 'border-gray-200 bg-gray-50'}
        `}
      >
        <div className="flex items-center justify-between text-xs">
          {/* Token Count */}
          <div
            className={`
              flex items-center gap-1
              ${isDark ? 'text-gray-400' : 'text-gray-600'}
            `}
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span>{output.tokenCount.toLocaleString()} tokens</span>
          </div>

          {/* Latency */}
          <div
            className={`
              flex items-center gap-1
              ${isDark ? 'text-gray-400' : 'text-gray-600'}
            `}
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>{(output.latency / 1000).toFixed(2)}s</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModelCard;
