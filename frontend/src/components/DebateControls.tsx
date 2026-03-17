/**
 * DebateControls 组件 - 辩论控制面板
 *
 * 功能：
 * - 「开启辩论」按钮（仅在多模型输出完成后显示）
 * - 「停止」按钮（辩论进行中显示）
 * - 辩论模式选择（顺序流/并发流）
 * - 轮次限制设置
 *
 * Epic 3.3 - Task 3.3.3
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStreamState } from '../stores/streamState';

/**
 * 辩论模式
 */
export type DebateMode = 'sequential' | 'concurrent';

interface DebateControlsProps {
  onStartDebate: (mode: DebateMode, maxRounds: number) => void;
  onStopDebate: () => void;
  isDebating?: boolean;
  currentRound?: number;
  maxRounds?: number;
  themeMode?: 'light' | 'dark';
  className?: string;
}

export const DebateControls: React.FC<DebateControlsProps> = ({
  onStartDebate,
  onStopDebate,
  isDebating = false,
  currentRound = 0,
  maxRounds = 10,
  themeMode = 'light',
  className = ''
}) => {
  const [selectedMode, setSelectedMode] = useState<DebateMode>('sequential');
  const [selectedMaxRounds, setSelectedMaxRounds] = useState(3);
  const [showModeSelector, setShowModeSelector] = useState(false);
  const [isStopPending, setIsStopPending] = useState(false);

  const systemState = useStreamState(state => state.systemState);
  const completedModels = useStreamState(state => state.getCompletedModels());
  const isDark = themeMode === 'dark';

  // 检查是否可以开启辩论（多模型输出完成）
  const canStartDebate =
    systemState === 'multi_gen' &&
    completedModels.length >= 2 &&
    !isDebating;

  // 重置停止状态
  useEffect(() => {
    if (!isDebating) {
      setIsStopPending(false);
    }
  }, [isDebating]);

  const handleStartDebate = () => {
    onStartDebate(selectedMode, selectedMaxRounds);
    setShowModeSelector(false);
  };

  const handleStopDebate = () => {
    setIsStopPending(true);
    onStopDebate();
  };

  return (
    <div
      className={`
        flex flex-col gap-3
        ${className}
      `}
      role="toolbar"
      aria-label="辩论控制面板"
    >
      {/* 开启辩论按钮 */}
      <AnimatePresence>
        {canStartDebate && !isDebating && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <button
              onClick={() => setShowModeSelector(!showModeSelector)}
              className={`
                w-full px-4 py-3 rounded-lg font-semibold text-sm
                transition-all duration-200
                flex items-center justify-center gap-2
                ${isDark
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white'
                  : 'bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 text-white'
                }
                shadow-lg hover:shadow-xl
                transform hover:scale-[1.02]
              `}
              aria-label="开启辩论"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
              <span>开启辩论</span>
              <svg
                className={`w-4 h-4 transition-transform ${showModeSelector ? 'rotate-180' : ''}`}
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

            {/* 模式选择器 */}
            <AnimatePresence>
              {showModeSelector && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`
                    mt-3 p-4 rounded-lg border
                    ${isDark
                      ? 'bg-gray-800 border-gray-700'
                      : 'bg-white border-gray-200'
                    }
                  `}
                >
                  {/* 辩论模式选择 */}
                  <div className="mb-4">
                    <label
                      className={`
                        block text-sm font-medium mb-2
                        ${isDark ? 'text-gray-200' : 'text-gray-700'}
                      `}
                    >
                      辩论模式
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setSelectedMode('sequential')}
                        className={`
                          px-3 py-2 rounded-lg text-sm font-medium
                          transition-all duration-200
                          ${selectedMode === 'sequential'
                            ? isDark
                              ? 'bg-blue-600 text-white'
                              : 'bg-blue-500 text-white'
                            : isDark
                            ? 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }
                        `}
                        aria-pressed={selectedMode === 'sequential'}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <svg
                            className="w-5 h-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9 5l7 7-7 7"
                            />
                          </svg>
                          <span>顺序流</span>
                        </div>
                      </button>
                      <button
                        onClick={() => setSelectedMode('concurrent')}
                        className={`
                          px-3 py-2 rounded-lg text-sm font-medium
                          transition-all duration-200
                          ${selectedMode === 'concurrent'
                            ? isDark
                              ? 'bg-purple-600 text-white'
                              : 'bg-purple-500 text-white'
                            : isDark
                            ? 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }
                        `}
                        aria-pressed={selectedMode === 'concurrent'}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <svg
                            className="w-5 h-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"
                            />
                          </svg>
                          <span>并发流</span>
                        </div>
                      </button>
                    </div>
                    <p
                      className={`
                        text-xs mt-2
                        ${isDark ? 'text-gray-400' : 'text-gray-500'}
                      `}
                    >
                      {selectedMode === 'sequential'
                        ? '模型依次发言，每次一个'
                        : '所有模型同时发言'}
                    </p>
                  </div>

                  {/* 轮次限制 */}
                  <div className="mb-4">
                    <label
                      className={`
                        block text-sm font-medium mb-2
                        ${isDark ? 'text-gray-200' : 'text-gray-700'}
                      `}
                      htmlFor="max-rounds"
                    >
                      最大轮次: {selectedMaxRounds}
                    </label>
                    <input
                      id="max-rounds"
                      type="range"
                      min="1"
                      max={maxRounds}
                      value={selectedMaxRounds}
                      onChange={(e) => setSelectedMaxRounds(Number(e.target.value))}
                      className={`
                        w-full h-2 rounded-lg appearance-none cursor-pointer
                        ${isDark ? 'bg-gray-700' : 'bg-gray-200'}
                      `}
                      style={{
                        accentColor: selectedMode === 'sequential' ? '#3b82f6' : '#a855f7'
                      }}
                    />
                    <div className="flex justify-between text-xs mt-1">
                      <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>1 轮</span>
                      <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>{maxRounds} 轮</span>
                    </div>
                  </div>

                  {/* 确认按钮 */}
                  <button
                    onClick={handleStartDebate}
                    className={`
                      w-full px-4 py-2 rounded-lg font-medium text-sm
                      transition-colors
                      ${isDark
                        ? 'bg-blue-600 hover:bg-blue-500 text-white'
                        : 'bg-blue-500 hover:bg-blue-600 text-white'
                      }
                    `}
                  >
                    确认开启
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 辩论进行中状态 */}
      <AnimatePresence>
        {isDebating && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className={`
              p-4 rounded-lg border
              ${isDark
                ? 'bg-gray-800 border-gray-700'
                : 'bg-white border-gray-200'
              }
            `}
          >
            {/* 进度指示 */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span
                  className={`
                    text-sm font-medium
                    ${isDark ? 'text-gray-200' : 'text-gray-800'}
                  `}
                >
                  辩论进行中
                </span>
              </div>
              <span
                className={`
                  text-xs font-mono
                  ${isDark ? 'text-gray-400' : 'text-gray-500'}
                `}
              >
                {currentRound} / {selectedMaxRounds}
              </span>
            </div>

            {/* 进度条 */}
            <div
              className={`
                h-2 rounded-full overflow-hidden mb-3
                ${isDark ? 'bg-gray-700' : 'bg-gray-200'}
              `}
            >
              <motion.div
                className="h-full bg-gradient-to-r from-blue-500 to-purple-500"
                initial={{ width: 0 }}
                animate={{ width: `${(currentRound / selectedMaxRounds) * 100}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>

            {/* 停止按钮 */}
            <button
              onClick={handleStopDebate}
              disabled={isStopPending}
              className={`
                w-full px-4 py-2 rounded-lg font-medium text-sm
                transition-all duration-200
                flex items-center justify-center gap-2
                ${isStopPending
                  ? isDark
                    ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
                    : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  : isDark
                  ? 'bg-red-600 hover:bg-red-500 text-white'
                  : 'bg-red-500 hover:bg-red-600 text-white'
                }
              `}
              aria-label="停止辩论"
            >
              {isStopPending ? (
                <>
                  <svg
                    className="w-4 h-4 animate-spin"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span>停止中...</span>
                </>
              ) : (
                <>
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                  </svg>
                  <span>停止辩论</span>
                </>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DebateControls;
