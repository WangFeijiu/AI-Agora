/**
 * MagicButton 组件
 *
 * 功能：
 * - 显示在输入框右侧或侧边栏
 * - 图标：「召唤多方验证」
 * - 仅在单模型模式下显示
 * - 点击后打开模型选择器
 *
 * 基于 Epic 3.4 - Task 3.4.1
 */

import React from 'react';

interface MagicButtonProps {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  themeMode?: 'light' | 'dark';
}

export const MagicButton: React.FC<MagicButtonProps> = ({
  onClick,
  disabled = false,
  className = '',
  themeMode = 'light'
}) => {
  const isDark = themeMode === 'dark';

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`
        group relative inline-flex items-center justify-center
        px-4 py-2 rounded-lg font-medium text-sm
        transition-all duration-200 ease-in-out
        ${disabled
          ? isDark
            ? 'bg-gray-700 text-gray-500 cursor-not-allowed'
            : 'bg-gray-200 text-gray-400 cursor-not-allowed'
          : isDark
            ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 shadow-lg hover:shadow-xl'
            : 'bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-600 hover:to-blue-600 shadow-md hover:shadow-lg'
        }
        ${className}
      `}
      aria-label="召唤多方验证"
      title="召唤多方验证"
    >
      {/* 魔法图标 */}
      <svg
        className="w-5 h-5 mr-2 transition-transform group-hover:scale-110"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
        />
      </svg>

      <span>召唤多方验证</span>

      {/* 脉冲动画效果 */}
      {!disabled && (
        <span
          className="absolute -top-1 -right-1 flex h-3 w-3"
          aria-hidden="true"
        >
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-purple-500" />
        </span>
      )}
    </button>
  );
};

export default MagicButton;
