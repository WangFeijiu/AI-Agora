# 快速参考卡

## 🚀 一键运行

```bash
# 完整测试套件
python run_tests.py --all

# 仅负载测试
python run_tests.py --load-only --users=100 --duration=300s

# 仅内存测试
python run_tests.py --memory-only
```

---

## 📊 负载测试

### 基础命令

```bash
# Web UI 模式（推荐）
locust -f load_test.py --host=http://localhost:8000

# 无头模式（10 用户，60 秒）
locust -f load_test.py --host=http://localhost:8000 \
  --users=10 --spawn-rate=2 --run-time=60s --headless

# 压力测试（100 用户，5 分钟）
locust -f load_test.py --host=http://localhost:8000 \
  --users=100 --spawn-rate=10 --run-time=300s --headless
```

### 测试场景

| 场景 | 权重 | 描述 |
|------|------|------|
| 场景 1 | 3 | 10 个模型并发流式输出 |
| 场景 2 | 2 | 单模型→动态扩容到 10 个模型 |
| 场景 3 | 2 | 10 个模型辩论 3 轮 |
| 场景 4 | 1 | 完整流程（生成→辩论→汇总） |

---

## 🔍 内存分析

### 基础命令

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

### 检测指标

**后端**:
- 进程内存占用（RSS）
- Python 对象计数
- GC 统计信息
- Top 内存分配

**前端**:
- JavaScript 堆内存
- DOM 节点数量
- Detached DOM 节点
- EventSource 连接数

---

## ✅ 验收标准

| 指标 | 目标 | 命令 |
|------|------|------|
| P95 响应时间 | < 5 秒 | 自动检查 |
| 错误率 | < 1% | 自动检查 |
| 内存增长 | < 500 MB | 自动检查 |
| SSE 连接稳定性 | > 99% | 自动检查 |

---

## 📁 文件结构

```
tests/load/
├── load_test.py              # Locust 负载测试
├── memory_profiler.py        # 内存泄漏检测
├── run_tests.py              # 自动化运行器
├── example_test.py           # 使用示例
├── config.yaml               # 配置文件
├── requirements.txt          # 依赖列表
├── README.md                 # 完整文档
├── performance_report.md     # 报告模板
└── reports/                  # 报告输出
    ├── logs/                 # 测试日志
    └── metrics/              # 性能数据
```

---

## 🛠️ 故障排查

### 问题：SSE 连接失败

```bash
# 检查后端服务
curl http://localhost:8000/health

# 检查 SSE 端点
curl -N http://localhost:8000/api/session/{id}/stream
```

### 问题：内存持续增长

```bash
# 运行内存分析
python memory_profiler.py --backend

# 查看报告
cat backend_memory_report.json
```

### 问题：响应时间过长

```bash
# 降低并发数
locust -f load_test.py --users=5 --run-time=60s --headless

# 检查模型 API 延迟
# 查看 Locust 报告中的响应时间分布
```

---

## 📞 获取帮助

```bash
# 查看完整文档
cat README.md

# 运行示例测试
python example_test.py

# 查看实现报告
cat IMPLEMENTATION_REPORT.md
```

---

## 🔗 相关链接

- [Locust 文档](https://docs.locust.io/)
- [memory_profiler 文档](https://pypi.org/project/memory-profiler/)
- [Playwright 文档](https://playwright.dev/python/)

---

**版本**: 1.0.0
**更新**: 2026-03-16
