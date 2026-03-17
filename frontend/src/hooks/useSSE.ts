/**
 * useSSE Hook - SSE 客户端封装
 *
 * 功能：
 * - EventSource 连接管理
 * - 自动重连机制（最多 5 次，指数退避）
 * - 支持断点续传（Last-Event-ID）
 * - 连接状态管理
 *
 * 基于 contracts/schemas/SSE.schema.json
 */

import { useEffect, useRef, useState, useCallback } from "react";
import type {
  SSEPayload,
  SSEConfig,
  SSEConnectionState,
} from "../types/sse";

const DEFAULT_MAX_RETRIES = 5;
const DEFAULT_RETRY_DELAY = 3000; // 3 秒
const MAX_RETRY_DELAY = 30000; // 30 秒

export interface UseSSEOptions {
  url: string;
  maxRetries?: number;
  initialRetryDelay?: number;
  enabled?: boolean;
  lastEventId?: string;
  onMessage?: (payload: SSEPayload) => void;
  onError?: (error: Error) => void;
}

export interface UseSSEReturn {
  state: SSEConnectionState;
  lastEventId: string | null;
  retryCount: number;
  connect: () => void;
  disconnect: () => void;
  reconnect: () => void;
}

export function useSSE(options: UseSSEOptions): UseSSEReturn {
  const {
    url,
    maxRetries = DEFAULT_MAX_RETRIES,
    initialRetryDelay = DEFAULT_RETRY_DELAY,
    enabled = true,
    lastEventId: initialLastEventId,
    onMessage,
    onError,
  } = options;

  const [state, setState] = useState<SSEConnectionState>("idle");
  const [lastEventId, setLastEventId] = useState<string | null>(
    initialLastEventId || null
  );
  const [retryCount, setRetryCount] = useState(0);

  const eventSourceRef = useRef<EventSource | null>(null);
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isManualDisconnectRef = useRef(false);

  // 计算指数退避延迟
  const calculateRetryDelay = useCallback(
    (attempt: number): number => {
      const delay = initialRetryDelay * Math.pow(2, attempt);
      return Math.min(delay, MAX_RETRY_DELAY);
    },
    [initialRetryDelay]
  );

  // 连接 SSE
  const connect = useCallback(() => {
    if (eventSourceRef.current) {
      return;
    }

    isManualDisconnectRef.current = false;
    setState("connecting");

    try {
      // 构建 URL，支持断点续传
      const sseUrl = new URL(url);
      if (lastEventId) {
        sseUrl.searchParams.set("lastEventId", lastEventId);
      }

      const eventSource = new EventSource(sseUrl.toString());
      eventSourceRef.current = eventSource;

      // 监听所有 SSE 事件类型
      const eventTypes = [
        "model:stream:start",
        "model:stream:chunk",
        "model:stream:end",
        "model:stream:error",
        "state:change",
        "debate:round:start",
        "debate:round:end",
        "summary:complete",
        "health:check",
      ];

      eventTypes.forEach((eventType) => {
        eventSource.addEventListener(eventType, (event: MessageEvent) => {
          try {
            const payload: SSEPayload = {
              event: eventType as any,
              id: event.lastEventId || "",
              data: JSON.parse(event.data),
            };

            // 更新 lastEventId
            if (event.lastEventId) {
              setLastEventId(event.lastEventId);
            }

            // 重置重试计数
            setRetryCount(0);

            // 触发回调
            onMessage?.(payload);
          } catch (error) {
            console.error("Failed to parse SSE message:", error);
            onError?.(error as Error);
          }
        });
      });

      // 连接打开
      eventSource.onopen = () => {
        setState("connected");
        setRetryCount(0);
      };

      // 连接错误
      eventSource.onerror = (error) => {
        console.error("SSE connection error:", error);

        // 关闭当前连接
        eventSource.close();
        eventSourceRef.current = null;

        // 如果是手动断开，不重连
        if (isManualDisconnectRef.current) {
          setState("disconnected");
          return;
        }

        // 检查是否超过最大重试次数
        if (retryCount >= maxRetries) {
          setState("error");
          onError?.(
            new Error(
              `SSE connection failed after ${maxRetries} retries`
            )
          );
          return;
        }

        // 自动重连（指数退避）
        setState("reconnecting");
        const delay = calculateRetryDelay(retryCount);

        retryTimeoutRef.current = setTimeout(() => {
          setRetryCount((prev) => prev + 1);
          connect();
        }, delay);
      };
    } catch (error) {
      setState("error");
      onError?.(error as Error);
    }
  }, [
    url,
    lastEventId,
    retryCount,
    maxRetries,
    calculateRetryDelay,
    onMessage,
    onError,
  ]);

  // 断开连接
  const disconnect = useCallback(() => {
    isManualDisconnectRef.current = true;

    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    setState("disconnected");
    setRetryCount(0);
  }, []);

  // 重新连接
  const reconnect = useCallback(() => {
    disconnect();
    setRetryCount(0);
    setTimeout(() => connect(), 100);
  }, [disconnect, connect]);

  // 自动连接/断开
  useEffect(() => {
    if (enabled) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [enabled, url]);

  return {
    state,
    lastEventId,
    retryCount,
    connect,
    disconnect,
    reconnect,
  };
}
