/**
 * useExpand Hook - 扩容事件触发器
 *
 * 功能：
 * - 发送 EXPAND_REQUEST 事件到后端
 * - 监听 EXPAND_CONFIRM 事件
 * - 触发布局切换动画（单列→多列）
 * - 管理扩容状态
 *
 * 基于 Epic 3.4 - Task 3.4.3
 */

import { useState, useCallback, useEffect } from 'react';
import { useStreamState } from '../stores/streamState';

/**
 * 扩容状态
 */
export type ExpandStatus = 'idle' | 'requesting' | 'confirmed' | 'error';

/**
 * 扩容配置
 */
export interface ExpandConfig {
  sessionId: string;
  modelIds: string[];
  apiBaseUrl?: string;
}

/**
 * 扩容结果
 */
export interface ExpandResult {
  success: boolean;
  addedModelIds: string[];
  error?: string;
}

/**
 * useExpand Hook 返回值
 */
export interface UseExpandReturn {
  // 状态
  status: ExpandStatus;
  isExpanding: boolean;
  error: string | null;

  // 方法
  requestExpand: (modelIds: string[]) => Promise<ExpandResult>;
  reset: () => void;
}

/**
 * useExpand Hook
 */
export const useExpand = (
  sessionId: string | null,
  apiBaseUrl: string = '/api'
): UseExpandReturn => {
  const [status, setStatus] = useState<ExpandStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const { systemState, setSystemState } = useStreamState();

  // 重置状态
  const reset = useCallback(() => {
    setStatus('idle');
    setError(null);
  }, []);

  // 发送扩容请求
  const requestExpand = useCallback(
    async (modelIds: string[]): Promise<ExpandResult> => {
      if (!sessionId) {
        const errorMsg = '会话 ID 不存在';
        setError(errorMsg);
        setStatus('error');
        return { success: false, addedModelIds: [], error: errorMsg };
      }

      if (modelIds.length === 0) {
        const errorMsg = '未选择任何模型';
        setError(errorMsg);
        setStatus('error');
        return { success: false, addedModelIds: [], error: errorMsg };
      }

      try {
        setStatus('requesting');
        setError(null);

        // 发送 EXPAND_REQUEST 到后端
        const response = await fetch(
          `${apiBaseUrl}/session/${sessionId}/expand`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              modelIds,
              timestamp: Date.now(),
            }),
          }
        );

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(
            errorData.message || `扩容请求失败: ${response.status}`
          );
        }

        const result = await response.json();

        // 更新系统状态为多模型生成
        if (systemState === 'single_gen') {
          setSystemState('multi_gen');
        }

        setStatus('confirmed');

        return {
          success: true,
          addedModelIds: result.addedModelIds || modelIds,
        };
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : '扩容请求失败';
        setError(errorMsg);
        setStatus('error');

        return {
          success: false,
          addedModelIds: [],
          error: errorMsg,
        };
      }
    },
    [sessionId, apiBaseUrl, systemState, setSystemState]
  );

  // 监听 SSE 事件中的 EXPAND_CONFIRM
  useEffect(() => {
    // 这里可以添加额外的 SSE 事件监听逻辑
    // 当前版本依赖 streamState 的 handleSSEMessage 自动处理
  }, []);

  return {
    status,
    isExpanding: status === 'requesting',
    error,
    requestExpand,
    reset,
  };
};

export default useExpand;
