/**
 * Epic 3.5 分析面板示例
 * 展示如何使用 AnalysisDrawer、AnalysisReport 和 ExportButton
 */

import React, { useState } from 'react';
import { AnalysisDrawer } from './AnalysisDrawer';
import type { AnalysisReport } from '../types/analysis';

export const AnalysisPanelExample: React.FC = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');

  // 模拟分析报告数据
  const mockReport: AnalysisReport = {
    sessionId: 'session-abc123def456',
    timestamp: Date.now(),
    question: '在构建大规模 Web 应用时，应该选择 React 还是 Vue？',
    models: ['gpt-4', 'claude-3-opus', 'gemini-pro'],

    consensus: [
      {
        id: 'consensus-1',
        title: '组件化架构是现代前端的核心',
        description: '所有模型都认同，无论选择 React 还是 Vue，组件化架构都是构建可维护大规模应用的基础。两者都提供了优秀的组件系统和状态管理方案。',
        supportingModels: ['gpt-4', 'claude-3-opus', 'gemini-pro'],
        confidence: 'high'
      },
      {
        id: 'consensus-2',
        title: '生态系统成熟度至关重要',
        description: 'React 和 Vue 都拥有成熟的生态系统，包括路由、状态管理、UI 组件库等。选择时应考虑团队熟悉度和项目需求。',
        supportingModels: ['gpt-4', 'claude-3-opus'],
        confidence: 'high'
      },
      {
        id: 'consensus-3',
        title: '性能差异在大多数场景下可忽略',
        description: '在实际应用中，React 和 Vue 的性能差异通常不是决定性因素。更重要的是代码质量和架构设计。',
        supportingModels: ['claude-3-opus', 'gemini-pro'],
        confidence: 'medium'
      }
    ],

    conflicts: [
      {
        id: 'conflict-1',
        title: '学习曲线评估存在分歧',
        description: '关于哪个框架更容易学习，模型之间存在不同看法。',
        severity: 'major',
        positions: [
          {
            modelId: 'gpt-4',
            stance: 'Vue 学习曲线更平缓',
            reasoning: 'Vue 的模板语法更接近传统 HTML，对初学者更友好。渐进式框架设计允许逐步引入复杂特性。'
          },
          {
            modelId: 'claude-3-opus',
            stance: 'React 概念更简单统一',
            reasoning: 'React 只有 JSX 和 Hooks 两个核心概念，虽然初期有学习成本，但掌握后更容易理解整个生态。'
          },
          {
            modelId: 'gemini-pro',
            stance: '取决于开发者背景',
            reasoning: '有 JavaScript 背景的开发者可能更快上手 React，而有传统 Web 开发经验的可能更适应 Vue。'
          }
        ]
      },
      {
        id: 'conflict-2',
        title: 'TypeScript 集成体验评价不一',
        description: '关于 TypeScript 支持的优劣，存在不同观点。',
        severity: 'minor',
        positions: [
          {
            modelId: 'gpt-4',
            stance: 'React 的 TypeScript 支持更成熟',
            reasoning: 'React 社区早期就拥抱了 TypeScript，类型定义更完善，工具链支持更好。'
          },
          {
            modelId: 'gemini-pro',
            stance: 'Vue 3 的 TypeScript 支持已经追平',
            reasoning: 'Vue 3 使用 TypeScript 重写，提供了优秀的类型推断和 IDE 支持，差距已经很小。'
          }
        ]
      }
    ],

    risks: [
      {
        id: 'risk-1',
        level: 'high',
        category: '技术债务风险',
        description: '选择框架后，如果团队缺乏相关经验，可能在初期积累大量技术债务，影响长期维护。',
        mitigation: '投资团队培训，建立代码审查机制，参考官方最佳实践，逐步建立团队规范。'
      },
      {
        id: 'risk-2',
        level: 'medium',
        category: '生态系统依赖风险',
        description: '过度依赖第三方库可能导致维护困难，特别是当库停止维护或出现安全漏洞时。',
        mitigation: '优先选择官方或社区广泛使用的库，定期审查依赖项，保持依赖更新。'
      },
      {
        id: 'risk-3',
        level: 'low',
        category: '迁移成本风险',
        description: '未来如果需要切换框架，迁移成本可能很高。',
        mitigation: '采用清晰的架构分层，将业务逻辑与框架解耦，使用 Web Components 等标准技术。'
      }
    ],

    recommendations: [
      {
        id: 'rec-1',
        title: '基于团队现状选择',
        description: '如果团队已有 React 或 Vue 经验，优先选择熟悉的框架。技术选型应服务于业务目标，而非追求新技术。',
        priority: 'high',
        rationale: '团队熟悉度直接影响开发效率和代码质量。在大规模应用中，这比框架本身的微小差异更重要。',
        tradeoffs: '可能错过另一个框架的某些优势特性，但整体风险更低。'
      },
      {
        id: 'rec-2',
        title: '建立技术评估机制',
        description: '在正式选型前，用两个框架分别构建小型原型，评估开发体验、性能表现和团队适应度。',
        priority: 'high',
        rationale: '实际动手比纸上谈兵更能发现问题。原型开发成本相对较低，但能提供宝贵的第一手经验。',
        tradeoffs: '需要额外的时间投入，但能显著降低选型风险。'
      },
      {
        id: 'rec-3',
        title: '关注长期维护性',
        description: '选择时不仅考虑初期开发效率，更要关注代码可维护性、测试便利性和团队扩展性。',
        priority: 'medium',
        rationale: '大规模应用的生命周期通常很长，维护成本远超初期开发成本。',
        tradeoffs: '可能需要在初期投入更多时间建立规范和工具链。'
      },
      {
        id: 'rec-4',
        title: '考虑混合方案',
        description: '对于特别大型的项目，可以考虑微前端架构，允许不同模块使用不同框架。',
        priority: 'low',
        rationale: '提供了最大的灵活性，允许团队根据具体场景选择最合适的技术。',
        tradeoffs: '增加了架构复杂度，需要额外的基础设施支持。'
      }
    ],

    rawMarkdown: `# AI 决策分析报告

## 问题
在构建大规模 Web 应用时，应该选择 React 还是 Vue？

## 共识点
1. **组件化架构是核心** - 所有模型都认同组件化的重要性
2. **生态系统成熟度** - 两者都有成熟的生态
3. **性能差异可忽略** - 实际应用中性能不是决定性因素

## 冲突点
1. **学习曲线** - Vue 更平缓 vs React 更统一
2. **TypeScript 支持** - React 更成熟 vs Vue 3 已追平

## 推荐方案
- 基于团队现状选择
- 建立技术评估机制
- 关注长期维护性`
  };

  return (
    <div className={`min-h-screen ${themeMode === 'dark' ? 'bg-gray-900' : 'bg-gray-50'}`}>
      {/* 顶部工具栏 */}
      <div className={`
        p-6 border-b
        ${themeMode === 'dark' ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}
      `}>
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className={`
            text-2xl font-bold
            ${themeMode === 'dark' ? 'text-white' : 'text-gray-900'}
          `}>
            Epic 3.5 分析面板示例
          </h1>

          <div className="flex items-center gap-4">
            {/* 主题切换 */}
            <button
              onClick={() => setThemeMode(themeMode === 'light' ? 'dark' : 'light')}
              className={`
                px-4 py-2 rounded-lg font-medium transition-colors
                ${themeMode === 'dark'
                  ? 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                  : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                }
              `}
            >
              {themeMode === 'light' ? '🌙 深色模式' : '☀️ 浅色模式'}
            </button>

            {/* 打开分析面板 */}
            <button
              onClick={() => setIsDrawerOpen(true)}
              className="
                px-6 py-2 rounded-lg font-medium
                bg-blue-500 hover:bg-blue-600 text-white
                transition-colors shadow-lg hover:shadow-xl
              "
            >
              📊 查看分析报告
            </button>
          </div>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="max-w-7xl mx-auto p-6">
        <div className={`
          p-8 rounded-lg
          ${themeMode === 'dark' ? 'bg-gray-800' : 'bg-white'}
          shadow-lg
        `}>
          <h2 className={`
            text-xl font-semibold mb-4
            ${themeMode === 'dark' ? 'text-white' : 'text-gray-900'}
          `}>
            功能特性
          </h2>

          <ul className={`
            space-y-3
            ${themeMode === 'dark' ? 'text-gray-300' : 'text-gray-700'}
          `}>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>右侧滑出动画</strong> - 使用 Framer Motion 实现流畅的 60fps 动画</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>拖拽调整宽度</strong> - 左侧边缘可拖拽调整面板宽度（400px - 90vw）</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>全屏模式</strong> - 点击全屏按钮切换全屏显示</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>ESC 关闭</strong> - 按 ESC 键关闭面板（全屏模式下先退出全屏）</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>结构化报告</strong> - 共识点（绿色）、冲突点（红色）、风险提示（黄色）、推荐方案（蓝色）</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>多格式导出</strong> - 支持 PDF、Markdown 和剪贴板导出</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>深色/浅色主题</strong> - 完整支持两种主题模式</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-green-500 mt-1">✓</span>
              <span><strong>Markdown 渲染</strong> - 支持代码块、表格、列表等 GFM 扩展</span>
            </li>
          </ul>

          <div className={`
            mt-6 p-4 rounded-lg border-l-4 border-blue-500
            ${themeMode === 'dark' ? 'bg-blue-900/20' : 'bg-blue-50'}
          `}>
            <p className={`
              text-sm
              ${themeMode === 'dark' ? 'text-blue-200' : 'text-blue-800'}
            `}>
              💡 <strong>提示</strong>: 点击右上角的"查看分析报告"按钮打开分析面板，体验完整功能。
            </p>
          </div>
        </div>

        {/* 使用说明 */}
        <div className={`
          mt-6 p-8 rounded-lg
          ${themeMode === 'dark' ? 'bg-gray-800' : 'bg-white'}
          shadow-lg
        `}>
          <h2 className={`
            text-xl font-semibold mb-4
            ${themeMode === 'dark' ? 'text-white' : 'text-gray-900'}
          `}>
            使用方法
          </h2>

          <div className={`
            space-y-4
            ${themeMode === 'dark' ? 'text-gray-300' : 'text-gray-700'}
          `}>
            <div>
              <h3 className="font-semibold mb-2">1. 基础使用</h3>
              <pre className={`
                p-4 rounded-lg overflow-x-auto text-sm
                ${themeMode === 'dark' ? 'bg-gray-900' : 'bg-gray-50'}
              `}>
{`import { AnalysisDrawer } from './components';
import type { AnalysisReport } from './types/analysis';

const [isOpen, setIsOpen] = useState(false);
const [report, setReport] = useState<AnalysisReport | null>(null);

<AnalysisDrawer
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
  report={report}
  themeMode="light"
/>`}
              </pre>
            </div>

            <div>
              <h3 className="font-semibold mb-2">2. 导出功能</h3>
              <pre className={`
                p-4 rounded-lg overflow-x-auto text-sm
                ${themeMode === 'dark' ? 'bg-gray-900' : 'bg-gray-50'}
              `}>
{`import { ExportButton } from './components';

<ExportButton
  report={report}
  format="pdf"
  onExportComplete={() => console.log('导出成功')}
  onExportError={(error) => console.error(error)}
/>`}
              </pre>
            </div>

            <div>
              <h3 className="font-semibold mb-2">3. 独立使用报告组件</h3>
              <pre className={`
                p-4 rounded-lg overflow-x-auto text-sm
                ${themeMode === 'dark' ? 'bg-gray-900' : 'bg-gray-50'}
              `}>
{`import { AnalysisReport } from './components';

<AnalysisReport
  report={report}
  themeMode="dark"
/>`}
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* 分析抽屉 */}
      <AnalysisDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        report={mockReport}
        themeMode={themeMode}
      />
    </div>
  );
};

export default AnalysisPanelExample;