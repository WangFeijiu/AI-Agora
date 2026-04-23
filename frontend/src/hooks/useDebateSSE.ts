/**
 * 辩论 SSE Hook
 * 用于接收和处理辩论阶段的 SSE 事件
 */
import { useEffect, useRef } from 'react';
import {
  DebateEventType,
  DebateRoundStartPayload,
  DebateModelStartPayload,
  DebateModelChunkPayload,
  DebateModelEndPayload,
  DebateRoundEndPayload,
  DebateCompletePayload,
  DebateErrorPayload
} from '../types/debate';

interface UseDebateSSEProps {
  sessionId: string | null;
  debateMode?: 'sequential' | 'concurrent';
  debateScenario?: 'multi_model' | 'single_model';
  strategy?: string;
  onRoundStart?: (payload: DebateRoundStartPayload) => void;
  onModelStart?: (payload: DebateModelStartPayload) => void;
  onModelChunk?: (payload: DebateModelChunkPayload) => void;
  onModelEnd?: (payload: DebateModelEndPayload) => void;
  onRoundEnd?: (payload: DebateRoundEndPayload) => void;
  onComplete?: (payload: DebateCompletePayload) => void;
  onError?: (payload: DebateErrorPayload) => void;
}

export function useDebateSSE({
  sessionId,
  debateMode = 'sequential',
  debateScenario = 'multi_model',
  strategy = 'free',
  onRoundStart,
  onModelStart,
  onModelChunk,
  onModelEnd,
  onRoundEnd,
  onComplete,
  onError
}: UseDebateSSEProps) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const retryCountRef = useRef(0);
  const maxRetries = 3;

  // 使用 useRef 存储回调函数，避免作为 useEffect 依赖
  const callbacksRef = useRef({
    onRoundStart,
    onModelStart,
    onModelChunk,
    onModelEnd,
    onRoundEnd,
    onComplete,
    onError
  });

  // 更新回调引用
  useEffect(() => {
    callbacksRef.current = {
      onRoundStart,
      onModelStart,
      onModelChunk,
      onModelEnd,
      onRoundEnd,
      onComplete,
      onError
    };
  });

  useEffect(() => {
    // 如果没有 sessionId，不创建连接
    if (!sessionId) {
      return;
    }

    console.log(`[useDebateSSE] ========== STARTING DEBATE SSE ==========`);
    console.log(`[useDebateSSE] Session ID: ${sessionId}`);
    console.log(`[useDebateSSE] Debate Mode: ${debateMode}`);
    console.log(`[useDebateSSE] Debate Scenario: ${debateScenario}`);

    // 清理之前的连接
    if (eventSourceRef.current) {
      console.log(`[useDebateSSE] Closing previous EventSource connection`);
      eventSourceRef.current.close();
    }

    // 创建新的 EventSource 连接
    // 根据场景选择正确的端点
    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
    const endpoint = debateScenario === 'single_model' ? 'round-table' : 'debate';
    const url = debateScenario === 'single_model'
      ? `${backendUrl}/api/session/${sessionId}/${endpoint}`
      : `${backendUrl}/api/session/${sessionId}/${endpoint}?mode=${debateMode}&rounds=1&strategy=${strategy}`;
    console.log(`[useDebateSSE] Creating EventSource with URL: ${url}`);

    const eventSource = new EventSource(url, { withCredentials: false });

    eventSourceRef.current = eventSource;
    console.log(`[useDebateSSE] EventSource created, readyState: ${eventSource.readyState}`);

    // 监听辩论轮次开始事件
    eventSource.addEventListener(DebateEventType.DEBATE_ROUND_START, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateRoundStartPayload;
        console.log('[Debate SSE] Round start:', data);
        callbacksRef.current.onRoundStart?.(data);
      } catch (error) {
        console.error('[Debate SSE] Error parsing round start event:', error);
      }
    });

    // 监听模型开始事件
    eventSource.addEventListener(DebateEventType.DEBATE_MODEL_START, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateModelStartPayload;
        console.log('[Debate SSE] Model start:', data);
        callbacksRef.current.onModelStart?.(data);
      } catch (error) {
        console.error('[Debate SSE] Error parsing model start event:', error);
      }
    });

    // 监听模型流式块事件
    eventSource.addEventListener(DebateEventType.DEBATE_MODEL_CHUNK, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateModelChunkPayload;
        console.log('[Debate SSE] Model chunk:', data.chunk?.substring(0, 20)); // 只显示前20个字符
        callbacksRef.current.onModelChunk?.(data);
      } catch (error) {
        console.error('[Debate SSE] Error parsing model chunk event:', error);
      }
    });

    // 监听模型结束事件
    eventSource.addEventListener(DebateEventType.DEBATE_MODEL_END, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateModelEndPayload;
        console.log('[Debate SSE] ✅ Model end:', data);
        console.log('[Debate SSE] Content length:', data.content?.length);
        callbacksRef.current.onModelEnd?.(data);
      } catch (error) {
        console.error('[Debate SSE] Error parsing model end event:', error);
      }
    });

    // 监听辩论轮次结束事件
    eventSource.addEventListener(DebateEventType.DEBATE_ROUND_END, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateRoundEndPayload;
        console.log('[Debate SSE] Round end:', data);
        callbacksRef.current.onRoundEnd?.(data);
      } catch (error) {
        console.error('[Debate SSE] Error parsing round end event:', error);
      }
    });

    // 监听辩论完成事件
    eventSource.addEventListener(DebateEventType.DEBATE_COMPLETE, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateCompletePayload;
        console.log('[Debate SSE] Debate complete:', data);
        callbacksRef.current.onComplete?.(data);
        // 完成后关闭连接
        eventSource.close();
      } catch (error) {
        console.error('[Debate SSE] Error parsing complete event:', error);
      }
    });

    // 监听错误事件
    eventSource.addEventListener(DebateEventType.DEBATE_ERROR, (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as DebateErrorPayload;
        console.error('[Debate SSE] Debate error:', data);
        callbacksRef.current.onError?.(data);
      } catch (error) {
        console.error('[Debate SSE] Error parsing error event:', error);
      }
    });

    // 监听连接打开
    eventSource.onopen = () => {
      console.log('[Debate SSE] ✅ Connection opened successfully');
      console.log('[Debate SSE] ReadyState:', eventSource.readyState);
      retryCountRef.current = 0; // 重置重试计数
    };

    // 监听连接错误
    eventSource.onerror = (error) => {
      console.error('[Debate SSE] ❌ Connection error!');
      console.error('[Debate SSE] Error object:', error);
      console.error('[Debate SSE] ReadyState:', eventSource.readyState);
      console.error('[Debate SSE] URL:', eventSource.url);

      // 重连逻辑
      if (retryCountRef.current < maxRetries) {
        retryCountRef.current++;
        console.log(`[Debate SSE] Retrying connection (${retryCountRef.current}/${maxRetries})...`);

        // 延迟重连
        setTimeout(() => {
          if (eventSourceRef.current) {
            eventSourceRef.current.close();
          }
          // 触发重新创建连接（通过更新 useEffect 依赖）
        }, 1000 * retryCountRef.current);
      } else {
        console.error('[Debate SSE] Max retries reached, giving up');
        eventSource.close();

        // 通知错误
        callbacksRef.current.onError?.({
          error: 'Connection failed after max retries',
          timestamp: new Date().toISOString()
        });
      }
    };

    // 清理函数
    return () => {
      console.log('[Debate SSE] Cleaning up connection');
      eventSource.close();
    };
  }, [sessionId, debateMode, debateScenario]); // 仅依赖 sessionId、debateMode 和 debateScenario

  // 返回关闭方法
  const close = () => {
    if (eventSourceRef.current) {
      console.log('[Debate SSE] Manually closing connection');
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  };

  return { close };
}
