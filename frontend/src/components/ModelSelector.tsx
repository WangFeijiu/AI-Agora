/**
 * ModelSelector 组件
 *
 * 功能：
 * - Modal 弹窗形式
 * - 显示所有可用模型列表（排除已选择的）
 * - 支持多选（Checkbox）
 * - 显示模型状态（健康/降级/不可用）
 *
 * 基于 Epic 3.4 - Task 3.4.2
 */

import React, { useState, useEffect, Fragment } from 'react';
import { getModelInfo } from '../config/theme';

/**
 * 模型健康状态
 */
export type ModelHealthStatus = 'healthy' | 'degraded' | 'unavailable';

/**
 * 可选模型信息
 */
export interface SelectableModel {
  id: string;
  name: string;
  vendor: string;
  status: ModelHealthStatus;
  description?: string;
}

interface ModelSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedModelIds: string[]) => void;
  availableModels: SelectableModel[];
  excludedModelIds?: string[];
  themeMode?: 'light' | 'dark';
  maxSelection?: number;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  isOpen,
  onClose,
  onConfirm,
  availableModels,
  excludedModelIds = [],
  themeMode = 'light',
  maxSelection = 10
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const isDark = themeMode === 'dark';

  // 过滤掉已选择的模型
  const selectableModels = availableModels.filter(
    model => !excludedModelIds.includes(model.id)
  );

  // 重置选择状态
  useEffect(() => {
    if (!isOpen) {
      setSelectedIds(new Set());
    }
  }, [isOpen]);

  const handleToggle = (modelId: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(modelId)) {
        newSet.delete(modelId);
      } else {
        if (newSet.size < maxSelection) {
          newSet.add(modelId);
        }
      }
      return newSet;
    });
  };

  const handleConfirm = () => {
    onConfirm(Array.from(selectedIds));
    onClose();
  };

  const getStatusColor = (status: ModelHealthStatus) => {
    switch (status) {
      case 'healthy':
        return 'text-green-500';
      case 'degraded':
        return 'text-yellow-500';
      case 'unavailable':
        return 'text-red-500';
    }
  };

  const getStatusText = (status: ModelHealthStatus) => {
    switch (status) {
      case 'healthy':
        return '健康';
      case 'degraded':
        return '降级';
      case 'unavailable':
        return '不可用';
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 z-40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div
          className={`
            relative w-full max-w-2xl max-h-[80vh] rounded-xl shadow-2xl
            ${isDark ? 'bg-gray-800' : 'bg-white'}
            flex flex-col
          `}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            className={`
              px-6 py-4 border-b
              ${isDark ? 'border-gray-700' : 'border-gray-200'}
            `}
          >
            <div className="flex items-center justify-between">
              <h2
                id="modal-title"
                className={`
                  text-xl font-semibold
                  ${isDark ? 'text-gray-100' : 'text-gray-900'}
                `}
              >
                选择模型
              </h2>
              <button
                onClick={onClose}
                className={`
                  p-2 rounded-lg transition-colors
                  ${isDark
                    ? 'hover:bg-gray-700 text-gray-400 hover:text-gray-200'
                    : 'hover:bg-gray-100 text-gray-500 hover:text-gray-700'
                  }
                `}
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

            {/* Selection Info */}
            <p
              className={`
                mt-2 text-sm
                ${isDark ? 'text-gray-400' : 'text-gray-600'}
              `}
            >
              已选择 {selectedIds.size} / {maxSelection} 个模型
            </p>
          </div>

          {/* Model List */}
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <div className="space-y-3">
              {selectableModels.length === 0 ? (
                <div
                  className={`
                    text-center py-8
                    ${isDark ? 'text-gray-400' : 'text-gray-500'}
                  `}
                >
                  没有可用的模型
                </div>
              ) : (
                selectableModels.map((model) => {
                  const isSelected = selectedIds.has(model.id);
                  const isDisabled = model.status === 'unavailable';
                  const modelInfo = getModelInfo(model.id, themeMode);

                  return (
                    <label
                      key={model.id}
                      className={`
                        flex items-center p-4 rounded-lg border-2 cursor-pointer
                        transition-all duration-200
                        ${isSelected
                          ? isDark
                            ? 'border-purple-500 bg-purple-900 bg-opacity-20'
                            : 'border-purple-500 bg-purple-50'
                          : isDark
                            ? 'border-gray-700 hover:border-gray-600 bg-gray-750'
                            : 'border-gray-200 hover:border-gray-300 bg-white'
                        }
                        ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}
                      `}
                    >
                      {/* Checkbox */}
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggle(model.id)}
                        disabled={isDisabled}
                        className="w-5 h-5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                      />

                      {/* Model Logo */}
                      <div
                        className="ml-4 w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                        style={{ backgroundColor: modelInfo.themeColor }}
                      >
                        {model.vendor.charAt(0)}
                      </div>

                      {/* Model Info */}
                      <div className="ml-4 flex-1">
                        <div className="flex items-center gap-2">
                          <h3
                            className={`
                              font-semibold
                              ${isDark ? 'text-gray-100' : 'text-gray-900'}
                            `}
                          >
                            {model.name}
                          </h3>
                          <span
                            className={`
                              text-xs px-2 py-0.5 rounded-full
                              ${getStatusColor(model.status)}
                              ${isDark ? 'bg-gray-700' : 'bg-gray-100'}
                            `}
                          >
                            {getStatusText(model.status)}
                          </span>
                        </div>
                        <p
                          className={`
                            text-sm mt-1
                            ${isDark ? 'text-gray-400' : 'text-gray-600'}
                          `}
                        >
                          {model.vendor}
                        </p>
                        {model.description && (
                          <p
                            className={`
                              text-xs mt-1
                              ${isDark ? 'text-gray-500' : 'text-gray-500'}
                            `}
                          >
                            {model.description}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer */}
          <div
            className={`
              px-6 py-4 border-t
              ${isDark ? 'border-gray-700' : 'border-gray-200'}
            `}
          >
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={onClose}
                className={`
                  px-4 py-2 rounded-lg font-medium text-sm
                  transition-colors
                  ${isDark
                    ? 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }
                `}
              >
                取消
              </button>
              <button
                onClick={handleConfirm}
                disabled={selectedIds.size === 0}
                className={`
                  px-4 py-2 rounded-lg font-medium text-sm
                  transition-colors
                  ${selectedIds.size === 0
                    ? isDark
                      ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    : 'bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-600 hover:to-blue-600'
                  }
                `}
              >
                确认选择 ({selectedIds.size})
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ModelSelector;
