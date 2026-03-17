/**
 * StreamRenderer - 打字机效果渲染器
 *
 * 功能：
 * - 逐字符追加显示（打字机效果）
 * - 实时 Markdown 解析
 * - 支持代码高亮
 *
 * 依赖：
 * - react-markdown
 * - react-syntax-highlighter
 */

import React, { useEffect, useState, useRef } from "react";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";

export interface StreamRendererProps {
  content: string;
  isStreaming: boolean;
  typingSpeed?: number;
  enableTypingEffect?: boolean;
  className?: string;
}

export const StreamRenderer: React.FC<StreamRendererProps> = ({
  content,
  isStreaming,
  typingSpeed = 20,
  enableTypingEffect = true,
  className = "",
}) => {
  const [displayedContent, setDisplayedContent] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const contentRef = useRef(content);
  const containerRef = useRef<HTMLDivElement>(null);

  // 更新内容引用
  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  // 打字机效果
  useEffect(() => {
    if (!enableTypingEffect || !isStreaming) {
      setDisplayedContent(content);
      setCurrentIndex(content.length);
      return;
    }

    // 如果内容变长，继续打字
    if (currentIndex < content.length) {
      const timer = setTimeout(() => {
        setCurrentIndex((prev) => prev + 1);
        setDisplayedContent(content.slice(0, currentIndex + 1));
      }, typingSpeed);

      return () => clearTimeout(timer);
    }
  }, [content, currentIndex, isStreaming, enableTypingEffect, typingSpeed]);

  // 流结束时立即显示全部内容
  useEffect(() => {
    if (!isStreaming) {
      setDisplayedContent(content);
      setCurrentIndex(content.length);
    }
  }, [isStreaming, content]);

  // 自动滚动到底部
  useEffect(() => {
    if (containerRef.current && isStreaming) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [displayedContent, isStreaming]);

  return (
    <div
      ref={containerRef}
      className={`stream-renderer ${className}`}
      style={{
        maxHeight: "600px",
        overflowY: "auto",
        padding: "16px",
        lineHeight: "1.6",
      }}
    >
      <ReactMarkdown
        components={{
          code({ node, inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const language = match ? match[1] : "";

            return !inline && language ? (
              <SyntaxHighlighter
                style={vscDarkPlus}
                language={language}
                PreTag="div"
                {...props}
              >
                {String(children).replace(/\n$/, "")}
              </SyntaxHighlighter>
            ) : (
              <code
                className={className}
                style={{
                  backgroundColor: "#f5f5f5",
                  padding: "2px 6px",
                  borderRadius: "3px",
                  fontFamily: "monospace",
                }}
                {...props}
              >
                {children}
              </code>
            );
          },
          p({ children }) {
            return <p style={{ marginBottom: "12px" }}>{children}</p>;
          },
          h1({ children }) {
            return (
              <h1
                style={{
                  fontSize: "24px",
                  fontWeight: "bold",
                  marginTop: "24px",
                  marginBottom: "16px",
                }}
              >
                {children}
              </h1>
            );
          },
          h2({ children }) {
            return (
              <h2
                style={{
                  fontSize: "20px",
                  fontWeight: "bold",
                  marginTop: "20px",
                  marginBottom: "12px",
                }}
              >
                {children}
              </h2>
            );
          },
          h3({ children }) {
            return (
              <h3
                style={{
                  fontSize: "18px",
                  fontWeight: "bold",
                  marginTop: "16px",
                  marginBottom: "10px",
                }}
              >
                {children}
              </h3>
            );
          },
          ul({ children }) {
            return (
              <ul
                style={{
                  marginLeft: "20px",
                  marginBottom: "12px",
                  listStyleType: "disc",
                }}
              >
                {children}
              </ul>
            );
          },
          ol({ children }) {
            return (
              <ol
                style={{
                  marginLeft: "20px",
                  marginBottom: "12px",
                  listStyleType: "decimal",
                }}
              >
                {children}
              </ol>
            );
          },
          li({ children }) {
            return <li style={{ marginBottom: "6px" }}>{children}</li>;
          },
          blockquote({ children }) {
            return (
              <blockquote
                style={{
                  borderLeft: "4px solid #ddd",
                  paddingLeft: "16px",
                  marginLeft: "0",
                  marginBottom: "12px",
                  color: "#666",
                  fontStyle: "italic",
                }}
              >
                {children}
              </blockquote>
            );
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: "#0066cc",
                  textDecoration: "underline",
                }}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {displayedContent}
      </ReactMarkdown>

      {isStreaming && (
        <span
          className="typing-cursor"
          style={{
            display: "inline-block",
            width: "8px",
            height: "16px",
            backgroundColor: "#333",
            marginLeft: "2px",
            animation: "blink 1s infinite",
          }}
        />
      )}

      <style>{`
        @keyframes blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0; }
        }
      `}</style>
    </div>
  );
};

export default StreamRenderer;
