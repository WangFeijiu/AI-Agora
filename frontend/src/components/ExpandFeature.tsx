/**
 * ExpandFeature 示例组件
 *
 * 展示如何集成 MagicButton、ModelSelector 和 useExpand
 * 实现完整的动态扩容交互流程
 */

import React, { useState, useEffect } from 'react';
import { MagicButton } from './MagicButton';
import { ModelSelector, SelectableModel } from './ModelSelector';
import { useExpand } from '../hooks/useExpand';
import { useStreamState } from '../stores/streamState';

interface ExpandFeatureProps {
  themeMode?: 'light' | 'dark';
  apiBaseUrl?: string;
}

/**
 * 扩容功能组件
 */
export const ExpandFeature: React.FC<ExpandFeatureProps> = ({
  themeMode = 'light',
  apiBaseUrl = '/api'
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [availableModels, setAvailableModels] = useState<SelectableModel[]>([]);
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  const { sessionId, systemState, getAllModelStates } = useStreamState();
  const { requestExpand, isExpanding, error, reset } = useExpand(sessionId, apiBaseUrl);

  // 仅在单模型模式下显示魔法按钮
  const showMagicButton = systemState === 'single_gen';

  // 获取已选择的模型 ID
  const excludedModelIds = getAllModelStates().map(s => s.modelId);

  // 模拟从后端获取可用模型列表
  useEffect(() => {
    // 实际应用中，这里应该调用 API 获取模型列表
    const mockModels: SelectableModel[] = [
      {
        id: 'gpt-4',
        name: 'GPT-4',
        vendor: 'OpenAI',
        status: 'healthy',
        description: '最强大的 GPT 模型，适合复杂推理任务'
      },
      {
        id: 'gpt-4-turbo',
        name: 'GPT-4 Turbo',
        vendor: 'OpenAI',
        status: 'healthy',
        description: '更快的 GPT-4 版本'
      },
      {
        id: 'claude-3-opus',
        name: 'Claude 3 Opus',
        vendor: 'Anthropic',
        status: 'healthy',
        description: '最强大的 Claude 模型'
      },
      {
        id: 'claude-3-sonnet',
        name: 'Claude 3 Sonnet',
        vendor: 'Anthropic',
        status: 'healthy',
        description: '平衡性能与成本'
      },
      {
        id: 'gemini-pro',
        name: 'Gemini Pro',
        vendor: 'Google',
        status: 'degraded',
        description: '当前响应较慢，但仍可用'
      },
      {
        id: 'gemini-ultra',
        name: 'Gemini Ultra',
        vendor: 'Google',
        status: 'healthy',
        description: 'Google 最强大的模型'
      },
      {
        id: 'llama-3',
        name: 'Llama 3',
        vendor: 'Meta',
        status: 'healthy',
        description: '开源大语言模型'
      },
      {
        id: 'mistral-large',
        name: 'Mistral Large',
        vendor: 'Mistral',
        status: 'unavailable',
        description: '暂时不可用，维护中'
      }
    ];

    setAvailableModels(mockModels);
  }, []);

  // 处理模型选择确认
  const handleConfirm = async (selectedIds: string[]) => {
    const result = await requestExpand(selectedIds);

    if (result.success) {
      console.log('✅ 扩容成功，已添加模型:', result.addedModelIds);
      setShowSuccessToast(true);

      // 3 秒后隐藏成功提示
      setTimeout(() => {
        setShowSuccessToast(false);
        reset();
      }, 3000);
    } else {
      console.error('❌ 扩容失败:', result.error);
    }
  };

  // 关闭错误提示
  const handleCloseError = () => {
    reset();
  };

  return (
    <>
      {/* 魔法按钮 */}
      {showMagicButton && (
        <div className="fixed bottom-6 right-6 z-30">
          <MagicButton
            onClick={() => setIsModalOpen(true)}
            disabled={isExpanding || !sessionId}
            themeMode={themeMode}
          />
        </div>
      )}

      {/* 模型选择器 */}
      <ModelSelector
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
        availableModels={availableModels}
        excludedModelIds={excludedModelIds}
        themeMode={themeMode}
        maxSelection={10}
      />

      {/* 成功提示 Toast */}
      {showSuccessToast && (
        <div
          className="fixed top-6 right-6 z-50 bg-green-500 text-white px-6 py-4 rounded-lg shadow-2xl animate-slide-in-right"
          role="alert"
        >
          <div className="flex items-center gap-3">
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <div>
              <p className="font-semibold">扩容成功！</p>
              <p className="text-sm opacity-90">新模型正在加入...</p>
            </div>
          </div>
        </div>
      )}

      {/* 错误提示 Toast */}
      {error && (
        <div
          className="fixed top-6 right-6 z-50 bg-red-500 text-white px-6 py-4 rounded-lg shadow-2xl animate-slide-in-right"
          role="alert"
        >
          <div className="flex items-center gap-3">
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <div className="flex-1">
              <p className="font-semibold">扩容失败</p>
              <p className="text-sm opacity-90">{error}</p>
            </div>
            <button
              onClick={handleCloseError}
              className="ml-2 p-1 hover:bg-red-600 rounded transition-colors"
              aria-label="关闭"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* 加载中遮罩 */}
      {isExpanding && (
        <div className="fixed inset-0 bg-black bg-opacity-30 z-40 flex items-center justify-center">
          <div
            className={`
              px-6 py-4 rounded-lg shadow-xl flex items-center gap-3
              ${themeMode === 'dark' ? 'bg-gray-800 text-white' : 'bg-white text-gray-900'}
            `}
          >
            <svg
              className="animate-spin h-5 w-5 text-purple-500"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span className="font-medium">正在扩容模型...</span>
          </div>
        </div>
      )}
    </>
  );
};

export default ExpandFeature;
