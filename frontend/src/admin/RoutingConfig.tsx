import React, { useState, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from 'react-beautiful-dnd';

interface RoleConfig {
  model_id: string;
  role: 'generator' | 'summarizer' | 'both';
  priority: number;
  enabled: boolean;
  metadata: Record<string, any>;
}

interface RoutingStrategy {
  generators: string[];
  summarizers: string[];
  primary_summarizer: string | null;
  total_models: number;
  enabled_models: number;
}

export const RoutingConfig: React.FC = () => {
  const [configs, setConfigs] = useState<RoleConfig[]>([]);
  const [strategy, setStrategy] = useState<RoutingStrategy | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [isAddingModel, setIsAddingModel] = useState(false);

  const [formData, setFormData] = useState({
    model_id: '',
    role: 'generator' as 'generator' | 'summarizer' | 'both',
    priority: 0
  });

  useEffect(() => {
    loadConfigs();
    loadStrategy();
    loadAvailableModels();
  }, []);

  const loadConfigs = async () => {
    try {
      const response = await fetch('/api/admin/routing/configs');
      const data = await response.json();
      setConfigs(data);
    } catch (error) {
      console.error('Failed to load configs:', error);
    }
  };

  const loadStrategy = async () => {
    try {
      const response = await fetch('/api/admin/routing/strategy');
      const data = await response.json();
      setStrategy(data);
    } catch (error) {
      console.error('Failed to load strategy:', error);
    }
  };

  const loadAvailableModels = async () => {
    try {
      const response = await fetch('/api/admin/models');
      const data = await response.json();
      setAvailableModels(data.map((m: any) => m.model_id));
    } catch (error) {
      console.error('Failed to load available models:', error);
    }
  };

  const handleAssignRole = async () => {
    try {
      const response = await fetch('/api/admin/routing/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        setIsAddingModel(false);
        setFormData({ model_id: '', role: 'generator', priority: 0 });
        loadConfigs();
        loadStrategy();
      }
    } catch (error) {
      console.error('Failed to assign role:', error);
    }
  };

  const handleToggleEnabled = async (modelId: string, enabled: boolean) => {
    try {
      const endpoint = enabled ? 'enable' : 'disable';
      const response = await fetch(`/api/admin/routing/${modelId}/${endpoint}`, {
        method: 'POST'
      });

      if (response.ok) {
        loadConfigs();
        loadStrategy();
      }
    } catch (error) {
      console.error('Failed to toggle enabled:', error);
    }
  };

  const handleUpdatePriority = async (modelId: string, priority: number) => {
    try {
      const response = await fetch(`/api/admin/routing/${modelId}/priority`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priority })
      });

      if (response.ok) {
        loadConfigs();
        loadStrategy();
      }
    } catch (error) {
      console.error('Failed to update priority:', error);
    }
  };

  const handleRemoveModel = async (modelId: string) => {
    if (!confirm(`确定要移除模型 ${modelId} 的路由配置吗？`)) return;

    try {
      const response = await fetch(`/api/admin/routing/${modelId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        loadConfigs();
        loadStrategy();
      }
    } catch (error) {
      console.error('Failed to remove model:', error);
    }
  };

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;

    const items = Array.from(configs);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    // 更新优先级（基于新顺序）
    items.forEach((item, index) => {
      const newPriority = items.length - index;
      if (item.priority !== newPriority) {
        handleUpdatePriority(item.model_id, newPriority);
      }
    });

    setConfigs(items);
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'generator': return 'bg-green-100 text-green-800';
      case 'summarizer': return 'bg-blue-100 text-blue-800';
      case 'both': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getRoleText = (role: string) => {
    switch (role) {
      case 'generator': return '输出者';
      case 'summarizer': return '汇总者';
      case 'both': return '双重角色';
      default: return role;
    }
  };

  const generators = configs.filter(c => c.enabled && (c.role === 'generator' || c.role === 'both'));
  const summarizers = configs.filter(c => c.enabled && (c.role === 'summarizer' || c.role === 'both'));

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">路由策略配置</h1>
        <p className="text-gray-600">配置模型的角色和优先级，控制辩论和汇总流程</p>
      </div>

      {/* 策略概览 */}
      {strategy && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
            <h3 className="text-sm font-medium text-green-800 mb-1">输出者模型</h3>
            <p className="text-2xl font-bold text-green-900">{generators.length}</p>
            <p className="text-xs text-green-700 mt-1">参与生成和辩论</p>
          </div>
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <h3 className="text-sm font-medium text-blue-800 mb-1">汇总者模型</h3>
            <p className="text-2xl font-bold text-blue-900">{summarizers.length}</p>
            <p className="text-xs text-blue-700 mt-1">负责最终汇总</p>
          </div>
          <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
            <h3 className="text-sm font-medium text-purple-800 mb-1">主要汇总者</h3>
            <p className="text-lg font-bold text-purple-900">
              {strategy.primary_summarizer || '未配置'}
            </p>
            <p className="text-xs text-purple-700 mt-1">优先级最高的汇总模型</p>
          </div>
        </div>
      )}

      {/* 添加模型按钮 */}
      <div className="mb-6">
        <button
          onClick={() => setIsAddingModel(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          添加模型到路由
        </button>
      </div>

      {/* 添加模型表单 */}
      {isAddingModel && (
        <div className="mb-6 p-4 border rounded-lg bg-gray-50">
          <h2 className="text-lg font-semibold mb-4">添加模型到路由</h2>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">模型</label>
              <select
                value={formData.model_id}
                onChange={(e) => setFormData({ ...formData, model_id: e.target.value })}
                className="w-full px-3 py-2 border rounded"
              >
                <option value="">选择模型</option>
                {availableModels.map(modelId => (
                  <option key={modelId} value={modelId}>{modelId}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">角色</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                className="w-full px-3 py-2 border rounded"
              >
                <option value="generator">输出者</option>
                <option value="summarizer">汇总者</option>
                <option value="both">双重角色</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">优先级</label>
              <input
                type="number"
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border rounded"
                min="0"
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={handleAssignRole}
              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
            >
              保存
            </button>
            <button
              onClick={() => {
                setIsAddingModel(false);
                setFormData({ model_id: '', role: 'generator', priority: 0 });
              }}
              className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* 模型配置列表（支持拖拽排序） */}
      <div className="bg-white rounded-lg border">
        <div className="p-4 border-b bg-gray-50">
          <h2 className="font-semibold">模型配置列表</h2>
          <p className="text-sm text-gray-600 mt-1">拖拽调整优先级顺序（上方优先级更高）</p>
        </div>

        <DragDropContext onDragEnd={handleDragEnd}>
          <Droppable droppableId="configs">
            {(provided) => (
              <div {...provided.droppableProps} ref={provided.innerRef}>
                {configs.map((config, index) => (
                  <Draggable
                    key={config.model_id}
                    draggableId={config.model_id}
                    index={index}
                  >
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.draggableProps}
                        {...provided.dragHandleProps}
                        className={`p-4 border-b flex items-center justify-between ${
                          snapshot.isDragging ? 'bg-blue-50' : 'bg-white'
                        } ${!config.enabled ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-center gap-4 flex-1">
                          {/* 拖拽手柄 */}
                          <div className="text-gray-400 cursor-move">
                            ⋮⋮
                          </div>

                          {/* 优先级 */}
                          <div className="w-12 text-center">
                            <span className="text-lg font-bold text-gray-700">
                              {config.priority}
                            </span>
                          </div>

                          {/* 模型信息 */}
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold">{config.model_id}</h3>
                              <span className={`text-xs px-2 py-1 rounded ${getRoleColor(config.role)}`}>
                                {getRoleText(config.role)}
                              </span>
                              {!config.enabled && (
                                <span className="text-xs px-2 py-1 rounded bg-gray-200 text-gray-600">
                                  已禁用
                                </span>
                              )}
                            </div>
                          </div>

                          {/* 操作按钮 */}
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleToggleEnabled(config.model_id, !config.enabled)}
                              className={`px-3 py-1 rounded ${
                                config.enabled
                                  ? 'bg-yellow-600 hover:bg-yellow-700'
                                  : 'bg-green-600 hover:bg-green-700'
                              } text-white`}
                            >
                              {config.enabled ? '禁用' : '启用'}
                            </button>
                            <button
                              onClick={() => handleRemoveModel(config.model_id)}
                              className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                            >
                              移除
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </Draggable>
                ))}
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>

        {configs.length === 0 && (
          <div className="p-12 text-center text-gray-500">
            暂无路由配置，点击"添加模型到路由"开始配置
          </div>
        )}
      </div>

      {/* 验证警告 */}
      {generators.length === 0 && (
        <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-yellow-800">
            ⚠️ 警告：未配置输出者模型，系统无法正常工作
          </p>
        </div>
      )}
      {summarizers.length === 0 && (
        <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-yellow-800">
            ⚠️ 警告：未配置汇总者模型，无法生成最终分析报告
          </p>
        </div>
      )}
    </div>
  );
};