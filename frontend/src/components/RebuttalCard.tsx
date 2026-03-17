/**
 * RebuttalCard 组件 - 引用卡片（反驳挂载）
 *
 * 功能：
 * - 引用原答案片段（高亮显示）
 * - 显示反驳内容
 * - 以「挂载」形式显示在原答案下方
 * - 显示模型信息与时间戳
 *
 * Epic 3.3 - Task 3.3.2
 */

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { getModelInfo } from '../config/theme';
import type { RebuttalData } from './DebateTimeline';

interface RebuttalCardProps {
  rebuttal: RebuttalData;
  themeMode?: 'light' | 'dark';
  className?: string;
}

export const RebuttalCard: React.FC<RebuttalCardProps> = ({
  rebuttal,
  themeMode = 'light',
  className = ''
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const isDark = themeMode === 'dark';

  const sourceModel = getModelInfo(rebuttal.modelId, themeMode);
  const targetModel = getModelInfo(rebuttal.targetModelId, themeMode);

  const toggleExpand = () => setIsExpanded(!isExpanded);

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3 }}
      className={`
        rounded-lg overflow-hidden shadow-md
        ${isDark ? 'bg-gray-800' : 'bg-white'}
        ${className}
      `}
      style={{
        borderLeft: `4px solid ${sourceModel.themeColor}`
      }}
      role="article"
      aria-label={`${sourceModel.name} 对 ${targetModel.name} 的反驳`}
    >
      {/* Header - 反驳者信息 */}
      <div
        className={`
          px-4 py-3 border-b
          ${isDark ? 'border-gray-700' : 'border-gray-200'}
        `}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* 反驳者头像 */}
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs"
              style={{ backgroundColor: sourceModel.themeColor }}
              aria-hidden="true"
            >
              {sourceModel.vendor.charAt(0)}
            </div>

            {/* 反驳关系 */}
            <div className="flex items-center gap-2">
              <span
                className={`
                  text-sm font-semibold
                  ${isDark ? 'text-gray-200' : 'text-gray-800'}
                `}
              >
                {sourceModel.name}
              </span>
              <svg
                className={`w-4 h-4 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 7l5 5m0 0l-5 5m5-5H6"
                />
              </svg>
              <span
                className={`
                  text-sm
                  ${isDark ? 'text-gray-400' : 'text-gray-600'}
                `}
              >
                反驳 {targetModel.name}
              </span>
            </div>
          </div>

          {/* 折叠按钮 */}
          <button
            onClick={toggleExpand}
            className={`
              p-1 rounded transition-colors
              ${isDark
                ? 'hover:bg-gray-700 text-gray-400'
                : 'hover:bg-gray-100 text-gray-600'
              }
            `}
            aria-label={isExpanded ? '折叠' : '展开'}
            aria-expanded={isExpanded}
          >
            <svg
              className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </div>

        {/* 时间戳 */}
        <p
          className={`
            text-xs mt-1 ml-11
            ${isDark ? 'text-gray-500' : 'text-gray-400'}
          `}
        >
          {new Date(rebuttal.timestamp).toLocaleTimeString('zh-CN')}
        </p>
      </div>

      {/* Body - 引用与反驳内容 */}
      {isExpanded && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="px-4 py-3 space-y-3"
        >
          {/* 引用原文 */}
          <div
            className={`
              rounded-lg p-3 border-l-4
              ${isDark
                ? 'bg-gray-900/50 border-gray-600'
                : 'bg-gray-50 border-gray-300'
              }
            `}
            role="blockquote"
          >
            <div className="flex items-start gap-2 mb-2">
              <svg
                className={`w-4 h-4 mt-0.5 flex-shrink-0 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                fill="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
              </svg>
              <div className="flex-1">
                <span
                  className={`
                    text-xs font-medium
                    ${isDark ? 'text-gray-400' : 'text-gray-500'}
                  `}
                >
                  引用自 {targetModel.name}
                </span>
              </div>
            </div>
            <p
              className={`
                text-sm leading-relaxed
                ${isDark ? 'text-gray-300' : 'text-gray-700'}
              `}
            >
              {rebuttal.quotedText}
            </p>
          </div>

          {/* 反驳内容 */}
          <div
            className={`
              prose prose-sm max-w-none
              ${isDark ? 'prose-invert' : ''}
            `}
          >
            <ReactMarkdown
              components={{
                p: ({ children }) => (
                  <p className={`mb-2 leading-relaxed ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>
                    {children}
                  </p>
                ),
                strong: ({ children }) => (
                  <strong className={`font-semibold ${isDark ? 'text-gray-100' : 'text-gray-900'}`}>
                    {children}
                  </strong>
                ),
                em: ({ children }) => (
                  <em className={`italic ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    {children}
                  </em>
                ),
                code: ({ inline, children }) =>
                  inline ? (
                    <code
                      className={`
                        px-1.5 py-0.5 rounded text-xs font-mono
                        ${isDark ? 'bg-gray-700 text-pink-300' : 'bg-gray-200 text-pink-600'}
                      `}
                    >
                      {children}
                    </code>
                  ) : (
                    <code
                      className={`
                        block px-3 py-2 rounded text-xs font-mono overflow-x-auto
                        ${isDark ? 'bg-gray-900 text-gray-200' : 'bg-gray-100 text-gray-800'}
                      `}
                    >
                      {children}
                    </code>
                  ),
                ul: ({ children }) => (
                  <ul className={`list-disc list-inside space-y-1 ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>
                    {children}
                  </ul>
                ),
                ol: ({ children }) => (
                  <ol className={`list-decimal list-inside space-y-1 ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>
                    {children}
                  </ol>
                )
              }}
            >
              {rebuttal.rebuttalContent}
            </ReactMarkdown>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default RebuttalCard;
