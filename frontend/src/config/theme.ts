/**
 * 主题配置系统
 * 为每个模型分配唯一主题色，支持深色/浅色模式
 */

import { ThemeMode, ModelInfo } from '../types';

/**
 * 模型主题色配置
 */
export const MODEL_THEMES: Record<string, { light: string; dark: string }> = {
  // OpenAI 系列 - 绿色
  'gpt-4': { light: '#10a37f', dark: '#1a7f64' },
  'gpt-4-turbo': { light: '#10a37f', dark: '#1a7f64' },
  'gpt-3.5-turbo': { light: '#10a37f', dark: '#1a7f64' },

  // Anthropic 系列 - 橙色
  'claude-3-opus': { light: '#d97706', dark: '#b45309' },
  'claude-3-sonnet': { light: '#d97706', dark: '#b45309' },
  'claude-3-haiku': { light: '#d97706', dark: '#b45309' },

  // Google 系列 - 蓝色
  'gemini-pro': { light: '#4285f4', dark: '#1967d2' },
  'gemini-ultra': { light: '#4285f4', dark: '#1967d2' },

  // Meta 系列 - 紫色
  'llama-2': { light: '#8b5cf6', dark: '#7c3aed' },
  'llama-3': { light: '#8b5cf6', dark: '#7c3aed' },

  // Mistral 系列 - 红色
  'mistral-large': { light: '#ef4444', dark: '#dc2626' },
  'mistral-medium': { light: '#ef4444', dark: '#dc2626' },

  // 默认主题 - 灰色
  'default': { light: '#6b7280', dark: '#4b5563' }
};

/**
 * 获取模型主题色
 */
export const getModelThemeColor = (modelId: string, mode: ThemeMode = 'light'): string => {
  const theme = MODEL_THEMES[modelId] || MODEL_THEMES['default'];
  return theme[mode];
};

/**
 * 预定义模型信息
 */
export const PREDEFINED_MODELS: Record<string, ModelInfo> = {
  'gpt-4': {
    id: 'gpt-4',
    name: 'GPT-4',
    vendor: 'OpenAI',
    themeColor: MODEL_THEMES['gpt-4'].light
  },
  'claude-3-opus': {
    id: 'claude-3-opus',
    name: 'Claude 3 Opus',
    vendor: 'Anthropic',
    themeColor: MODEL_THEMES['claude-3-opus'].light
  },
  'gemini-pro': {
    id: 'gemini-pro',
    name: 'Gemini Pro',
    vendor: 'Google',
    themeColor: MODEL_THEMES['gemini-pro'].light
  }
};

/**
 * 根据模型 ID 获取模型信息
 */
export const getModelInfo = (modelId: string, mode: ThemeMode = 'light'): ModelInfo => {
  const predefined = PREDEFINED_MODELS[modelId];

  if (predefined) {
    return {
      ...predefined,
      themeColor: getModelThemeColor(modelId, mode)
    };
  }

  // 未知模型，返回默认配置
  return {
    id: modelId,
    name: modelId,
    vendor: 'Unknown',
    themeColor: getModelThemeColor('default', mode)
  };
};
