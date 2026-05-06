---
id: story-load-testing
title: Load & Concurrency Testing
type: feature
priority: P1
status: backlog
owner: qa-engineer, backend-dev
---

# Story: Load & Concurrency Testing

## 背景

NFR 要求支持 10 个模型同时并发、100 个并发会话。
当前未进行系统性压力测试，不确定瓶颈所在。

## 目标

建立负载测试基准，识别性能瓶颈，确保系统满足 NFR。

## 验收标准

### AC1: 并发模型测试
- 10 个模型同时流式输出无阻塞
- 首字延迟 < 3s（P95）
- 单模型输出完整时间 < 60s（P95）

### AC2: 并发会话测试
- 100 个并发会话同时运行
- 内存占用 < 4GB
- CPU 使用率 < 80%
- 无请求超时或连接断开

### AC3: 长时间运行测试
- 连续运行 5 轮辩论
- 内存增长 < 500MB
- 无内存泄漏（Detached DOM 数量稳定）

### AC4: 降级测试
- 模拟 50% 模型超时
- 剩余模型正常输出
- 会话状态稳定，不进入 ERROR

## 技术方案

### 后端负载测试 (Locust)
```python
# tests/load/locustfile.py
from locust import HttpUser, task, between

class AgoraUser(HttpUser):
    wait_time = between(1, 5)

    @task(3)
    def single_model_flow(self):
        # 创建会话 + SSE 流式读取
        pass

    @task(1)
    def multi_model_flow(self):
        # 7 模型并发
        pass

    @task(1)
    def debate_flow(self):
        # 辩论 + 汇总
        pass
```

### 内存分析
```python
# tests/load/memory_profiler.py
import tracemalloc

tracemalloc.start()
# 运行 5 轮辩论
snapshot1 = tracemalloc.take_snapshot()
# 再运行 5 轮
snapshot2 = tracemalloc.take_snapshot()
diff = snapshot2.compare_to(snapshot1, 'lineno')
```

### 前端内存测试
- Chrome DevTools Performance 面板
- Chrome DevTools Memory 面板（Heap Snapshot）
- 目标：5 轮辩论后内存增长 < 500MB

## 测试矩阵

| 场景 | 并发数 | 模型数 | 持续时间 | 目标 |
|------|--------|--------|----------|------|
| 单会话单模型 | 1 | 1 | 1min | 基准 |
| 单会话多模型 | 1 | 7 | 2min | 无阻塞 |
| 多会话单模型 | 50 | 1 | 5min | P95 < 3s |
| 多会话多模型 | 20 | 7 | 10min | 内存 < 4GB |
| 长时间运行 | 1 | 7 | 30min | 无泄漏 |

## 文件规划

```
tests/load/
├── locustfile.py           # Locust 负载测试
├── memory_profiler.py      # 内存分析
├── concurrent_session.py   # 并发会话脚本
└── results/                # 测试报告输出
```

## 预估工作量

- Locust 测试脚本: 3h
- 并发会话脚本: 2h
- 内存分析脚本: 2h
- 测试执行与分析: 4h
- **总计: ~11h**
