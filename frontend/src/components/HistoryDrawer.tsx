/**
 * HistoryDrawer 组件
 * 显示辩论历史列表
 */
import React, { useState, useEffect } from 'react';

interface History {
  id: string;
  question: string;
  model_ids: string[];
  created_at: string;
  summary?: string;
  mode: string;
}

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadHistory: (history: History) => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  onLoadHistory
}) => {
  const [histories, setHistories] = useState<History[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedHistory, setSelectedHistory] = useState<History | null>(null);

  // 加载历史列表
  const loadHistories = async () => {
    setLoading(true);
    try {
      const url = search
        ? `/api/history?search=${encodeURIComponent(search)}`
        : '/api/history';
      const res = await fetch(url);
      const data = await res.json();
      setHistories(data.histories || []);
    } catch (err) {
      console.error('Failed to load histories:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadHistories();
    }
  }, [isOpen, search]);

  // 删除历史
  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('确定要删除这条历史记录吗？')) return;

    try {
      await fetch(`/api/history/${id}`, { method: 'DELETE' });
      loadHistories();
    } catch (err) {
      console.error('Failed to delete history:', err);
    }
  };

  // 查看详情
  const handleView = async (id: string) => {
    try {
      const res = await fetch(`/api/history/${id}`);
      const history = await res.json();
      setSelectedHistory(history);
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  };

  // 加载到辩论
  const handleLoad = () => {
    if (selectedHistory) {
      onLoadHistory(selectedHistory);
      onClose();
    }
  };

  // 格式化日期
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-3xl max-h-[80vh] bg-gray-800 rounded-xl shadow-2xl m-4 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-700">
          <div>
            <h2 className="text-2xl font-bold">辩论历史</h2>
            <p className="text-sm text-gray-400 mt-1">回顾之前的辩论记录</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-700 rounded-lg transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-gray-700">
          <input
            type="text"
            placeholder="搜索历史记录..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
            </div>
          ) : histories.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              {search ? '没有找到匹配的历史记录' : '暂无历史记录'}
            </div>
          ) : (
            <div className="space-y-3">
              {histories.map((history) => (
                <div
                  key={history.id}
                  onClick={() => handleView(history.id)}
                  className="bg-gray-700/50 rounded-lg p-4 hover:bg-gray-700 cursor-pointer transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-medium truncate">
                        {history.question}
                      </p>
                      <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                        <span>{formatDate(history.created_at)}</span>
                        <span className="px-2 py-0.5 bg-gray-600 rounded">
                          {history.model_ids.length} 个模型
                        </span>
                        <span className="px-2 py-0.5 bg-blue-600/30 text-blue-400 rounded">
                          {history.mode === 'round_table' ? '圆桌辩论' : '多模型互评'}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={(e) => handleDelete(history.id, e)}
                      className="p-2 text-gray-400 hover:text-red-400 transition-colors"
                      title="删除"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {selectedHistory && (
          <div className="p-4 border-t border-gray-700">
            <button
              onClick={handleLoad}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 rounded-lg font-medium transition-colors"
            >
              加载此历史到辩论
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
