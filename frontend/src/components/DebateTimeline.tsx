/**
 * DebateTimeline 组件 - 辩论时间轴容器
 *
 * 功能：
 * - 类似 Slack Thread 的垂直时间轴布局
 * - 显示所有辩论轮次
 * - 支持折叠/展开历史轮次
 * - 显示引用关系（通过 RebuttalCard）
 *
 * Epic 3.3 - Task 3.3.1
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RebuttalCard } from './RebuttalCard';
import { useStreamState } from '../stores/streamState';

/**
 * 辩论轮次数据结构
 */
export interface DebateRound {
  roundNumber: number;
  timestamp: number;
  rebuttals: RebuttalData[];
}

/**
 * 反驳数据结构
 */
export interface RebuttalData {
  id: string;
  modelId: string;
  targetModelId: string;
  quotedText: string;
  rebuttalContent: string;
  timestamp: number;
}

interface DebateTimelineProps {
  rounds: DebateRound[];
  maxVisibleRounds?: number;
  themeMode?: 'light' | 'dark';
  className?: string;
}

export const DebateTimeline: React.FC<DebateTimelineProps> = ({
  rounds,
  maxVisibleRounds = 3,
  themeMode = 'light',
  className = ''
}) => {
  const [expandedRounds, setExpandedRounds] = useState<Set<number>>(
    new Set(rounds.slice(-maxVisibleRounds).map(r => r.roundNumber))
  );
  const systemState = useStreamState(state => state.systemState);
  const isDark = themeMode === 'dark';

  const toggleRound = (roundNumber: number) => {
    setExpandedRounds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(roundNumber)) {
        newSet.delete(roundNumber);
      } else {
        newSet.add(roundNumber);
      }
      return newSet;
    });
  };

  const expandAll = () => {
    setExpandedRounds(new Set(rounds.map(r => r.roundNumber)));
  };

  const collapseAll = () => {
    setExpandedRounds(new Set(rounds.slice(-1).map(r => r.roundNumber)));
  };

  if (rounds.length === 0) {
    return (
      <div
        className={`
          text-center py-8
          ${isDark ? 'text-gray-400' : 'text-gray-500'}
        `}
      >
        <p className="text-sm">暂无辩论记录</p>
      </div>
    );
  }

  const hasCollapsedRounds = rounds.length > maxVisibleRounds;

  return (
    <div
      className={`
        flex flex-col gap-4
        ${className}
      `}
      role="feed"
      aria-label="辩论时间轴"
    >
      {/* 控制按钮 */}
      {hasCollapsedRounds && (
        <div className="flex items-center justify-between mb-2">
          <span
            className={`
              text-xs font-medium
              ${isDark ? 'text-gray-400' : 'text-gray-600'}
            `}
          >
            共 {rounds.length} 轮辩论
          </span>
          <div className="flex gap-2">
            <button
              onClick={expandAll}
              className={`
                text-xs px-2 py-1 rounded transition-colors
                ${isDark
                  ? 'text-blue-400 hover:bg-gray-700'
                  : 'text-blue-600 hover:bg-blue-50'
                }
              `}
              aria-label="展开所有轮次"
            >
              展开全部
            </button>
            <button
              onClick={collapseAll}
              className={`
                text-xs px-2 py-1 rounded transition-colors
                ${isDark
                  ? 'text-gray-400 hover:bg-gray-700'
                  : 'text-gray-600 hover:bg-gray-100'
                }
              `}
              aria-label="折叠历史轮次"
            >
              折叠历史
            </button>
          </div>
        </div>
      )}

      {/* 时间轴容器 */}
      <div className="relative">
        {/* 垂直连接线 */}
        <div
          className={`
            absolute left-6 top-0 bottom-0 w-0.5
            ${isDark ? 'bg-gray-700' : 'bg-gray-200'}
          `}
          aria-hidden="true"
        />

        {/* 辩论轮次列表 */}
        <div className="space-y-6">
          {rounds.map((round, index) => {
            const isExpanded = expandedRounds.has(round.roundNumber);
            const isLatest = index === rounds.length - 1;

            return (
              <motion.div
                key={round.roundNumber}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                className="relative"
              >
                {/* 轮次标题 */}
                <div className="flex items-center gap-3 mb-3">
                  {/* 时间轴节点 */}
                  <div
                    className={`
                      relative z-10 w-12 h-12 rounded-full flex items-center justify-center
                      ${isLatest
                        ? isDark
                          ? 'bg-blue-600 text-white'
                          : 'bg-blue-500 text-white'
                        : isDark
                        ? 'bg-gray-700 text-gray-300'
                        : 'bg-gray-200 text-gray-600'
                      }
                      ${systemState === 'debating' && isLatest ? 'animate-pulse' : ''}
                    `}
                    aria-label={`第 ${round.roundNumber} 轮`}
                  >
                    <span className="text-sm font-bold">R{round.roundNumber}</span>
                  </div>

                  {/* 轮次信息 */}
                  <div className="flex-1">
                    <h3
                      className={`
                        text-sm font-semibold
                        ${isDark ? 'text-gray-200' : 'text-gray-800'}
                      `}
                    >
                      第 {round.roundNumber} 轮辩论
                    </h3>
                    <p
                      className={`
                        text-xs
                        ${isDark ? 'text-gray-400' : 'text-gray-500'}
                      `}
                    >
                      {new Date(round.timestamp).toLocaleTimeString('zh-CN')} · {round.rebuttals.length} 条反驳
                    </p>
                  </div>

                  {/* 折叠/展开按钮 */}
                  {!isLatest && (
                    <button
                      onClick={() => toggleRound(round.roundNumber)}
                      className={`
                        p-2 rounded-lg transition-colors
                        ${isDark
                          ? 'hover:bg-gray-700 text-gray-400'
                          : 'hover:bg-gray-100 text-gray-600'
                        }
                      `}
                      aria-label={isExpanded ? '折叠此轮' : '展开此轮'}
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
                  )}
                </div>

                {/* 反驳卡片列表 */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="ml-16 space-y-3"
                    >
                      {round.rebuttals.map((rebuttal) => (
                        <RebuttalCard
                          key={rebuttal.id}
                          rebuttal={rebuttal}
                          themeMode={themeMode}
                        />
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 辩论进行中提示 */}
      {systemState === 'debating' && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`
            flex items-center gap-2 px-4 py-3 rounded-lg
            ${isDark ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-50 text-blue-700'}
          `}
          role="status"
          aria-live="polite"
        >
          <div className="w-2 h-2 rounded-full bg-current animate-pulse" />
          <span className="text-sm font-medium">辩论进行中...</span>
        </motion.div>
      )}
    </div>
  );
};

export default DebateTimeline;
