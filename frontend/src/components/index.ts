/**
 * Frontend Components Index
 * 统一导出所有组件
 */

// Epic 3.1: 模型矩阵布局
export { GridLayout, useAutoColumns } from './GridLayout';
export { ModelCard } from './ModelCard';

// Epic 3.3: 辩论时间轴
export { DebateTimeline } from './DebateTimeline';
export { RebuttalCard } from './RebuttalCard';
export { DebateControls } from './DebateControls';
export type { DebateRound, RebuttalData } from './DebateTimeline';
export type { DebateMode } from './DebateControls';
export { RoundTableAnimation } from './RoundTableAnimation';

// Epic 3.4: 动态扩容
export { MagicButton } from './MagicButton';
export { ModelSelector } from './ModelSelector';
export { ExpandFeature } from './ExpandFeature';

// Epic 3.5: 分析面板
export { AnalysisDrawer } from './AnalysisDrawer';
export { AnalysisReport } from './AnalysisReport';
export { ExportButton } from './ExportButton';

// 从统一类型文件导出
export type {
  SelectableModel,
  ModelHealthStatus,
  ModelSelectorProps,
  MagicButtonProps
} from '../types/expansion';

export type {
  AnalysisReport as AnalysisReportType,
  ConsensusPoint,
  ConflictPoint,
  RiskWarning,
  Recommendation,
  ExportFormat,
  AnalysisDrawerProps,
  AnalysisReportProps,
  ExportButtonProps
} from '../types/analysis';
