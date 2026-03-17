/**
 * GridLayout 组件
 * 单列→多列动态布局引擎
 *
 * 特性:
 * - 使用 CSS Grid 实现响应式布局
 * - 使用 Framer Motion 实现平滑过渡动画（60fps）
 * - 支持 1 列 → 2 列 → 3 列 → 4 列的无缝切换
 * - 卡片高度自适应内容
 * - 响应式设计（移动端竖向堆叠）
 */

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GridColumns } from '../types';

interface GridLayoutProps {
  columns: GridColumns;
  children: React.ReactNode;
  gap?: number;
  className?: string;
}

/**
 * 计算网格布局样式
 */
const getGridStyle = (columns: GridColumns, gap: number) => {
  return {
    display: 'grid',
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    gap: `${gap}px`,
    width: '100%'
  };
};

/**
 * 响应式断点配置
 */
const RESPONSIVE_BREAKPOINTS = {
  mobile: 640,    // sm
  tablet: 768,    // md
  desktop: 1024   // lg
};

/**
 * 动画配置
 */
const ANIMATION_CONFIG = {
  layout: {
    type: 'spring',
    stiffness: 300,
    damping: 30,
    mass: 0.8
  },
  initial: { opacity: 0, scale: 0.95 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.95 },
  transition: { duration: 0.2 }
};

export const GridLayout: React.FC<GridLayoutProps> = ({
  columns,
  children,
  gap = 16,
  className = ''
}) => {
  // 将 children 转换为数组
  const childArray = useMemo(() => {
    return React.Children.toArray(children);
  }, [children]);

  // 计算网格样式
  const gridStyle = useMemo(() => {
    return getGridStyle(columns, gap);
  }, [columns, gap]);

  return (
    <motion.div
      className={`grid-layout ${className}`}
      style={gridStyle}
      layout
      transition={ANIMATION_CONFIG.layout}
      role="grid"
      aria-label={`${columns} column layout`}
    >
      <AnimatePresence mode="popLayout">
        {childArray.map((child, index) => (
          <motion.div
            key={index}
            layout
            initial={ANIMATION_CONFIG.initial}
            animate={ANIMATION_CONFIG.animate}
            exit={ANIMATION_CONFIG.exit}
            transition={ANIMATION_CONFIG.transition}
            className="grid-item"
            style={{
              height: 'fit-content',
              minHeight: '200px'
            }}
            role="gridcell"
          >
            {child}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* 响应式样式 */}
      <style jsx>{`
        @media (max-width: ${RESPONSIVE_BREAKPOINTS.mobile}px) {
          .grid-layout {
            grid-template-columns: 1fr !important;
          }
        }

        @media (min-width: ${RESPONSIVE_BREAKPOINTS.mobile}px) and (max-width: ${RESPONSIVE_BREAKPOINTS.tablet}px) {
          .grid-layout {
            grid-template-columns: repeat(${Math.min(columns, 2)}, minmax(0, 1fr)) !important;
          }
        }

        @media (min-width: ${RESPONSIVE_BREAKPOINTS.tablet}px) and (max-width: ${RESPONSIVE_BREAKPOINTS.desktop}px) {
          .grid-layout {
            grid-template-columns: repeat(${Math.min(columns, 3)}, minmax(0, 1fr)) !important;
          }
        }

        .grid-item {
          will-change: transform, opacity;
        }

        /* 确保 60fps 动画性能 */
        .grid-layout,
        .grid-item {
          transform: translateZ(0);
          backface-visibility: hidden;
          perspective: 1000px;
        }
      `}</style>
    </motion.div>
  );
};

/**
 * 辅助 Hook: 根据模型数量自动计算列数
 */
export const useAutoColumns = (modelCount: number): GridColumns => {
  return useMemo(() => {
    if (modelCount <= 1) return 1;
    if (modelCount === 2) return 2;
    if (modelCount <= 4) return 2;
    if (modelCount <= 6) return 3;
    return 4;
  }, [modelCount]) as GridColumns;
};

export default GridLayout;
