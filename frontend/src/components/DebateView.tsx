/**
 * 使用示例：集成 useSSE Hook、StreamRenderer 和 StreamState Store
 *
 * 此文件展示如何将三个模块组合使用，实现完整的流式渲染功能
 */

import React, { useEffect } from "react";
import { useSSE } from "../hooks/useSSE";
import { StreamRenderer } from "../components/StreamRenderer";
import { useStreamState } from "../stores/streamState";

export interface DebateViewProps {
  sessionId: string;
  sseUrl: string;
  modelIds: string[];
}

export const DebateView: React.FC<DebateViewProps> = ({
  sessionId,
  sseUrl,
  modelIds,
}) => {
  // 1. 使用 StreamState Store
  const {
    systemState,
    modelStates,
    setSessionId,
    handleSSEMessage,
    getAllModelStates,
  } = useStreamState();

  // 2. 使用 useSSE Hook
  const { state: connectionState, lastEventId, retryCount } = useSSE({
    url: sseUrl,
    enabled: true,
    maxRetries: 5,
    initialRetryDelay: 3000,
    onMessage: (payload) => {
      // 将 SSE 消息同步到 Store
      handleSSEMessage(payload);
    },
    onError: (error) => {
      console.error("SSE Error:", error);
    },
  });

  // 3. 设置会话 ID
  useEffect(() => {
    setSessionId(sessionId);
  }, [sessionId, setSessionId]);

  // 4. 获取所有模型状态
  const allModelStates = getAllModelStates();

  return (
    <div className="debate-view">
      {/* 连接状态指示器 */}
      <div className="connection-status">
        <span>连接状态: {connectionState}</span>
        <span>系统状态: {systemState}</span>
        {retryCount > 0 && <span>重试次数: {retryCount}</span>}
        {lastEventId && <span>最后事件 ID: {lastEventId}</span>}
      </div>

      {/* 模型网格布局 */}
      <div
        className="model-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(auto-fit, minmax(400px, 1fr))`,
          gap: "20px",
          padding: "20px",
        }}
      >
        {allModelStates.map((modelState) => (
          <div
            key={modelState.modelId}
            className="model-card"
            style={{
              border: "1px solid #ddd",
              borderRadius: "8px",
              padding: "16px",
              backgroundColor: "#fff",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            {/* 模型头部 */}
            <div
              className="model-header"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "12px",
                paddingBottom: "12px",
                borderBottom: "1px solid #eee",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "bold" }}>
                {modelState.modelId}
              </h3>
              <div className="model-status">
                {modelState.isStreaming && (
                  <span
                    style={{
                      color: "#0066cc",
                      fontSize: "12px",
                      fontWeight: "bold",
                    }}
                  >
                    生成中...
                  </span>
                )}
                {modelState.isComplete && (
                  <span
                    style={{
                      color: "#00aa00",
                      fontSize: "12px",
                      fontWeight: "bold",
                    }}
                  >
                    已完成
                  </span>
                )}
                {modelState.error && (
                  <span
                    style={{
                      color: "#cc0000",
                      fontSize: "12px",
                      fontWeight: "bold",
                    }}
                  >
                    错误
                  </span>
                )}
              </div>
            </div>

            {/* 流式渲染器 */}
            <StreamRenderer
              content={modelState.content}
              isStreaming={modelState.isStreaming}
              enableTypingEffect={true}
              typingSpeed={20}
            />

            {/* 模型底部信息 */}
            <div
              className="model-footer"
              style={{
                marginTop: "12px",
                paddingTop: "12px",
                borderTop: "1px solid #eee",
                display: "flex",
                justifyContent: "space-between",
                fontSize: "12px",
                color: "#666",
              }}
            >
              <span>Token: {modelState.tokenCount}</span>
              {modelState.latency && (
                <span>耗时: {(modelState.latency / 1000).toFixed(2)}s</span>
              )}
            </div>

            {/* 错误信息 */}
            {modelState.error && (
              <div
                className="model-error"
                style={{
                  marginTop: "12px",
                  padding: "12px",
                  backgroundColor: "#fff0f0",
                  border: "1px solid #ffcccc",
                  borderRadius: "4px",
                  color: "#cc0000",
                  fontSize: "14px",
                }}
              >
                错误: {modelState.error}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 空状态 */}
      {allModelStates.length === 0 && (
        <div
          style={{
            textAlign: "center",
            padding: "60px 20px",
            color: "#999",
            fontSize: "16px",
          }}
        >
          等待模型响应...
        </div>
      )}
    </div>
  );
};

export default DebateView;
