/**
 * Expansion Types - 扩容相关类型定义
 *
 * 定义动态扩容功能的所有类型接口
 * 基于 Epic 3.4 - 动态扩容交互
 */

/**
 * 模型健康状态
 */
export type ModelHealthStatus = 'healthy' | 'degraded' | 'unavailable';

/**
 * 扩容状态
 */
export type ExpandStatus = 'idle' | 'requesting' | 'confirmed' | 'error';

/**
 * 可选模型信息
 */
export interface SelectableModel {
  id: string;
  name: string;
  vendor: string;
  status: ModelHealthStatus;
  description?: string;
  latency?: number; // 延迟（毫秒）
}

/**
 * 扩容配置
 */
export interface ExpandConfig {
  sessionId: string;
  modelIds: string[];
  apiBaseUrl?: string;
}

/**
 * 扩容结果
 */
export interface ExpandResult {
  success: boolean;
  addedModelIds: string[];
  error?: string;
  timestamp?: number;
}

/**
 * 扩容请求 Payload
 */
export interface ExpandRequestPayload {
  modelIds: string[];
  timestamp: number;
}

/**
 * 扩容确认 Payload
 */
export interface ExpandConfirmPayload {
  addedModelIds: string[];
  timestamp: number;
  message?: string;
}

/**
 * 模型选择器 Props
 */
export interface ModelSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedModelIds: string[]) => void;
  availableModels: SelectableModel[];
  excludedModelIds?: string[];
  themeMode?: 'light' | 'dark';
  maxSelection?: number;
}

/**
 * 魔法按钮 Props
 */
export interface MagicButtonProps {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  themeMode?: 'light' | 'dark';
}

/**
 * useExpand Hook 返回值
 */
export interface UseExpandReturn {
  // 状态
  status: ExpandStatus;
  isExpanding: boolean;
  error: string | null;

  // 方法
  requestExpand: (modelIds: string[]) => Promise<ExpandResult>;
  reset: () => void;
}
