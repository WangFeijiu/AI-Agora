/**
 * Admin Module - Frontend Components
 * 后台管理系统前端组件导出
 */

export { ModelConfigPanel } from './ModelConfigPanel';
export { PromptEditor } from './PromptEditor';
export { RoutingConfig } from './RoutingConfig';

// Type definitions
export interface ModelConfig {
  model_id: string;
  masked_key: string;
  created_at: string;
  updated_at: string;
  metadata: Record<string, any>;
}

export interface HealthStatus {
  model_id: string;
  status: 'healthy' | 'degraded' | 'unavailable' | 'unknown';
  latency_ms?: number;
  error?: string;
  checked_at: string;
}

export interface PromptTemplate {
  template_id: string;
  name: string;
  content: string;
  category: 'debate' | 'summary' | 'custom';
  description: string;
  variables: string[];
  created_at: string;
  updated_at: string;
  version: number;
}

export interface TemplateVersion {
  version: number;
  content: string;
  created_at: string;
  created_by: string;
  change_note: string;
}

export interface RoleConfig {
  model_id: string;
  role: 'generator' | 'summarizer' | 'both';
  priority: number;
  enabled: boolean;
  metadata: Record<string, any>;
}

export interface RoutingStrategy {
  generators: string[];
  summarizers: string[];
  primary_summarizer: string | null;
  total_models: number;
  enabled_models: number;
}
