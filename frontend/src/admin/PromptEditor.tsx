import React, { useState, useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';

interface PromptTemplate {
  template_id: string;
  name: string;
  content: string;
  category: 'debate' | 'summary' | 'custom';
  description: string;
  variables: string[];
  created_at: string;
  updated_at: string;
  version: number;
}

interface TemplateVersion {
  version: number;
  content: string;
  created_at: string;
  created_by: string;
  change_note: string;
}

export const PromptEditor: React.FC = () => {
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<PromptTemplate | null>(null);
  const [versions, setVersions] = useState<TemplateVersion[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const monacoEditorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const [formData, setFormData] = useState({
    template_id: '',
    name: '',
    content: '',
    category: 'custom' as 'debate' | 'summary' | 'custom',
    description: '',
    variables: [] as string[]
  });

  useEffect(() => {
    loadTemplates();
  }, []);

  useEffect(() => {
    if (editorRef.current && !monacoEditorRef.current) {
      // 初始化 Monaco Editor
      monacoEditorRef.current = monaco.editor.create(editorRef.current, {
        value: formData.content,
        language: 'markdown',
        theme: 'vs-dark',
        automaticLayout: true,
        minimap: { enabled: false },
        wordWrap: 'on',
        lineNumbers: 'on',
      });

      monacoEditorRef.current.onDidChangeModelContent(() => {
        const value = monacoEditorRef.current?.getValue() || '';
        setFormData(prev => ({ ...prev, content: value }));
      });
    }

    return () => {
      monacoEditorRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (monacoEditorRef.current && selectedTemplate) {
      monacoEditorRef.current.setValue(selectedTemplate.content);
    }
  }, [selectedTemplate]);

  const loadTemplates = async () => {
    try {
      const response = await fetch('/api/admin/templates');
      const data = await response.json();
      setTemplates(data);
    } catch (error) {
      console.error('Failed to load templates:', error);
    }
  };

  const loadVersions = async (templateId: string) => {
    try {
      const response = await fetch(`/api/admin/templates/${templateId}/versions`);
      const data = await response.json();
      setVersions(data);
    } catch (error) {
      console.error('Failed to load versions:', error);
    }
  };

  const handleSelectTemplate = (template: PromptTemplate) => {
    setSelectedTemplate(template);
    setFormData({
      template_id: template.template_id,
      name: template.name,
      content: template.content,
      category: template.category,
      description: template.description,
      variables: template.variables
    });
    loadVersions(template.template_id);
  };

  const handleSaveTemplate = async () => {
    try {
      const url = selectedTemplate
        ? `/api/admin/templates/${selectedTemplate.template_id}`
        : '/api/admin/templates';

      const method = selectedTemplate ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        loadTemplates();
        setIsCreating(false);
        if (selectedTemplate) {
          loadVersions(selectedTemplate.template_id);
        }
      }
    } catch (error) {
      console.error('Failed to save template:', error);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm('确定要删除此模板吗？')) return;

    try {
      const response = await fetch(`/api/admin/templates/${templateId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        loadTemplates();
        setSelectedTemplate(null);
      }
    } catch (error) {
      console.error('Failed to delete template:', error);
    }
  };

  const handleRollback = async (version: number) => {
    if (!selectedTemplate) return;
    if (!confirm(`确定要回滚到版本 ${version} 吗？`)) return;

    try {
      const response = await fetch(
        `/api/admin/templates/${selectedTemplate.template_id}/rollback`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version })
        }
      );

      if (response.ok) {
        loadTemplates();
        loadVersions(selectedTemplate.template_id);
      }
    } catch (error) {
      console.error('Failed to rollback:', error);
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'debate': return 'bg-purple-100 text-purple-800';
      case 'summary': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="flex h-screen">
      {/* 左侧模板列表 */}
      <div className="w-80 border-r bg-gray-50 overflow-y-auto">
        <div className="p-4 border-b bg-white">
          <h2 className="text-lg font-semibold mb-3">Prompt 模板</h2>
          <button
            onClick={() => {
              setIsCreating(true);
              setSelectedTemplate(null);
              setFormData({
                template_id: '',
                name: '',
                content: '',
                category: 'custom',
                description: '',
                variables: []
              });
              monacoEditorRef.current?.setValue('');
            }}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            创建新模板
          </button>
        </div>

        <div className="p-2">
          {templates.map((template) => (
            <div
              key={template.template_id}
              onClick={() => handleSelectTemplate(template)}
              className={`p-3 mb-2 rounded cursor-pointer transition ${
                selectedTemplate?.template_id === template.template_id
                  ? 'bg-blue-100 border-blue-500 border'
                  : 'bg-white hover:bg-gray-100'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-medium">{template.name}</h3>
                <span className={`text-xs px-2 py-1 rounded ${getCategoryColor(template.category)}`}>
                  {template.category}
                </span>
              </div>
              <p className="text-sm text-gray-600 line-clamp-2">{template.description}</p>
              <div className="text-xs text-gray-500 mt-2">
                v{template.version} · {new Date(template.updated_at).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧编辑器 */}
      <div className="flex-1 flex flex-col">
        {/* 工具栏 */}
        <div className="p-4 border-b bg-white flex items-center justify-between">
          <div className="flex-1 mr-4">
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border rounded text-lg font-semibold"
              placeholder="模板名称"
            />
          </div>
          <div className="flex gap-2">
            {selectedTemplate && (
              <>
                <button
                  onClick={() => setShowVersions(!showVersions)}
                  className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
                >
                  版本历史
                </button>
                <button
                  onClick={() => handleDeleteTemplate(selectedTemplate.template_id)}
                  className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
                >
                  删除
                </button>
              </>
            )}
            <button
              onClick={handleSaveTemplate}
              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
            >
              保存
            </button>
          </div>
        </div>

        {/* 元数据 */}
        <div className="p-4 border-b bg-gray-50 flex gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium mb-1">描述</label>
            <input
              type="text"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border rounded"
              placeholder="模板描述"
            />
          </div>
          <div className="w-48">
            <label className="block text-sm font-medium mb-1">分类</label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
              className="w-full px-3 py-2 border rounded"
            >
              <option value="debate">辩论</option>
              <option value="summary">汇总</option>
              <option value="custom">自定义</option>
            </select>
          </div>
        </div>

        {/* Monaco Editor */}
        <div className="flex-1 relative">
          <div ref={editorRef} className="absolute inset-0" />
        </div>

        {/* 版本历史侧边栏 */}
        {showVersions && (
          <div className="absolute right-0 top-0 bottom-0 w-80 bg-white border-l shadow-lg overflow-y-auto">
            <div className="p-4 border-b">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">版本历史</h3>
                <button
                  onClick={() => setShowVersions(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-2">
              {versions.map((version) => (
                <div key={version.version} className="p-3 mb-2 border rounded">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">v{version.version}</span>
                    <button
                      onClick={() => handleRollback(version.version)}
                      className="text-sm px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                    >
                      回滚
                    </button>
                  </div>
                  <p className="text-sm text-gray-600 mb-1">{version.change_note}</p>
                  <p className="text-xs text-gray-500">
                    {version.created_by} · {new Date(version.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};