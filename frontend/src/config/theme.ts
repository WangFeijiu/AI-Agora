/**
 * 主题配置系统
 * 为每个模型分配唯一主题色，支持深色/浅色模式
 */

import { ThemeMode, ModelInfo } from '../types';

/**
 * 模型主题色配置
 */
export const MODEL_THEMES: Record<string, { light: string; dark: string }> = {
  // 智谱AI 系列 - 红色
  'glm-4-flash': { light: '#ef4444', dark: '#dc2626' },
  'glm-5.1': { light: '#ef4444', dark: '#dc2626' },

  // MiniMax 系列 - 蓝色
  'MiniMax-M2.5-highspeed': { light: '#3b82f6', dark: '#2563eb' },

  // Kimi 系列 - 紫色
  'kimi-k2-thinking': { light: '#a855f7', dark: '#9333ea' },

  // OpenAI / 代理 系列 - 绿色
  'gpt-5.4': { light: '#10a37f', dark: '#1a7f64' },
  'gpt-4': { light: '#10a37f', dark: '#1a7f64' },
  'gpt-4-turbo': { light: '#10a37f', dark: '#1a7f64' },

  // Anthropic / 代理 系列 - 橙色
  'claude-opus-4-6': { light: '#d97706', dark: '#b45309' },
  'claude-opus-4-6-thinking': { light: '#f59e0b', dark: '#d97706' },
  'claude-sonnet-4-6': { light: '#f97316', dark: '#ea580c' },
  'claude-3-opus': { light: '#d97706', dark: '#b45309' },

  // Google 系列 - 蓝色
  'gemini-pro': { light: '#4285f4', dark: '#1967d2' },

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
  'glm-4-flash': {
    id: 'glm-4-flash',
    name: 'GLM-4-Flash',
    vendor: '智谱AI',
    themeColor: MODEL_THEMES['glm-4-flash'].light
  },
  'MiniMax-M2.5-highspeed': {
    id: 'MiniMax-M2.5-highspeed',
    name: 'MiniMax M2.5',
    vendor: 'MiniMax',
    themeColor: MODEL_THEMES['MiniMax-M2.5-highspeed'].light
  },
  'kimi-k2-thinking': {
    id: 'kimi-k2-thinking',
    name: 'Kimi K2 Thinking',
    vendor: 'Kimi',
    themeColor: MODEL_THEMES['kimi-k2-thinking'].light
  },
  'claude-opus-4-6': {
    id: 'claude-opus-4-6',
    name: 'Claude Opus 4.6',
    vendor: 'Anthropic',
    themeColor: MODEL_THEMES['claude-opus-4-6'].light
  },
  'claude-opus-4-6-thinking': {
    id: 'claude-opus-4-6-thinking',
    name: 'Claude Opus 4.6 Thinking',
    vendor: 'Anthropic',
    themeColor: MODEL_THEMES['claude-opus-4-6-thinking'].light
  },
  'claude-sonnet-4-6': {
    id: 'claude-sonnet-4-6',
    name: 'Claude Sonnet 4.6',
    vendor: 'Anthropic',
    themeColor: MODEL_THEMES['claude-sonnet-4-6'].light
  },
  'gpt-5.4': {
    id: 'gpt-5.4',
    name: 'GPT-5.4',
    vendor: 'OpenAI',
    themeColor: MODEL_THEMES['gpt-5.4'].light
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
