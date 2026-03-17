/**
 * AnalysisReport 组件
 * 渲染结构化的 Meta-Model 汇总报告
 * 支持冲突点高亮、共识点标记、风险提示图标
 */

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { AnalysisReportProps, ConsensusPoint, ConflictPoint, RiskWarning, Recommendation } from '../types/analysis';

export const AnalysisReport: React.FC<AnalysisReportProps> = ({
  report,
  themeMode = 'light'
}) => {
  const isDark = themeMode === 'dark';

  return (
    <div className={`
      analysis-report space-y-8 p-6
      ${isDark ? 'bg-gray-900 text-gray-100' : 'bg-white text-gray-900'}
    `}>
      {/* 报告头部 */}
      <ReportHeader report={report} isDark={isDark} />

      {/* 问题 */}
      <QuestionSection question={report.question} isDark={isDark} />

      {/* 共识点 */}
      {report.consensus && report.consensus.length > 0 && (
        <ConsensusSection items={report.consensus} isDark={isDark} />
      )}

      {/* 冲突点 */}
      {report.conflicts && report.conflicts.length > 0 && (
        <ConflictsSection items={report.conflicts} isDark={isDark} />
      )}

      {/* 风险提示 */}
      {report.risks && report.risks.length > 0 && (
        <RisksSection items={report.risks} isDark={isDark} />
      )}

      {/* 推荐方案 */}
      {report.recommendations && report.recommendations.length > 0 && (
        <RecommendationsSection items={report.recommendations} isDark={isDark} />
      )}

      {/* 原始 Markdown（可选） */}
      {report.rawMarkdown && (
        <RawMarkdownSection content={report.rawMarkdown} isDark={isDark} />
      )}
    </div>
  );
};

/**
 * 报告头部
 */
const ReportHeader: React.FC<{ report: any; isDark: boolean }> = ({ report, isDark }) => (
  <div className={`
    border-b pb-6
    ${isDark ? 'border-gray-700' : 'border-gray-200'}
  `}>
    <h1 className="text-3xl font-bold mb-4">AI 决策分析报告</h1>
    <div className={`
      grid grid-cols-1 md:grid-cols-3 gap-4 text-sm
      ${isDark ? 'text-gray-400' : 'text-gray-600'}
    `}>
      <div>
        <span className="font-medium">生成时间:</span>{' '}
        {new Date(report.timestamp).toLocaleString('zh-CN')}
      </div>
      <div>
        <span className="font-medium">会话 ID:</span>{' '}
        <code className={`
          px-2 py-1 rounded text-xs
          ${isDark ? 'bg-gray-800' : 'bg-gray-100'}
        `}>
          {report.sessionId.slice(0, 8)}...
        </code>
      </div>
      <div>
        <span className="font-medium">参与模型:</span>{' '}
        {report.models.join(', ')}
      </div>
    </div>
  </div>
);

/**
 * 问题部分
 */
const QuestionSection: React.FC<{ question: string; isDark: boolean }> = ({ question, isDark }) => (
  <section>
    <h2 className="text-xl font-semibold mb-3 flex items-center gap-2">
      <QuestionIcon />
      问题
    </h2>
    <div className={`
      p-4 rounded-lg border-l-4
      ${isDark
        ? 'bg-gray-800 border-blue-500'
        : 'bg-blue-50 border-blue-500'
      }
    `}>
      <p className="text-base leading-relaxed">{question}</p>
    </div>
  </section>
);

/**
 * 共识点部分
 */
const ConsensusSection: React.FC<{ items: ConsensusPoint[]; isDark: boolean }> = ({ items, isDark }) => (
  <section>
    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-green-600 dark:text-green-400">
      <CheckCircleIcon />
      共识点
    </h2>
    <div className="space-y-4">
      {items.map((item) => (
        <ConsensusCard key={item.id} item={item} isDark={isDark} />
      ))}
    </div>
  </section>
);

/**
 * 共识点卡片
 */
const ConsensusCard: React.FC<{ item: ConsensusPoint; isDark: boolean }> = ({ item, isDark }) => (
  <div className={`
    p-5 rounded-lg border-l-4 border-green-500
    ${isDark ? 'bg-gray-800' : 'bg-green-50'}
    transition-all hover:shadow-md
  `}>
    <div className="flex items-start justify-between mb-2">
      <h3 className="text-lg font-medium">{item.title}</h3>
      <ConfidenceBadge level={item.confidence} isDark={isDark} />
    </div>
    <p className={`
      mb-3 leading-relaxed
      ${isDark ? 'text-gray-300' : 'text-gray-700'}
    `}>
      {item.description}
    </p>
    <div className="flex flex-wrap gap-2">
      {item.supportingModels.map((model) => (
        <span
          key={model}
          className={`
            px-3 py-1 rounded-full text-xs font-medium
            ${isDark
              ? 'bg-green-900 text-green-200'
              : 'bg-green-100 text-green-800'
            }
          `}
        >
          {model}
        </span>
      ))}
    </div>
  </div>
);

/**
 * 冲突点部分
 */
const ConflictsSection: React.FC<{ items: ConflictPoint[]; isDark: boolean }> = ({ items, isDark }) => (
  <section>
    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-red-600 dark:text-red-400">
      <AlertTriangleIcon />
      冲突点
    </h2>
    <div className="space-y-4">
      {items.map((item) => (
        <ConflictCard key={item.id} item={item} isDark={isDark} />
      ))}
    </div>
  </section>
);

/**
 * 冲突点卡片
 */
const ConflictCard: React.FC<{ item: ConflictPoint; isDark: boolean }> = ({ item, isDark }) => (
  <div className={`
    p-5 rounded-lg border-l-4 border-red-500
    ${isDark ? 'bg-gray-800' : 'bg-red-50'}
    transition-all hover:shadow-md
  `}>
    <div className="flex items-start justify-between mb-2">
      <h3 className="text-lg font-medium">{item.title}</h3>
      <SeverityBadge level={item.severity} isDark={isDark} />
    </div>
    <p className={`
      mb-4 leading-relaxed
      ${isDark ? 'text-gray-300' : 'text-gray-700'}
    `}>
      {item.description}
    </p>
    {item.positions && item.positions.length > 0 && (
      <div className="space-y-3">
        <h4 className={`
          text-sm font-medium
          ${isDark ? 'text-gray-400' : 'text-gray-600'}
        `}>
          各方立场:
        </h4>
        {item.positions.map((position, index) => (
          <div
            key={index}
            className={`
              p-3 rounded border
              ${isDark
                ? 'bg-gray-900 border-gray-700'
                : 'bg-white border-gray-200'
              }
            `}
          >
            <div className="flex items-center gap-2 mb-2">
              <span className={`
                px-2 py-1 rounded text-xs font-medium
                ${isDark
                  ? 'bg-red-900 text-red-200'
                  : 'bg-red-100 text-red-800'
                }
              `}>
                {position.modelId}
              </span>
              <span className="font-medium">{position.stance}</span>
            </div>
            <p className={`
              text-sm
              ${isDark ? 'text-gray-400' : 'text-gray-600'}
            `}>
              {position.reasoning}
            </p>
          </div>
        ))}
      </div>
    )}
  </div>
);

/**
 * 风险提示部分
 */
const RisksSection: React.FC<{ items: RiskWarning[]; isDark: boolean }> = ({ items, isDark }) => (
  <section>
    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-yellow-600 dark:text-yellow-400">
      <ShieldAlertIcon />
      风险提示
    </h2>
    <div className="space-y-4">
      {items.map((item) => (
        <RiskCard key={item.id} item={item} isDark={isDark} />
      ))}
    </div>
  </section>
);

/**
 * 风险卡片
 */
const RiskCard: React.FC<{ item: RiskWarning; isDark: boolean }> = ({ item, isDark }) => (
  <div className={`
    p-5 rounded-lg border-l-4 border-yellow-500
    ${isDark ? 'bg-gray-800' : 'bg-yellow-50'}
    transition-all hover:shadow-md
  `}>
    <div className="flex items-start justify-between mb-2">
      <div>
        <h3 className="text-lg font-medium">{item.category}</h3>
        <RiskLevelBadge level={item.level} isDark={isDark} />
      </div>
    </div>
    <p className={`
      mb-3 leading-relaxed
      ${isDark ? 'text-gray-300' : 'text-gray-700'}
    `}>
      {item.description}
    </p>
    {item.mitigation && (
      <div className={`
        mt-3 p-3 rounded border-l-2 border-blue-500
        ${isDark ? 'bg-gray-900' : 'bg-blue-50'}
      `}>
        <p className={`
          text-sm font-medium mb-1
          ${isDark ? 'text-blue-400' : 'text-blue-700'}
        `}>
          缓解措施:
        </p>
        <p className={`
          text-sm
          ${isDark ? 'text-gray-400' : 'text-gray-600'}
        `}>
          {item.mitigation}
        </p>
      </div>
    )}
  </div>
);

/**
 * 推荐方案部分
 */
const RecommendationsSection: React.FC<{ items: Recommendation[]; isDark: boolean }> = ({ items, isDark }) => (
  <section>
    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-blue-600 dark:text-blue-400">
      <LightbulbIcon />
      推荐方案
    </h2>
    <div className="space-y-4">
      {items.map((item) => (
        <RecommendationCard key={item.id} item={item} isDark={isDark} />
      ))}
    </div>
  </section>
);

/**
 * 推荐方案卡片
 */
const RecommendationCard: React.FC<{ item: Recommendation; isDark: boolean }> = ({ item, isDark }) => (
  <div className={`
    p-5 rounded-lg border-l-4 border-blue-500
    ${isDark ? 'bg-gray-800' : 'bg-blue-50'}
    transition-all hover:shadow-md
  `}>
    <div className="flex items-start justify-between mb-2">
      <h3 className="text-lg font-medium">{item.title}</h3>
      <PriorityBadge level={item.priority} isDark={isDark} />
    </div>
    <p className={`
      mb-3 leading-relaxed
      ${isDark ? 'text-gray-300' : 'text-gray-700'}
    `}>
      {item.description}
    </p>
    <div className="space-y-2">
      <div className={`
        p-3 rounded
        ${isDark ? 'bg-gray-900' : 'bg-white'}
      `}>
        <p className={`
          text-sm font-medium mb-1
          ${isDark ? 'text-gray-400' : 'text-gray-600'}
        `}>
          理由:
        </p>
        <p className={`
          text-sm
          ${isDark ? 'text-gray-300' : 'text-gray-700'}
        `}>
          {item.rationale}
        </p>
      </div>
      {item.tradeoffs && (
        <div className={`
          p-3 rounded
          ${isDark ? 'bg-gray-900' : 'bg-white'}
        `}>
          <p className={`
            text-sm font-medium mb-1
            ${isDark ? 'text-gray-400' : 'text-gray-600'}
          `}>
            权衡:
          </p>
          <p className={`
            text-sm
            ${isDark ? 'text-gray-300' : 'text-gray-700'}
          `}>
            {item.tradeoffs}
          </p>
        </div>
      )}
    </div>
  </div>
);

/**
 * 原始 Markdown 部分（折叠）
 */
const RawMarkdownSection: React.FC<{ content: string; isDark: boolean }> = ({ content, isDark }) => {
  const [isExpanded, setIsExpanded] = React.useState(false);

  return (
    <section>
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`
          w-full text-left p-4 rounded-lg border
          ${isDark
            ? 'bg-gray-800 border-gray-700 hover:bg-gray-750'
            : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
          }
          transition-colors
        `}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">原始 Markdown</h2>
          <svg
            className={`w-5 h-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>
      {isExpanded && (
        <div className={`
          mt-4 p-6 rounded-lg border
          ${isDark
            ? 'bg-gray-800 border-gray-700'
            : 'bg-white border-gray-200'
          }
          prose prose-sm max-w-none
          ${isDark ? 'prose-invert' : ''}
        `}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {content}
          </ReactMarkdown>
        </div>
      )}
    </section>
  );
};

// Badge Components
const ConfidenceBadge: React.FC<{ level: string; isDark: boolean }> = ({ level, isDark }) => {
  const colors = {
    high: isDark ? 'bg-green-900 text-green-200' : 'bg-green-100 text-green-800',
    medium: isDark ? 'bg-yellow-900 text-yellow-200' : 'bg-yellow-100 text-yellow-800',
    low: isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-800'
  };

  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium ${colors[level as keyof typeof colors]}`}>
      置信度: {level}
    </span>
  );
};

const SeverityBadge: React.FC<{ level: string; isDark: boolean }> = ({ level, isDark }) => {
  const colors = {
    critical: isDark ? 'bg-red-900 text-red-200' : 'bg-red-100 text-red-800',
    major: isDark ? 'bg-orange-900 text-orange-200' : 'bg-orange-100 text-orange-800',
    minor: isDark ? 'bg-yellow-900 text-yellow-200' : 'bg-yellow-100 text-yellow-800'
  };

  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium ${colors[level as keyof typeof colors]}`}>
      {level}
    </span>
  );
};

const RiskLevelBadge: React.FC<{ level: string; isDark: boolean }> = ({ level, isDark }) => {
  const colors = {
    high: isDark ? 'bg-red-900 text-red-200' : 'bg-red-100 text-red-800',
    medium: isDark ? 'bg-yellow-900 text-yellow-200' : 'bg-yellow-100 text-yellow-800',
    low: isDark ? 'bg-blue-900 text-blue-200' : 'bg-blue-100 text-blue-800'
  };

  return (
    <span className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-medium ${colors[level as keyof typeof colors]}`}>
      风险等级: {level}
    </span>
  );
};

const PriorityBadge: React.FC<{ level: string; isDark: boolean }> = ({ level, isDark }) => {
  const colors = {
    high: isDark ? 'bg-blue-900 text-blue-200' : 'bg-blue-100 text-blue-800',
    medium: isDark ? 'bg-purple-900 text-purple-200' : 'bg-purple-100 text-purple-800',
    low: isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-800'
  };

  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium ${colors[level as keyof typeof colors]}`}>
      优先级: {level}
    </span>
  );
};

// Icon Components
const QuestionIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const AlertTriangleIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
  </svg>
);

const ShieldAlertIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.618 5.984A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016zM12 9v2m0 4h.01" />
  </svg>
);

const LightbulbIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
  </svg>
);