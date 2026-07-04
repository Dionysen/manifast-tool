## 项目结构

```
manifest-tool/
├── package.json
├── scan.js              # 扫描目录 → 生成清单
├── compare.js           # 对比两个清单
└── lib/
    ├── scanner.js       # 递归扫描
    ├── hash-pool.js     # 多线程 hash 池
    ├── hash-worker.js   # worker 线程
    ├── compare-manifests.js
    └── path-utils.js
```

**要求**：Node.js 18+

---

## 用法

### 1. 快速扫描（日常推荐，只读元数据，不读文件内容）

```powershell
cd f:\Copy\manifest-tool

# 第一次拷贝后存基准
node scan.js -r "D:\build\output" -o baseline.json

# 脚本改动后再跑拷贝，再扫一次
node scan.js -r "D:\build\output" -o current.json

# 对比
node compare.js baseline.json current.json
```

### 2. 完整扫描（含 SHA256，适合发版/CI 夜间跑）

```powershell
node scan.js -r "D:\build\output" -o baseline-full.json -m full -w 8
node compare.js baseline-full.json current-full.json --report diff-report.json
```

### 3. 参数说明

| 参数 | 说明 |
|------|------|
| `-r, --root` | 要扫描的输出目录（即 GSTCopy 的 OUTDIR） |
| `-o, --out` | 清单 JSON 输出路径 |
| `-m, --mode` | `quick`（默认）或 `full` |
| `-w, --workers` | hash 并行线程数，默认 CPU 核数 |
| `--report` | 对比结果写入详细 JSON 报告 |

**退出码**：对比一致 → `0`；有差异 → `1`（方便 CI 集成）

---

## 清单内容

每条记录包含：

- **相对路径**（统一 `/` 分隔，跨平台一致）
- **类型**：`file` / `dir` / `symlink`（空目录也会记录）
- **文件大小**（仅 file）
- **sha256**（仅 `full` 模式）

不含 LastWriteTime（拷贝验证不适用）。

---

## 与 GSTCopy.bat 集成示例

在拷贝脚本末尾加：

```bat
node "%~dp0manifest-tool\scan.js" -r "%OUTDIR%" -o "%OUTDIR%..\manifest-current.json" -m quick
node "%~dp0manifest-tool\compare.js" "%OUTDIR%..\manifest-baseline.json" "%OUTDIR%..\manifest-current.json"
```

---

## 建议使用流程

1. **日常改脚本**：用 `quick` 模式，几分钟内完成
2. **重要发版**：用 `full` + `-w 8`，内容级验证
3. **第一次**：扫一次存为 `baseline.json`，之后都与它对比