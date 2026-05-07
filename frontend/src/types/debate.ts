/**
 * 辩论模块的类型定义
 */

/**
 * 单个反驳/辩论发言的数据结构
 */
export interface Rebuttal {
  id: string;
  modelId: string;
  targetModelId: string | null;
  content: string;
  quotedText: string | null;
  timestamp: string;
  isComplete?: boolean;
  // 圆桌辩论专用字段
  icon?: string;
  color?: string;
}

/**
 * 单轮辩论的数据结构
 */
export interface DebateRound {
  roundNumber: number;
  rebuttals: Rebuttal[];
  timestamp: string;
}

/**
 * 辩论 SSE 事件类型枚举
 */
export enum DebateEventType {
  DEBATE_ROUND_START = "debate:round:start",
  DEBATE_MODEL_START = "debate:model:start",
  DEBATE_MODEL_CHUNK = "debate:model:chunk",
  DEBATE_MODEL_END = "debate:model:end",
  DEBATE_ROUND_END = "debate:round:end",
  DEBATE_COMPLETE = "debate:complete",
  DEBATE_ERROR = "debate:error"
}

/**
 * 辩论轮次开始事件的 Payload
 */
export interface DebateRoundStartPayload {
  roundNumber: number;
  timestamp: string;
}

/**
 * 辩论模型开始事件的 Payload
 */
export interface DebateModelStartPayload {
  rebuttalId: string;
  modelId: string;
  targetModelId: string | null;
  roundNumber?: number;
  timestamp: string;
  // 圆桌辩论专用字段
  role?: string;
  color?: string;
  icon?: string;
}

/**
 * 辩论模型流式块事件的 Payload
 */
export interface DebateModelChunkPayload {
  rebuttalId: string;
  modelId: string;
  chunk: string;
  timestamp: string;
}

/**
 * 辩论模型结束事件的 Payload
 */
export interface DebateModelEndPayload {
  rebuttalId: string;
  modelId: string;
  roundNumber: number;
  content: string;
  timestamp: string;
}

/**
 * 辩论轮次结束事件的 Payload
 */
export interface DebateRoundEndPayload {
  roundNumber: number;
  timestamp: string;
}

/**
 * 辩论完成事件的 Payload
 */
export interface DebateCompletePayload {
  totalRounds: number;
  timestamp: string;
}

/**
 * 辩论错误事件的 Payload
 */
export interface DebateErrorPayload {
  error: string;
  modelId?: string;
  timestamp: string;
}

/**
 * 辩论请求的数据结构
 */
export interface DebateRequest {
  mode?: "sequential" | "concurrent" | "round_table";
  maxRounds?: number;
}

/**
 * 圆桌辩论请求的数据结构
 */
export interface RoundTableRequest {
  modelId: string;
  maxRounds?: number;
  roles?: RoundTableRoleParam[];
}

/**
 * 预设角色
 */
export interface PresetRole {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
}

/**
 * 圆桌角色参数（发送给后端）
 */
export interface RoundTableRoleParam {
  id?: string;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
}

export interface ModelRoleAssignment {
  modelId: string;
  role: RoundTableRoleParam;
}

export interface MultiRoundTableRequest {
  assignments: ModelRoleAssignment[];
  maxRounds: number;
}

/**
 * 阵营预设
 */
export interface FactionPreset {
  id: string;
  name: string;
  icon: string;
  color: string;
  description?: string;
}

export interface ModelFactionAssignment {
  modelId: string;
  faction: FactionPreset;
}

export interface FactionDebateRequest {
  assignments: ModelFactionAssignment[];
  maxRounds: number;
}
