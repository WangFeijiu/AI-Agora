/**
 * Frontend Type Definitions
 * 导入并扩展 contracts 中的类型定义
 */

// 导入协议类型
export type {
  SystemState,
  StateTransition,
  StateSnapshot
} from '../../../contracts/types/StateEnum';

export type {
  EventType,
  BaseEvent,
  ModelStreamEvent,
  ModelStreamErrorEvent,
  ExpandRequestEvent,
  DebateTriggerEvent,
  StateChangeEvent,
  SystemEvent
} from '../../../contracts/types/EventTypes';

// 导入扩容相关类型
export type {
  ModelHealthStatus,
  ExpandStatus,
  SelectableModel,
  ExpandConfig,
  ExpandResult,
  ExpandRequestPayload,
  ExpandConfirmPayload,
  ModelSelectorProps,
  MagicButtonProps,
  UseExpandReturn
} from './expansion';

// 导入分析相关类型
export type {
  AnalysisReport,
  ConsensusPoint,
  ConflictPoint,
  ConflictPosition,
  RiskWarning,
  Recommendation,
  ExportFormat,
  ExportStatus,
  ExportConfig,
  DrawerState,
  AnalysisDrawerProps,
  AnalysisReportProps,
  ExportButtonProps
} from './analysis';

// 导入辩论相关类型
export type {
  Rebuttal,
  DebateRound,
  DebateRequest,
  DebateRoundStartPayload,
  DebateModelStartPayload,
  DebateModelChunkPayload,
  DebateModelEndPayload,
  DebateRoundEndPayload,
  DebateCompletePayload,
  DebateErrorPayload,
  RoundTableRequest,
  PresetRole,
  RoundTableRoleParam,
  ModelRoleAssignment,
  MultiRoundTableRequest,
  FactionPreset,
  ModelFactionAssignment,
  FactionDebateRequest,
} from './debate';

export { DebateEventType } from './debate';

/**
 * 模型信息
 */
export interface ModelInfo {
  id: string;
  name: string;
  vendor: string;
  logo?: string;
  themeColor: string;
}

/**
 * 模型输出内容
 */
export interface ModelOutput {
  modelId: string;
  content: string;
  tokenCount: number;
  latency: number;
  isComplete: boolean;
  timestamp: number;
}

/**
 * 布局列数
 */
export type GridColumns = 1 | 2 | 3 | 4;

/**
 * 主题模式
 */
export type ThemeMode = 'light' | 'dark';
