import React, { useState, useEffect } from 'react';

interface ModelConfig {
  model_id: string;
  masked_key: string;
  created_at: string;
  updated_at: string;
  metadata: Record<string, any>;
}

interface HealthStatus {
  model_id: string;
  status: 'healthy' | 'degraded' | 'unavailable' | 'unknown';
  latency_ms?: number;
  error?: string;
  checked_at: string;
}

export const ModelConfigPanel: React.FC = () => {
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [healthStatus, setHealthStatus] = useState<Record<string, HealthStatus>>({});
  const [isAddingModel, setIsAddingModel] = useState(false);
  const [editingModel, setEditingModel] = useState<string | null>(null);

  // 表单状态
  const [formData, setFormData] = useState({
    model_id: '',
    api_key: '',
    metadata: {}
  });

  useEffect(() => {
    loadModels();
    loadHealthStatus();

    // 每 30 秒刷新健康状态
    const interval = setInterval(loadHealthStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadModels = async () => {
    try {
      const response = await fetch('/api/admin/models');
      const data = await response.json();
      setModels(data);
    } catch (error) {
      console.error('Failed to load models:', error);
    }
  };

  const loadHealthStatus = async () => {
    try {
      const response = await fetch('/api/admin/health');
      const data = await response.json();
      const statusMap = data.reduce((acc: Record<string, HealthStatus>, status: HealthStatus) => {
        acc[status.model_id] = status;
        return acc;
      }, {});
      setHealthStatus(statusMap);
    } catch (error) {
      console.error('Failed to load health status:', error);
    }
  };

  const handleAddModel = async () => {
    try {
      const response = await fetch('/api/admin/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        setIsAddingModel(false);
        setFormData({ model_id: '', api_key: '', metadata: {} });
        loadModels();
      }
    } catch (error) {
      console.error('Failed to add model:', error);
    }
  };

  const handleUpdateModel = async (modelId: string) => {
    try {
      const response = await fetch(`/api/admin/models/${modelId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: formData.api_key })
      });

      if (response.ok) {
        setEditingModel(null);
        setFormData({ model_id: '', api_key: '', metadata: {} });
        loadModels();
      }
    } catch (error) {
      console.error('Failed to update model:', error);
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    if (!confirm(`确定要删除模型 ${modelId} 吗？`)) return;

    try {
      const response = await fetch(`/api/admin/models/${modelId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        loadModels();
      }
    } catch (error) {
      console.error('Failed to delete model:', error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'bg-green-500';
      case 'degraded': return 'bg-yellow-500';
      case 'unavailable': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'healthy': return '健康';
      case 'degraded': return '降级';
      case 'unavailable': return '不可用';
      default: return '未知';
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">模型配置管理</h1>
        <button
          onClick={() => setIsAddingModel(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          添加模型
        </button>
      </div>

      {/* 添加模型表单 */}
      {isAddingModel && (
        <div className="mb-6 p-4 border rounded-lg bg-gray-50">
          <h2 className="text-lg font-semibold mb-4">添加新模型</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">模型 ID</label>
              <input
                type="text"
                value={formData.model_id}
                onChange={(e) => setFormData({ ...formData, model_id: e.target.value })}
                className="w-full px-3 py-2 border rounded"
                placeholder="例如: openai, anthropic"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">API Key</label>
              <input
                type="password"
                value={formData.api_key}
                onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                className="w-full px-3 py-2 border rounded"
                placeholder="输入 API 密钥"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAddModel}
                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
              >
                保存
              </button>
              <button
                onClick={() => {
                  setIsAddingModel(false);
                  setFormData({ model_id: '', api_key: '', metadata: {} });
                }}
                className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 模型列表 */}
      <div className="space-y-4">
        {models.map((model) => {
          const health = healthStatus[model.model_id];
          const isEditing = editingModel === model.model_id;

          return (
            <div key={model.model_id} className="border rounded-lg p-4 bg-white shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 flex-1">
                  {/* 健康状态指示器 */}
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${getStatusColor(health?.status || 'unknown')}`} />
                    <span className="text-sm text-gray-600">
                      {getStatusText(health?.status || 'unknown')}
                    </span>
                  </div>

                  {/* 模型信息 */}
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">{model.model_id}</h3>
                    <p className="text-sm text-gray-600">
                      API Key: <code className="bg-gray-100 px-2 py-1 rounded">{model.masked_key}</code>
                    </p>
                    {health?.latency_ms && (
                      <p className="text-sm text-gray-600">
                        延迟: {health.latency_ms.toFixed(0)}ms
                      </p>
                    )}
                    {health?.error && (
                      <p className="text-sm text-red-600">
                        错误: {health.error}
                      </p>
                    )}
                  </div>
                </div>

                {/* 操作按钮 */}
                <div className="flex gap-2">
                  {isEditing ? (
                    <>
                      <input
                        type="password"
                        value={formData.api_key}
                        onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                        className="px-3 py-1 border rounded"
                        placeholder="新 API Key"
                      />
                      <button
                        onClick={() => handleUpdateModel(model.model_id)}
                        className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                      >
                        保存
                      </button>
                      <button
                        onClick={() => {
                          setEditingModel(null);
                          setFormData({ model_id: '', api_key: '', metadata: {} });
                        }}
                        className="px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700"
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => setEditingModel(model.model_id)}
                        className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => handleDeleteModel(model.model_id)}
                        className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                      >
                        删除
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* 元数据 */}
              {Object.keys(model.metadata).length > 0 && (
                <div className="mt-3 pt-3 border-t">
                  <p className="text-sm text-gray-600">
                    元数据: {JSON.stringify(model.metadata)}
                  </p>
                </div>
              )}

              {/* 时间信息 */}
              <div className="mt-2 text-xs text-gray-500">
                创建于: {new Date(model.created_at).toLocaleString()} |
                更新于: {new Date(model.updated_at).toLocaleString()}
              </div>
            </div>
          );
        })}
      </div>

      {models.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          暂无配置的模型，点击"添加模型"开始配置
        </div>
      )}
    </div>
  );
};
