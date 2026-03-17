/**
 * AnalysisDrawer 组件
 * 右侧滑出的抽屉式面板，用于展示 Meta-Model 汇总报告
 * 支持拖拽调整宽度、全屏模式、流畅动画
 */

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { AnalysisDrawerProps } from '../types/analysis';
import { AnalysisReport } from './AnalysisReport';
import { ExportButton } from './ExportButton';

export const AnalysisDrawer: React.FC<AnalysisDrawerProps> = ({
  isOpen,
  onClose,
  report,
  themeMode = 'light'
}) => {
  const [width, setWidth] = useState(600); // 默认宽度 600px
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const isDark = themeMode === 'dark';

  // 最小和最大宽度
  const MIN_WIDTH = 400;
  const MAX_WIDTH = window.innerWidth * 0.9;

  // 处理拖拽调整宽度
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;

      const newWidth = window.innerWidth - e.clientX;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, MIN_WIDTH, MAX_WIDTH]);

  // 切换全屏模式
  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  // ESC 键关闭
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, isFullscreen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* 遮罩层 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`
              fixed inset-0 z-40
              ${isDark ? 'bg-black/60' : 'bg-black/30'}
              backdrop-blur-sm
            `}
            onClick={onClose}
          />

          {/* 抽屉面板 */}
          <motion.div
            ref={drawerRef}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{
              type: 'spring',
              damping: 30,
              stiffness: 300
            }}
            className={`
              fixed top-0 right-0 bottom-0 z-50
              ${isDark ? 'bg-gray-900' : 'bg-white'}
              shadow-2xl flex flex-col
            `}
            style={{
              width: isFullscreen ? '100vw' : `${width}px`
            }}
          >
            {/* 拖拽手柄 */}
            {!isFullscreen && (
              <div
                className={`
                  absolute left-0 top-0 bottom-0 w-1
                  cursor-ew-resize hover:bg-blue-500
                  transition-colors z-10
                  ${isResizing ? 'bg-blue-500' : 'bg-transparent'}
                `}
                onMouseDown={handleMouseDown}
              >
                <div className={`
                  absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2
                  w-1 h-12 rounded-full
                  ${isDark ? 'bg-gray-600' : 'bg-gray-300'}
                `} />
              </div>
            )}

            {/* 头部工具栏 */}
            <DrawerHeader
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              onClose={onClose}
              isDark={isDark}
              report={report}
            />

            {/* 内容区域 */}
            <div className="flex-1 overflow-y-auto">
              {report ? (
                <AnalysisReport report={report} themeMode={themeMode} />
              ) : (
                <EmptyState isDark={isDark} />
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

/**
 * 抽屉头部工具栏
 */
interface DrawerHeaderProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
  isDark: boolean;
  report: any;
}

const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onClose,
  isDark,
  report
}) => (
  <div className={`
    flex items-center justify-between px-6 py-4
    border-b
    ${isDark ? 'border-gray-700' : 'border-gray-200'}
  `}>
    <div className="flex items-center gap-3">
      <AnalysisIcon />
      <h2 className="text-xl font-semibold">分析报告</h2>
    </div>

    <div className="flex items-center gap-2">
      {/* 导出按钮组 */}
      {report && (
        <div className="flex items-center gap-2 mr-2">
          <ExportButton
            report={report}
            format="clipboard"
            className="!px-3 !py-1.5 !text-xs"
          />
          <ExportButton
            report={report}
            format="markdown"
            className="!px-3 !py-1.5 !text-xs"
          />
          <ExportButton
            report={report}
            format="pdf"
            className="!px-3 !py-1.5 !text-xs"
          />
        </div>
      )}

      {/* 全屏切换 */}
      <button
        onClick={onToggleFullscreen}
        className={`
          p-2 rounded-lg transition-colors
          ${isDark
            ? 'hover:bg-gray-800 text-gray-400 hover:text-gray-200'
            : 'hover:bg-gray-100 text-gray-600 hover:text-gray-900'
          }
        `}
        title={isFullscreen ? '退出全屏' : '全屏'}
      >
        {isFullscreen ? <MinimizeIcon /> : <MaximizeIcon />}
      </button>

      {/* 关闭按钮 */}
      <button
        onClick={onClose}
        className={`
          p-2 rounded-lg transition-colors
          ${isDark
            ? 'hover:bg-gray-800 text-gray-400 hover:text-gray-200'
            : 'hover:bg-gray-100 text-gray-600 hover:text-gray-900'
          }
        `}
        title="关闭 (ESC)"
      >
        <CloseIcon />
      </button>
    </div>
  </div>
);

/**
 * 空状态
 */
const EmptyState: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div className="flex flex-col items-center justify-center h-full p-8">
    <div className={`
      w-24 h-24 rounded-full flex items-center justify-center mb-6
      ${isDark ? 'bg-gray-800' : 'bg-gray-100'}
    `}>
      <EmptyIcon isDark={isDark} />
    </div>
    <h3 className={`
      text-xl font-semibold mb-2
      ${isDark ? 'text-gray-300' : 'text-gray-700'}
    `}>
      暂无分析报告
    </h3>
    <p className={`
      text-center max-w-md
      ${isDark ? 'text-gray-500' : 'text-gray-500'}
    `}>
      完成辩论后，Meta-Model 将生成汇总分析报告
    </p>
  </div>
);

// Icon Components
const AnalysisIcon = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const MaximizeIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
  </svg>
);

const MinimizeIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
  </svg>
);

const CloseIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const EmptyIcon: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <svg
    className={`w-12 h-12 ${isDark ? 'text-gray-600' : 'text-gray-400'}`}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
  >
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);