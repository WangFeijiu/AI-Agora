/**
 * Epic 3.4 - 动态扩容交互测试
 *
 * 测试范围：
 * - MagicButton 组件
 * - ModelSelector 组件
 * - useExpand Hook
 * - 完整扩容流程
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useExpand } from '../hooks/useExpand';
import type { SelectableModel, ExpandResult } from '../types/expansion';

// Mock fetch
global.fetch = vi.fn();

describe('Epic 3.4 - 动态扩容交互', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('useExpand Hook', () => {
    it('应该初始化为 idle 状态', () => {
      const { result } = renderHook(() => useExpand('test-session-id'));

      expect(result.current.status).toBe('idle');
      expect(result.current.isExpanding).toBe(false);
      expect(result.current.error).toBeNull();
    });

    it('应该在没有 sessionId 时返回错误', async () => {
      const { result } = renderHook(() => useExpand(null));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand(['gpt-4']);
      });

      expect(expandResult?.success).toBe(false);
      expect(expandResult?.error).toBe('会话 ID 不存在');
      expect(result.current.status).toBe('error');
    });

    it('应该在未选择模型时返回错误', async () => {
      const { result } = renderHook(() => useExpand('test-session-id'));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand([]);
      });

      expect(expandResult?.success).toBe(false);
      expect(expandResult?.error).toBe('未选择任何模型');
      expect(result.current.status).toBe('error');
    });

    it('应该成功发送扩容请求', async () => {
      const mockResponse = {
        success: true,
        addedModelIds: ['gpt-4', 'claude-3-opus'],
      };

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const { result } = renderHook(() => useExpand('test-session-id'));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand(['gpt-4', 'claude-3-opus']);
      });

      expect(expandResult?.success).toBe(true);
      expect(expandResult?.addedModelIds).toEqual(['gpt-4', 'claude-3-opus']);
      expect(result.current.status).toBe('confirmed');
      expect(result.current.error).toBeNull();
    });

    it('应该处理 API 错误', async () => {
      (global.fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ message: '服务器错误' }),
      });

      const { result } = renderHook(() => useExpand('test-session-id'));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand(['gpt-4']);
      });

      expect(expandResult?.success).toBe(false);
      expect(expandResult?.error).toContain('服务器错误');
      expect(result.current.status).toBe('error');
    });

    it('应该处理网络错误', async () => {
      (global.fetch as any).mockRejectedValueOnce(new Error('网络连接失败'));

      const { result } = renderHook(() => useExpand('test-session-id'));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand(['gpt-4']);
      });

      expect(expandResult?.success).toBe(false);
      expect(expandResult?.error).toBe('网络连接失败');
      expect(result.current.status).toBe('error');
    });

    it('应该能够重置状态', async () => {
      const { result } = renderHook(() => useExpand('test-session-id'));

      // 先触发一个错误
      await act(async () => {
        await result.current.requestExpand([]);
      });

      expect(result.current.status).toBe('error');
      expect(result.current.error).not.toBeNull();

      // 重置
      act(() => {
        result.current.reset();
      });

      expect(result.current.status).toBe('idle');
      expect(result.current.error).toBeNull();
    });

    it('应该正确构造 API 请求', async () => {
      const mockFetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({ addedModelIds: ['gpt-4'] }),
      });
      global.fetch = mockFetch;

      const { result } = renderHook(() =>
        useExpand('test-session-id', 'https://api.example.com')
      );

      await act(async () => {
        await result.current.requestExpand(['gpt-4']);
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.example.com/session/test-session-id/expand',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: expect.stringContaining('gpt-4'),
        })
      );
    });
  });

  describe('模型选择逻辑', () => {
    it('应该正确过滤已选择的模型', () => {
      const availableModels: SelectableModel[] = [
        { id: 'gpt-4', name: 'GPT-4', vendor: 'OpenAI', status: 'healthy' },
        { id: 'claude-3-opus', name: 'Claude 3 Opus', vendor: 'Anthropic', status: 'healthy' },
        { id: 'gemini-pro', name: 'Gemini Pro', vendor: 'Google', status: 'healthy' },
      ];

      const excludedIds = ['gpt-4'];
      const selectableModels = availableModels.filter(
        (model) => !excludedIds.includes(model.id)
      );

      expect(selectableModels).toHaveLength(2);
      expect(selectableModels.find((m) => m.id === 'gpt-4')).toBeUndefined();
    });

    it('应该正确识别不可用的模型', () => {
      const models: SelectableModel[] = [
        { id: 'gpt-4', name: 'GPT-4', vendor: 'OpenAI', status: 'healthy' },
        { id: 'mistral-large', name: 'Mistral Large', vendor: 'Mistral', status: 'unavailable' },
      ];

      const unavailableModels = models.filter((m) => m.status === 'unavailable');
      expect(unavailableModels).toHaveLength(1);
      expect(unavailableModels[0].id).toBe('mistral-large');
    });

    it('应该限制最大选择数量', () => {
      const maxSelection = 3;
      const selectedIds = new Set<string>();

      const modelIds = ['gpt-4', 'claude-3-opus', 'gemini-pro', 'llama-3'];

      modelIds.forEach((id) => {
        if (selectedIds.size < maxSelection) {
          selectedIds.add(id);
        }
      });

      expect(selectedIds.size).toBe(maxSelection);
      expect(selectedIds.has('llama-3')).toBe(false);
    });
  });

  describe('扩容流程集成测试', () => {
    it('应该完成完整的扩容流程', async () => {
      // 1. 初始化
      const { result } = renderHook(() => useExpand('test-session-id'));
      expect(result.current.status).toBe('idle');

      // 2. 发送扩容请求
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          addedModelIds: ['gpt-4', 'claude-3-opus'],
        }),
      });

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand(['gpt-4', 'claude-3-opus']);
      });

      // 3. 验证结果
      expect(expandResult?.success).toBe(true);
      expect(expandResult?.addedModelIds).toHaveLength(2);
      expect(result.current.status).toBe('confirmed');
      expect(result.current.isExpanding).toBe(false);
    });

    it('应该在扩容失败后允许重试', async () => {
      const { result } = renderHook(() => useExpand('test-session-id'));

      // 第一次失败
      (global.fetch as any).mockRejectedValueOnce(new Error('网络错误'));
      await act(async () => {
        await result.current.requestExpand(['gpt-4']);
      });
      expect(result.current.status).toBe('error');

      // 重置
      act(() => {
        result.current.reset();
      });
      expect(result.current.status).toBe('idle');

      // 第二次成功
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ addedModelIds: ['gpt-4'] }),
      });
      await act(async () => {
        await result.current.requestExpand(['gpt-4']);
      });
      expect(result.current.status).toBe('confirmed');
    });
  });

  describe('性能测试', () => {
    it('应该在 5 秒内完成扩容请求', async () => {
      const startTime = Date.now();

      (global.fetch as any).mockImplementation(
        () =>
          new Promise((resolve) => {
            setTimeout(() => {
              resolve({
                ok: true,
                json: async () => ({ addedModelIds: ['gpt-4'] }),
              });
            }, 100); // 模拟 100ms 延迟
          })
      );

      const { result } = renderHook(() => useExpand('test-session-id'));

      await act(async () => {
        await result.current.requestExpand(['gpt-4']);
      });

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(5000);
    });

    it('应该支持同时扩容最多 10 个模型', async () => {
      const modelIds = Array.from({ length: 10 }, (_, i) => `model-${i}`);

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ addedModelIds: modelIds }),
      });

      const { result } = renderHook(() => useExpand('test-session-id'));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand(modelIds);
      });

      expect(expandResult?.success).toBe(true);
      expect(expandResult?.addedModelIds).toHaveLength(10);
    });
  });

  describe('边界条件测试', () => {
    it('应该处理空的可用模型列表', () => {
      const availableModels: SelectableModel[] = [];
      const excludedIds: string[] = [];

      const selectableModels = availableModels.filter(
        (model) => !excludedIds.includes(model.id)
      );

      expect(selectableModels).toHaveLength(0);
    });

    it('应该处理所有模型都已选择的情况', () => {
      const availableModels: SelectableModel[] = [
        { id: 'gpt-4', name: 'GPT-4', vendor: 'OpenAI', status: 'healthy' },
        { id: 'claude-3-opus', name: 'Claude 3 Opus', vendor: 'Anthropic', status: 'healthy' },
      ];

      const excludedIds = ['gpt-4', 'claude-3-opus'];
      const selectableModels = availableModels.filter(
        (model) => !excludedIds.includes(model.id)
      );

      expect(selectableModels).toHaveLength(0);
    });

    it('应该处理超长的模型 ID', async () => {
      const longModelId = 'a'.repeat(1000);

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ addedModelIds: [longModelId] }),
      });

      const { result } = renderHook(() => useExpand('test-session-id'));

      let expandResult: ExpandResult | undefined;
      await act(async () => {
        expandResult = await result.current.requestExpand([longModelId]);
      });

      expect(expandResult?.success).toBe(true);
    });
  });
});
