/**
 * DebateView 集成示例
 *
 * 展示如何将 DebateTimeline、RebuttalCard 和 DebateControls 组件集成到应用中
 *
 * 使用场景：
 * - 在多模型输出完成后显示辩论控制面板
 * - 实时显示辩论轮次和反驳内容
 * - 支持人工干预（停止辩论）
 */

import React, { useState, useEffect } from 'react';
import { DebateTimeline, DebateRound } from './DebateTimeline';
import { DebateControls, DebateMode } from './DebateControls';
import { useStreamState } from '../stores/streamState';

interface DebateViewProps {
  sessionId: string;
  themeMode?: 'light' | 'dark';
}

export const DebateView: React.FC<DebateViewProps> = ({
  sessionId,
  themeMode = 'light'
}) => {
  const [rounds, setRounds] = useState<DebateRound[]>([]);
  const [isDebating, setIsDebating] = useState(false);
  const [currentRound, setCurrentRound] = useState(0);
  const [maxRounds, setMaxRounds] = useState(10);

  const systemState = useStreamState(state => state.systemState);
  const isDark = themeMode === 'dark';

  // 监听 SSE 事件更新辩论数据
  useEffect(() => {
    if (!sessionId) return;

    const eventSource = new EventSource(`/api/session/${sessionId}/stream`);

    // 辩论轮次开始
    eventSource.addEventListener('debate:round:start', (e) => {
      const data = JSON.parse(e.data);
      setCurrentRound(data.roundNumber);
      setIsDebating(true);
    });

    // 辩论轮次结束
    eventSource.addEventListener('debate:round:end', (e) => {
      const data = JSON.parse(e.data);

      // 添加新轮次到时间轴
      const newRound: DebateRound = {
        roundNumber: data.roundNumber,
        timestamp: Date.now(),
        rebuttals: data.rebuttals || []
      };

      setRounds(prev => [...prev, newRound]);
    });

    // 辩论停止
    eventSource.addEventListener('debate:stop', () => {
      setIsDebating(false);
    });

    // 状态变化
    eventSource.addEventListener('state:change', (e) => {
      const data = JSON.parse(e.data);
      if (data.to === 'summarizing' || data.to === 'completed') {
        setIsDebating(false);
      }
    });

    return () => {
      eventSource.close();
    };
  }, [sessionId]);

  // 开启辩论
  const handleStartDebate = async (mode: DebateMode, selectedMaxRounds: number) => {
    try {
      const response = await fetch(`/api/session/${sessionId}/debate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          maxRounds: selectedMaxRounds
        })
      });

      if (response.ok) {
        setIsDebating(true);
        setMaxRounds(selectedMaxRounds);
        setCurrentRound(0);
        console.log(`辩论已开启: ${mode} 模式, 最多 ${selectedMaxRounds} 轮`);
      } else {
        console.error('开启辩论失败:', await response.text());
      }
    } catch (error) {
      console.error('开启辩论出错:', error);
    }
  };

  // 停止辩论
  const handleStopDebate = async () => {
    try {
      const response = await fetch(`/api/session/${sessionId}/stop`, {
        method: 'POST'
      });

      if (response.ok) {
        setIsDebating(false);
        console.log('辩论已停止');
      } else {
        console.error('停止辩论失败:', await response.text());
      }
    } catch (error) {
      console.error('停止辩论出错:', error);
    }
  };

  return (
    <div
      className={`
        min-h-screen p-6
        ${isDark ? 'bg-gray-900' : 'bg-gray-50'}
      `}
    >
      <div className="max-w-7xl mx-auto">
        {/* 页面标题 */}
        <div className="mb-6">
          <h1
            className={`
              text-2xl font-bold mb-2
              ${isDark ? 'text-gray-100' : 'text-gray-900'}
            `}
          >
            辩论时间轴
          </h1>
          <p
            className={`
              text-sm
              ${isDark ? 'text-gray-400' : 'text-gray-600'}
            `}
          >
            查看模型间的辩论过程，支持实时更新和人工干预
          </p>
        </div>

        {/* 主内容区域 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左侧：辩论时间轴 */}
          <div className="lg:col-span-2">
            <div
              className={`
                rounded-lg shadow-lg p-6
                ${isDark ? 'bg-gray-800' : 'bg-white'}
              `}
            >
              <DebateTimeline
                rounds={rounds}
                maxVisibleRounds={3}
                themeMode={themeMode}
              />

              {/* 空状态提示 */}
              {rounds.length === 0 && !isDebating && (
                <div
                  className={`
                    text-center py-12
                    ${isDark ? 'text-gray-400' : 'text-gray-500'}
                  `}
                >
                  <svg
                    className="w-16 h-16 mx-auto mb-4 opacity-50"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                    />
                  </svg>
                  <p className="text-lg font-medium mb-2">暂无辩论记录</p>
                  <p className="text-sm">
                    等待多模型输出完成后，点击右侧「开启辩论」按钮开始
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 右侧：控制面板 */}
          <div>
            <div
              className={`
                rounded-lg shadow-lg p-6 sticky top-6
                ${isDark ? 'bg-gray-800' : 'bg-white'}
              `}
            >
              <h2
                className={`
                  text-lg font-semibold mb-4
                  ${isDark ? 'text-gray-100' : 'text-gray-900'}
                `}
              >
                辩论控制
              </h2>

              <DebateControls
                onStartDebate={handleStartDebate}
                onStopDebate={handleStopDebate}
                isDebating={isDebating}
                currentRound={currentRound}
                maxRounds={maxRounds}
                themeMode={themeMode}
              />

              {/* 辩论统计 */}
              {rounds.length > 0 && (
                <div
                  className={`
                    mt-6 pt-6 border-t
                    ${isDark ? 'border-gray-700' : 'border-gray-200'}
                  `}
                >
                  <h3
                    className={`
                      text-sm font-medium mb-3
                      ${isDark ? 'text-gray-300' : 'text-gray-700'}
                    `}
                  >
                    辩论统计
                  </h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                        总轮次
                      </span>
                      <span className={isDark ? 'text-gray-200' : 'text-gray-800'}>
                        {rounds.length}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                        总反驳数
                      </span>
                      <span className={isDark ? 'text-gray-200' : 'text-gray-800'}>
                        {rounds.reduce((sum, r) => sum + r.rebuttals.length, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                        状态
                      </span>
                      <span
                        className={`
                          font-medium
                          ${isDebating
                            ? 'text-green-500'
                            : isDark
                            ? 'text-gray-400'
                            : 'text-gray-600'
                          }
                        `}
                      >
                        {isDebating ? '进行中' : '已结束'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DebateView;
