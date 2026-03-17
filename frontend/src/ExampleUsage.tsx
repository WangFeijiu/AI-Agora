/**
 * 使用示例: GridLayout + ModelCard
 *
 * 演示如何使用模型矩阵布局组件
 */

import React, { useState } from 'react';
import { GridLayout, ModelCard, useAutoColumns } from './components';
import { ModelOutput } from './types';

const ExampleUsage: React.FC = () => {
  // 模拟模型输出数据
  const [modelOutputs] = useState<ModelOutput[]>([
    {
      modelId: 'gpt-4',
      content: '# GPT-4 的回答\n\n这是一个示例回答，展示了 Markdown 渲染能力。\n\n- 支持列表\n- 支持代码块\n- 支持引用\n\n```javascript\nconst example = "Hello World";\n```',
      tokenCount: 150,
      latency: 2500,
      isComplete: true,
      timestamp: Date.now()
    },
    {
      modelId: 'claude-3-opus',
      content: '## Claude 3 Opus 的分析\n\n> 这是一个引用示例\n\n我认为这个问题需要从多个角度考虑...',
      tokenCount: 200,
      latency: 3000,
      isComplete: false,
      timestamp: Date.now()
    },
    {
      modelId: 'gemini-pro',
      content: '### Gemini Pro 的观点\n\n1. 第一点\n2. 第二点\n3. 第三点',
      tokenCount: 120,
      latency: 1800,
      isComplete: true,
      timestamp: Date.now()
    }
  ]);

  // 自动计算列数
  const columns = useAutoColumns(modelOutputs.length);

  // 主题模式
  const [themeMode] = useState<'light' | 'dark'>('light');

  return (
    <div className={`min-h-screen p-8 ${themeMode === 'dark' ? 'bg-gray-900' : 'bg-gray-100'}`}>
      <div className="max-w-7xl mx-auto">
        {/* 标题 */}
        <h1 className={`text-3xl font-bold mb-8 ${themeMode === 'dark' ? 'text-white' : 'text-gray-900'}`}>
          AI 决策与辩论协作系统
        </h1>

        {/* 控制面板 */}
        <div className="mb-6 flex items-center gap-4">
          <span className={`text-sm ${themeMode === 'dark' ? 'text-gray-300' : 'text-gray-600'}`}>
            当前布局: {columns} 列
          </span>
          <span className={`text-sm ${themeMode === 'dark' ? 'text-gray-300' : 'text-gray-600'}`}>
            模型数量: {modelOutputs.length}
          </span>
        </div>

        {/* 模型矩阵布局 */}
        <GridLayout columns={columns} gap={24}>
          {modelOutputs.map((output) => (
            <ModelCard
              key={output.modelId}
              output={output}
              themeMode={themeMode}
            />
          ))}
        </GridLayout>
      </div>
    </div>
  );
};

export default ExampleUsage;
