/**
 * Epic 3.2 流式渲染引擎 - 测试示例
 *
 * 此文件展示如何测试三个核心模块
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useSSE } from "../hooks/useSSE";
import { useStreamState } from "../stores/streamState";
import type { SSEPayload } from "../types/sse";

describe("Epic 3.2: 流式渲染引擎测试", () => {
  describe("useSSE Hook", () => {
    let mockEventSource: any;

    beforeEach(() => {
      // Mock EventSource
      mockEventSource = {
        addEventListener: vi.fn(),
        close: vi.fn(),
        onopen: null,
        onerror: null,
      };

      global.EventSource = vi.fn(() => mockEventSource) as any;
    });

    afterEach(() => {
      vi.clearAllMocks();
    });

    it("应该成功建立 SSE 连接", () => {
      const { result } = renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
        })
      );

      expect(result.current.state).toBe("connecting");
      expect(global.EventSource).toHaveBeenCalledWith(
        "http://localhost:8000/stream"
      );
    });

    it("应该在连接打开时更新状态", () => {
      const { result } = renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
        })
      );

      act(() => {
        mockEventSource.onopen();
      });

      expect(result.current.state).toBe("connected");
    });

    it("应该处理 SSE 消息", async () => {
      const onMessage = vi.fn();

      renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
          onMessage,
        })
      );

      const mockEvent = {
        lastEventId: "msg-001",
        data: JSON.stringify({
          modelId: "gpt-4",
          chunk: "Hello",
          tokenCount: 1,
        }),
      };

      act(() => {
        const listener = mockEventSource.addEventListener.mock.calls.find(
          (call: any) => call[0] === "model:stream:chunk"
        )[1];
        listener(mockEvent);
      });

      await waitFor(() => {
        expect(onMessage).toHaveBeenCalledWith({
          event: "model:stream:chunk",
          id: "msg-001",
          data: {
            modelId: "gpt-4",
            chunk: "Hello",
            tokenCount: 1,
          },
        });
      });
    });

    it("应该支持断点续传（Last-Event-ID）", () => {
      renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
          lastEventId: "msg-100",
        })
      );

      expect(global.EventSource).toHaveBeenCalledWith(
        expect.stringContaining("lastEventId=msg-100")
      );
    });

    it("应该在错误时自动重连", async () => {
      vi.useFakeTimers();

      const { result } = renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
          maxRetries: 3,
          initialRetryDelay: 1000,
        })
      );

      act(() => {
        mockEventSource.onerror(new Error("Connection failed"));
      });

      expect(result.current.state).toBe("reconnecting");

      act(() => {
        vi.advanceTimersByTime(1000);
      });

      await waitFor(() => {
        expect(result.current.retryCount).toBe(1);
      });

      vi.useRealTimers();
    });

    it("应该在超过最大重试次数后停止重连", async () => {
      vi.useFakeTimers();

      const onError = vi.fn();

      const { result } = renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
          maxRetries: 2,
          initialRetryDelay: 1000,
          onError,
        })
      );

      // 模拟 3 次失败
      for (let i = 0; i < 3; i++) {
        act(() => {
          mockEventSource.onerror(new Error("Connection failed"));
        });

        act(() => {
          vi.advanceTimersByTime(1000 * Math.pow(2, i));
        });
      }

      await waitFor(() => {
        expect(result.current.state).toBe("error");
        expect(onError).toHaveBeenCalled();
      });

      vi.useRealTimers();
    });

    it("应该支持手动断开连接", () => {
      const { result } = renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
        })
      );

      act(() => {
        result.current.disconnect();
      });

      expect(mockEventSource.close).toHaveBeenCalled();
      expect(result.current.state).toBe("disconnected");
    });

    it("应该支持手动重连", () => {
      const { result } = renderHook(() =>
        useSSE({
          url: "http://localhost:8000/stream",
          enabled: true,
        })
      );

      act(() => {
        result.current.reconnect();
      });

      expect(mockEventSource.close).toHaveBeenCalled();
      expect(result.current.retryCount).toBe(0);
    });
  });

  describe("StreamState Store", () => {
    beforeEach(() => {
      // 重置 Store
      useStreamState.getState().clearAllStates();
    });

    it("应该初始化为 idle 状态", () => {
      const { systemState, modelStates } = useStreamState.getState();

      expect(systemState).toBe("idle");
      expect(modelStates.size).toBe(0);
    });

    it("应该处理 model:stream:start 事件", () => {
      const payload: SSEPayload = {
        event: "model:stream:start",
        id: "msg-001",
        data: {
          modelId: "gpt-4",
        },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(payload);
      });

      const modelState = useStreamState.getState().getModelState("gpt-4");

      expect(modelState).toBeDefined();
      expect(modelState?.isStreaming).toBe(true);
      expect(modelState?.isComplete).toBe(false);
    });

    it("应该处理 model:stream:chunk 事件", () => {
      const startPayload: SSEPayload = {
        event: "model:stream:start",
        id: "msg-001",
        data: { modelId: "gpt-4" },
      };

      const chunkPayload: SSEPayload = {
        event: "model:stream:chunk",
        id: "msg-002",
        data: {
          modelId: "gpt-4",
          chunk: "Hello",
          tokenCount: 1,
        },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(startPayload);
        useStreamState.getState().handleSSEMessage(chunkPayload);
      });

      const modelState = useStreamState.getState().getModelState("gpt-4");

      expect(modelState?.content).toBe("Hello");
      expect(modelState?.tokenCount).toBe(1);
    });

    it("应该处理 model:stream:end 事件", () => {
      const startPayload: SSEPayload = {
        event: "model:stream:start",
        id: "msg-001",
        data: { modelId: "gpt-4" },
      };

      const endPayload: SSEPayload = {
        event: "model:stream:end",
        id: "msg-002",
        data: { modelId: "gpt-4" },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(startPayload);
        useStreamState.getState().handleSSEMessage(endPayload);
      });

      const modelState = useStreamState.getState().getModelState("gpt-4");

      expect(modelState?.isStreaming).toBe(false);
      expect(modelState?.isComplete).toBe(true);
      expect(modelState?.latency).toBeGreaterThan(0);
    });

    it("应该处理 model:stream:error 事件", () => {
      const errorPayload: SSEPayload = {
        event: "model:stream:error",
        id: "msg-001",
        data: {
          modelId: "gpt-4",
          error: {
            code: "TIMEOUT",
            message: "Request timeout",
          },
        },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(errorPayload);
      });

      const modelState = useStreamState.getState().getModelState("gpt-4");

      expect(modelState?.error).toBe("Request timeout");
      expect(modelState?.isStreaming).toBe(false);
    });

    it("应该处理 state:change 事件", () => {
      const payload: SSEPayload = {
        event: "state:change",
        id: "msg-001",
        data: {
          from: "idle",
          to: "multi_gen",
        },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(payload);
      });

      expect(useStreamState.getState().systemState).toBe("multi_gen");
    });

    it("应该支持同时管理多个模型", () => {
      const models = ["gpt-4", "claude-3", "gemini-pro"];

      models.forEach((modelId, index) => {
        const payload: SSEPayload = {
          event: "model:stream:start",
          id: `msg-${index}`,
          data: { modelId },
        };

        act(() => {
          useStreamState.getState().handleSSEMessage(payload);
        });
      });

      const allModels = useStreamState.getState().getAllModelStates();
      expect(allModels.length).toBe(3);

      const streamingModels = useStreamState.getState().getStreamingModels();
      expect(streamingModels.length).toBe(3);
    });

    it("应该正确计算延迟", () => {
      vi.useFakeTimers();
      const startTime = Date.now();

      const startPayload: SSEPayload = {
        event: "model:stream:start",
        id: "msg-001",
        data: { modelId: "gpt-4" },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(startPayload);
      });

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      const endPayload: SSEPayload = {
        event: "model:stream:end",
        id: "msg-002",
        data: { modelId: "gpt-4" },
      };

      act(() => {
        useStreamState.getState().handleSSEMessage(endPayload);
      });

      const modelState = useStreamState.getState().getModelState("gpt-4");
      expect(modelState?.latency).toBeGreaterThanOrEqual(5000);

      vi.useRealTimers();
    });
  });
});
