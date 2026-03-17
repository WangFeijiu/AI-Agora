# 并发压力测试使用指南

本目录包含 AI 辩论系统的并发压力测试和内存泄漏检测工具。

---

## 📋 目录结构

```
tests/load/
├── load_test.py              # Locust 负载测试脚本
├── memory_profiler.py        # 内存泄漏检测脚本
├── performance_report.md     # 性能基准报告模板
├── README.md                 # 本文件
├── requirements.txt          # Python 依赖
└── reports/                  # 测试报告输出目录
    ├── logs/                 # 测试日志
    └── metrics/              # 性能指标数据
```

---

## 🚀 快速开始

### 1. 安装依赖

```bash
# 安装 Python 依赖
pip install -r requirements.txt

# 安装 Playwright（用于前端测试）
playwright install chromium
```

### 2. 启动后端服务

确保后端服务正在运行：

```bash
cd backend
uvicorn main:app --host 0.0.0.0 --port 8000
```

### 3. 启动前端服务

确保前端服务正在运行：

```bash
cd frontend
npm run dev
```

### 4. 运行负载测试

```bash
# 基础测试（10 用户，60 秒）
locust -f load_test.py --host=http://localhost:8000 --users=10 --spawn-rate=2 --run-time=60s --headless

# 压力测试（100 用户，5 分钟）
locust -f load_test.py --host=http://localhost:8000 --users=100 --spawn-rate=10 --run-time=300s --headless

# Web UI 模式（推荐）
locust -f load_test.py --host=http://localhost:8000
# 然后访问 http://localhost:8089
```

### 5. 运行内存分析

```bash
# 后端内存测试
python memory_profiler.py --backend

# 前端内存测试
python memory_profiler.py --frontend

# 长时间运行测试（1 小时）
python memory_profiler.py --long-running

# 完整测试
python memory_profiler.py --all
```

---

## 📊 测试场景

### 场景 1: 10 个模型并发流式输出

**目标**: 验证系统在高并发下的稳定性

**测试步骤**:
1. 创建会话，选择 10 个模型
2. 同时启动所有模型的流式输出
3. 监控 SSE 连接稳定性
4. 记录响应时间和错误率

**验收标准**:
- P95 响应时间 < 5 秒
- 错误率 < 1%
- SSE 连接稳定性 > 99%

---

### 场景 2: 单模型→动态扩容到 10 个模型

**目标**: 验证动态扩容功能的性能

**测试步骤**:
1. 创建单模型会话
2. 等待初始输出完成
3. 动态扩容到 10 个模型
4. 验证新模型流立即可用

**验收标准**:
- 扩容响应时间 < 2 秒
- 扩容成功率 > 99%
- 无状态丢失

---

### 场景 3: 10 个模型辩论 3 轮

**目标**: 验证辩论功能的性能和稳定性

**测试步骤**:
1. 创建多模型会话
2. 触发辩论（3 轮）
3. 验证上下文正确传递
4. 检查输出完整性

**验收标准**:
- 每轮辩论响应时间 < 10 秒
- 无模型输出丢失
- 上下文传递正确

---

### 场景 4: 完整流程（生成→辩论→汇总）

**目标**: 验证端到端业务流程

**测试步骤**:
1. 创建会话并生成初始输出
2. 触发辩论
3. 请求汇总报告
4. 验证报告结构化输出

**验收标准**:
- 端到端流程无中断
- 汇总报告格式正确
- 用户可随时中断

---

## 🔍 内存泄漏检测

### 后端内存检测

**检测目标**:
- Python 对象引用循环
- 未释放的资源（文件句柄、网络连接）
- 内存持续增长

**检测方法**:
1. 使用 `memory_profiler` 监控进程内存
2. 使用 `tracemalloc` 追踪内存分配
3. 使用 `gc` 模块检查垃圾回收

**阈值**:
- 内存增长 < 500 MB（10 轮辩论）
- 无明显内存泄漏趋势

---

### 前端内存检测

**检测目标**:
- Detached DOM 节点
- 未释放的 EventSource 连接
- JavaScript 堆内存增长

**检测方法**:
1. 使用 Playwright 监控浏览器内存
2. 使用 `performance.memory` API
3. 检测 Detached DOM 节点

**阈值**:
- 堆内存增长 < 500 MB（10 轮辩论）
- Detached DOM 节点 < 100
- EventSource 连接正确释放

---

## 📈 性能指标

### 响应时间

- **P50**: 50% 的请求响应时间
- **P95**: 95% 的请求响应时间
- **P99**: 99% 的请求响应时间

### 吞吐量

- **RPS**: 每秒请求数（Requests Per Second）
- **并发数**: 同时处理的请求数

### 错误率

- **错误率**: 失败请求数 / 总请求数 × 100%
- **超时率**: 超时请求数 / 总请求数 × 100%

### 内存使用

- **进程内存**: 后端进程占用的物理内存
- **堆内存**: 前端 JavaScript 堆内存
- **内存增长**: 相对于基线的内存增长量

---

## 🛠️ 故障排查

### 问题 1: SSE 连接频繁断开

**可能原因**:
- 网络不稳定
- 服务器负载过高
- 浏览器连接限制

**解决方案**:
1. 检查网络连接
2. 增加服务器资源
3. 实现 WebSocket 降级

---

### 问题 2: 内存持续增长

**可能原因**:
- 内存泄漏
- 缓存未清理
- 对象引用未释放

**解决方案**:
1. 使用 `memory_profiler.py` 定位泄漏点
2. 检查事件监听器是否正确移除
3. 实现虚拟滚动和分页

---

### 问题 3: 响应时间过长

**可能原因**:
- 模型 API 响应慢
- 并发控制不当
- 数据库查询慢

**解决方案**:
1. 实现超时和重试机制
2. 优化并发调度策略
3. 添加缓存层

---

## 📝 报告生成

### 自动生成报告

测试完成后，系统会自动生成以下报告：

1. **负载测试报告**: `reports/load_test_YYYYMMDD.html`
   - Locust 自动生成的 HTML 报告
   - 包含响应时间分布、RPS、错误率等

2. **内存分析报告**: `reports/memory_report_YYYYMMDD.json`
   - 后端和前端的内存快照
   - 内存增长趋势
   - Top 内存分配

3. **性能基准报告**: `performance_report.md`
   - 手动填充的性能基准报告
   - 包含所有测试场景的结果
   - 瓶颈分析和优化建议

---

## 🎯 验收标准

### 必须通过的标准

- ✅ P95 响应时间 < 5 秒
- ✅ 错误率 < 1%
- ✅ 内存增长 < 500 MB（10 轮辩论）
- ✅ SSE 连接稳定性 > 99%

### 推荐通过的标准

- ⭐ P99 响应时间 < 10 秒
- ⭐ 吞吐量 > 100 RPS
- ⭐ Detached DOM 节点 < 50
- ⭐ 长时间运行（1 小时）无性能退化

---

## 🔗 相关文档

- [系统架构文档](../../CLAUDE.md)
- [API 契约](../../contracts/API.contract.yaml)
- [状态机定义](../../contracts/types/StateEnum.py)

---

## 👥 联系方式

**负责人**: Load & Concurrency Agent
**邮箱**: load-test@aidebate.com
**Slack**: #load-testing

---

**最后更新**: 2026-03-16
**版本**: 1.0
