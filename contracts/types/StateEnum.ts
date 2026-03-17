/**
 * 系统状态枚举
 * 定义了整个系统的所有可能状态
 */
export enum SystemState {
  /** 初始状态，等待用户输入 */
  IDLE = "idle",

  /** 单模型生成中 */
  SINGLE_GENERATING = "single_gen",

  /** 多模型并发生成中 */
  MULTI_GENERATING = "multi_gen",

  /** 辩论阶段 */
  DEBATING = "debating",

  /** Meta-Model 汇总中 */
  SUMMARIZING = "summarizing",

  /** 流程结束 */
  COMPLETED = "completed",

  /** 错误状态 */
  ERROR = "error"
}

/**
 * 状态转换事件
 */
export interface StateTransition {
  from: SystemState;
  to: SystemState;
  timestamp: number;
  trigger: string; // 触发原因
  sessionId: string;
}

/**
 * 状态快照（用于断点恢复）
 */
export interface StateSnapshot {
  sessionId: string;
  currentState: SystemState;
  stateHistory: StateTransition[];
  timestamp: number;
  context: Record<string, any>; // 状态上下文数据
}
