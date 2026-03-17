/**
 * Meta-Analysis Panel 类型定义
 * 用于汇总报告的展示与导出
 */

/**
 * 分析报告结构
 */
export interface AnalysisReport {
  /** 会话 ID */
  sessionId: string;
  /** 生成时间戳 */
  timestamp: number;
  /** 原始问题 */
  question: string;
  /** 参与模型列表 */
  models: string[];
  /** 共识点 */
  consensus: ConsensusPoint[];
  /** 冲突点 */
  conflicts: ConflictPoint[];
  /** 风险提示 */
  risks: RiskWarning[];
  /** 推荐方案 */
  recommendations: Recommendation[];
  /** 原始 Markdown 内容 */
  rawMarkdown: string;
}

/**
 * 共识点
 */
export interface ConsensusPoint {
  id: string;
  title: string;
  description: string;
  supportingModels: string[];
  confidence: 'high' | 'medium' | 'low';
}

/**
 * 冲突点
 */
export interface ConflictPoint {
  id: string;
  title: string;
  description: string;
  positions: ConflictPosition[];
  severity: 'critical' | 'major' | 'minor';
}

/**
 * 冲突立场
 */
export interface ConflictPosition {
  modelId: string;
  stance: string;
  reasoning: string;
}

/**
 * 风险提示
 */
export interface RiskWarning {
  id: string;
  level: 'high' | 'medium' | 'low';
  category: string;
  description: string;
  mitigation?: string;
}

/**
 * 推荐方案
 */
export interface Recommendation {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  rationale: string;
  tradeoffs?: string;
}

/**
 * 导出格式
 */
export type ExportFormat = 'pdf' | 'markdown' | 'clipboard';

/**
 * 导出状态
 */
export type ExportStatus = 'idle' | 'exporting' | 'success' | 'error';

/**
 * 导出配置
 */
export interface ExportConfig {
  format: ExportFormat;
  filename?: string;
  includeMetadata?: boolean;
  includeTimestamp?: boolean;
}

/**
 * 抽屉面板状态
 */
export interface DrawerState {
  isOpen: boolean;
  width: number;
  isFullscreen: boolean;
}

/**
 * AnalysisDrawer 组件 Props
 */
export interface AnalysisDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  report: AnalysisReport | null;
  themeMode?: 'light' | 'dark';
}

/**
 * AnalysisReport 组件 Props
 */
export interface AnalysisReportProps {
  report: AnalysisReport;
  themeMode?: 'light' | 'dark';
}

/**
 * ExportButton 组件 Props
 */
export interface ExportButtonProps {
  report: AnalysisReport;
  format: ExportFormat;
  onExportStart?: () => void;
  onExportComplete?: () => void;
  onExportError?: (error: Error) => void;
  disabled?: boolean;
  className?: string;
}
