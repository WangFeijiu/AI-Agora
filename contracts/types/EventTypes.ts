/**
 * 统一事件协议
 * 定义了系统中所有事件类型
 */
export enum EventType {
  // ========== 流式输出事件 ==========
  /** 模型开始流式输出 */
  MODEL_STREAM_START = "model:stream:start",

  /** 模型流式输出数据块 */
  MODEL_STREAM_CHUNK = "model:stream:chunk",

  /** 模型流式输出结束 */
  MODEL_STREAM_END = "model:stream:end",

  /** 模型流式输出错误 */
  MODEL_STREAM_ERROR = "model:stream:error",

  // ========== 扩容事件 ==========
  /** 用户请求扩容 */
  EXPAND_REQUEST = "expand:request",

  /** 扩容确认 */
  EXPAND_CONFIRM = "expand:confirm",

  // ========== 辩论事件 ==========
  /** 触发辩论 */
  DEBATE_TRIGGER = "debate:trigger",

  /** 辩论轮次开始 */
  DEBATE_ROUND_START = "debate:round:start",

  /** 辩论轮次结束 */
  DEBATE_ROUND_END = "debate:round:end",

  /** 停止辩论 */
  DEBATE_STOP = "debate:stop",

  // ========== 汇总事件 ==========
  /** 请求汇总 */
  SUMMARY_REQUEST = "summary:request",

  /** 汇总完成 */
  SUMMARY_COMPLETE = "summary:complete",

  // ========== 人工干预 ==========
  /** 用户中断 */
  USER_INTERRUPT = "user:interrupt",

  // ========== 系统事件 ==========
  /** 状态变更 */
  STATE_CHANGE = "state:change",

  /** 健康检查 */
  HEALTH_CHECK = "health:check"
}

/**
 * 基础事件接口
 */
export interface BaseEvent {
  type: EventType;
  timestamp: number;
  sessionId: string;
}

/**
 * 模型流式输出事件
 */
export interface ModelStreamEvent extends BaseEvent {
  type: EventType.MODEL_STREAM_START | EventType.MODEL_STREAM_CHUNK | EventType.MODEL_STREAM_END;
  modelId: string;
  data: {
    chunk?: string;
    tokenCount?: number;
    isComplete: boolean;
  };
  metadata: {
    latency?: number;
    retryCount?: number;
  };
}

/**
 * 模型流式输出错误事件
 */
export interface ModelStreamErrorEvent extends BaseEvent {
  type: EventType.MODEL_STREAM_ERROR;
  modelId: string;
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * 扩容请求事件
 */
export interface ExpandRequestEvent extends BaseEvent {
  type: EventType.EXPAND_REQUEST;
  modelIds: string[];
}

/**
 * 辩论触发事件
 */
export interface DebateTriggerEvent extends BaseEvent {
  type: EventType.DEBATE_TRIGGER;
  mode: "sequential" | "concurrent";
}

/**
 * 状态变更事件
 */
export interface StateChangeEvent extends BaseEvent {
  type: EventType.STATE_CHANGE;
  from: string;
  to: string;
}

/**
 * 联合事件类型
 */
export type SystemEvent =
  | ModelStreamEvent
  | ModelStreamErrorEvent
  | ExpandRequestEvent
  | DebateTriggerEvent
  | StateChangeEvent
  | BaseEvent;
