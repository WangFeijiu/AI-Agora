/**
 * SSE 相关类型定义
 * 基于 contracts/schemas/SSE.schema.json
 */

/**
 * SSE 事件类型
 */
export type SSEEventType =
  | "model:stream:start"
  | "model:stream:chunk"
  | "model:stream:end"
  | "model:stream:error"
  | "state:change"
  | "debate:round:start"
  | "debate:round:end"
  | "summary:complete"
  | "health:check";

/**
 * SSE Payload 数据结构
 */
export interface SSEPayloadData {
  modelId?: string;
  chunk?: string;
  tokenCount?: number;
  isComplete?: boolean;
  from?: string;
  to?: string;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * SSE Payload 结构
 */
export interface SSEPayload {
  event: SSEEventType;
  id: string;
  data: SSEPayloadData;
  retry?: number;
}

/**
 * SSE 连接状态
 */
export enum SSEConnectionState {
  IDLE = "idle",
  CONNECTING = "connecting",
  CONNECTED = "connected",
  RECONNECTING = "reconnecting",
  DISCONNECTED = "disconnected",
  ERROR = "error",
}

/**
 * SSE 连接配置
 */
export interface SSEConfig {
  url: string;
  maxRetries?: number;
  retryDelay?: number;
  lastEventId?: string;
  onMessage?: (payload: SSEPayload) => void;
  onError?: (error: Error) => void;
  onStateChange?: (state: SSEConnectionState) => void;
}
