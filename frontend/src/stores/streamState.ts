/**
 * StreamState Store - 流状态同步器
 *
 * 功能：
 * - 使用 Zustand 管理流状态
 * - 监听 STREAM_START / CHUNK / END 事件
 * - 同步更新所有模型的状态
 * - 支持同时渲染 10 个模型的流
 *
 * 基于 contracts/schemas/SSE.schema.json
 */

import { create } from "zustand";
import { devtools } from "zustand/middleware";
import type { SSEPayload } from "../types/sse";

/**
 * 单个模型的流状态
 */
export interface ModelStreamState {
  modelId: string;
  content: string;
  tokenCount: number;
  isStreaming: boolean;
  isComplete: boolean;
  error: string | null;
  startTime: number | null;
  endTime: number | null;
  latency: number | null;
}

/**
 * 系统状态
 */
export type SystemState =
  | "idle"
  | "single_gen"
  | "multi_gen"
  | "debating"
  | "summarizing"
  | "completed"
  | "error";

/**
 * 流状态 Store
 */
export interface StreamStateStore {
  // 状态
  systemState: SystemState;
  modelStates: Map<string, ModelStreamState>;
  sessionId: string | null;

  // Actions
  setSystemState: (state: SystemState) => void;
  setSessionId: (sessionId: string) => void;

  // 模型流管理
  startModelStream: (modelId: string) => void;
  appendModelChunk: (modelId: string, chunk: string, tokenCount?: number) => void;
  endModelStream: (modelId: string) => void;
  setModelError: (modelId: string, error: string) => void;

  // SSE 事件处理
  handleSSEMessage: (payload: SSEPayload) => void;

  // 工具方法
  getModelState: (modelId: string) => ModelStreamState | undefined;
  getAllModelStates: () => ModelStreamState[];
  getStreamingModels: () => ModelStreamState[];
  getCompletedModels: () => ModelStreamState[];
  clearAllStates: () => void;
  resetModel: (modelId: string) => void;
}

/**
 * 创建初始模型状态
 */
const createInitialModelState = (modelId: string): ModelStreamState => ({
  modelId,
  content: "",
  tokenCount: 0,
  isStreaming: false,
  isComplete: false,
  error: null,
  startTime: null,
  endTime: null,
  latency: null,
});

/**
 * 创建 StreamState Store
 */
export const useStreamState = create<StreamStateStore>()(
  devtools(
    (set, get) => ({
      // 初始状态
      systemState: "idle",
      modelStates: new Map(),
      sessionId: null,

      // 设置系统状态
      setSystemState: (state) => {
        set({ systemState: state });
      },

      // 设置会话 ID
      setSessionId: (sessionId) => {
        set({ sessionId });
      },

      // 开始模型流
      startModelStream: (modelId) => {
        set((state) => {
          const newModelStates = new Map(state.modelStates);
          const existingState = newModelStates.get(modelId);

          newModelStates.set(modelId, {
            ...(existingState || createInitialModelState(modelId)),
            isStreaming: true,
            isComplete: false,
            error: null,
            startTime: Date.now(),
            endTime: null,
          });

          return { modelStates: newModelStates };
        });
      },

      // 追加模型内容块
      appendModelChunk: (modelId, chunk, tokenCount) => {
        set((state) => {
          const newModelStates = new Map(state.modelStates);
          const existingState =
            newModelStates.get(modelId) || createInitialModelState(modelId);

          newModelStates.set(modelId, {
            ...existingState,
            content: existingState.content + chunk,
            tokenCount: tokenCount ?? existingState.tokenCount + 1,
            isStreaming: true,
          });

          return { modelStates: newModelStates };
        });
      },

      // 结束模型流
      endModelStream: (modelId) => {
        set((state) => {
          const newModelStates = new Map(state.modelStates);
          const existingState = newModelStates.get(modelId);

          if (existingState) {
            const endTime = Date.now();
            const latency = existingState.startTime
              ? endTime - existingState.startTime
              : null;

            newModelStates.set(modelId, {
              ...existingState,
              isStreaming: false,
              isComplete: true,
              endTime,
              latency,
            });
          }

          return { modelStates: newModelStates };
        });
      },

      // 设置模型错误
      setModelError: (modelId, error) => {
        set((state) => {
          const newModelStates = new Map(state.modelStates);
          const existingState =
            newModelStates.get(modelId) || createInitialModelState(modelId);

          newModelStates.set(modelId, {
            ...existingState,
            isStreaming: false,
            isComplete: false,
            error,
            endTime: Date.now(),
          });

          return { modelStates: newModelStates };
        });
      },

      // 处理 SSE 消息
      handleSSEMessage: (payload) => {
        const { event, data } = payload;

        switch (event) {
          case "model:stream:start":
            if (data.modelId) {
              get().startModelStream(data.modelId);
            }
            break;

          case "model:stream:chunk":
            if (data.modelId && data.chunk) {
              get().appendModelChunk(
                data.modelId,
                data.chunk,
                data.tokenCount
              );
            }
            break;

          case "model:stream:end":
            if (data.modelId) {
              get().endModelStream(data.modelId);
            }
            break;

          case "model:stream:error":
            if (data.modelId && data.error) {
              get().setModelError(data.modelId, data.error.message);
            }
            break;

          case "state:change":
            if (data.to) {
              get().setSystemState(data.to as SystemState);
            }
            break;

          case "debate:round:start":
            get().setSystemState("debating");
            break;

          case "debate:round:end":
            // 保持 debating 状态，等待下一轮或汇总
            break;

          case "summary:complete":
            get().setSystemState("completed");
            break;

          default:
            break;
        }
      },

      // 获取单个模型状态
      getModelState: (modelId) => {
        return get().modelStates.get(modelId);
      },

      // 获取所有模型状态
      getAllModelStates: () => {
        return Array.from(get().modelStates.values());
      },

      // 获取正在流式输出的模型
      getStreamingModels: () => {
        return Array.from(get().modelStates.values()).filter(
          (state) => state.isStreaming
        );
      },

      // 获取已完成的模型
      getCompletedModels: () => {
        return Array.from(get().modelStates.values()).filter(
          (state) => state.isComplete
        );
      },

      // 清空所有状态
      clearAllStates: () => {
        set({
          systemState: "idle",
          modelStates: new Map(),
          sessionId: null,
        });
      },

      // 重置单个模型
      resetModel: (modelId) => {
        set((state) => {
          const newModelStates = new Map(state.modelStates);
          newModelStates.delete(modelId);
          return { modelStates: newModelStates };
        });
      },
    }),
    { name: "StreamState" }
  )
);

export default useStreamState;
