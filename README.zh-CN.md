# codex-clean

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/Merlin-Arthur05/codex-clean/blob/main/LICENSE)
[![Python](https://img.shields.io/badge/Python-3.8%2B-blue.svg)](https://www.python.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/Merlin-Arthur05/codex-clean/blob/main/CONTRIBUTING.md)
[![CI](https://github.com/Merlin-Arthur05/codex-clean/actions/workflows/ci.yml/badge.svg)](https://github.com/Merlin-Arthur05/codex-clean/actions/workflows/ci.yml)

**一个"先确认再清理"的安全工具：回收 AI 编程 Agent 自身的缓存、日志和 WAL 文件占用的磁盘空间。支持 OpenAI Codex、Claude Code、Pi、opencode、Gemini CLI、DeepSeek Harness（DSH）与 ZCode。绝不碰你的对话记录、配置和项目文件。**

[English](https://github.com/Merlin-Arthur05/codex-clean/blob/main/README.md) | 简体中文

`codex-clean` 只针对每个 Agent 家目录内部**可再生的、Agent 自己产生**的数据：临时下载、缓存、诊断日志及其预写日志（WAL），以及通过 `VACUUM` 回收的状态库空洞。对话历史、状态数据、登录凭证、配置文件和 Agent 可执行文件**一律不碰**。

| Agent | 家目录 | 选择方式 |
|---|---|---|
| **OpenAI Codex**（默认） | `~/.codex`（`CODEX_HOME`） | *（默认）* |
| **Claude Code** | `~/.claude`（`CLAUDE_HOME`） | `--target claude-code` |
| **Pi** | `~/.pi/agent`（`PI_AGENT_HOME`） | `--target pi` |
| **opencode** | `~/.local/share/opencode`（`XDG_DATA_HOME`） | `--target opencode` |
| **Gemini CLI** | `~/.gemini`（`GEMINI_CLI_HOME`） | `--target gemini` |
| **DeepSeek Harness (DSH)** | `~/.dsh`（`DSH_HOME`） | `--target dsh` |
| **ZCode** | `~/.zcode`（`ZCODE_DATA_BASE_DIR` 为上一级目录） | `--target zcode` |
| *以上全部* | — | `--target all` |

每个 Agent 的家目录都在运行时由其环境变量解析，缺失时回落到默认路径——没有任何一处硬编码到某台机器。

> 同时打包为 [Agent Skill](#安装为技能)（提供[英文](https://github.com/Merlin-Arthur05/codex-clean/blob/main/SKILL.md)与[简体中文](https://github.com/Merlin-Arthur05/codex-clean/blob/main/SKILL.zh-CN.md)两版），Codex / Claude Code / Pi 通用：说一句"清理 agent 缓存"，它会自动扫描 → 向你确认 → 再清理。

---

## 支持的 Agent

`codex-clean` 当前支持 **七个 Agent**，每个都复用同一套"扫描 -> 确认 -> 清理"流程与保护清单安全契约。新增一个 Agent 只需在 `AGENTS` 注册表里加一条记录——差异是**数据而非分支**。

| Agent | 状态 | 清理内容 |
|---|---|---|
| **OpenAI Codex** | 已支持 | `~/.codex` 临时文件、插件缓存、日志、WAL、状态库空洞 |
| **Claude Code** | 已支持 | `~/.claude` 缓存、调试日志、shell-snapshots、statsig |
| **Pi** | 已支持 | `~/.pi/agent` 缓存、临时文件、日志、调试日志 |
| **opencode** | 已支持 | `log/`、`cache/`、`tmp/`，以及 `opencode.db` 的 WAL |
| **Gemini CLI** | 已支持 | `~/.gemini` 的 `tmp/`（临时文件与已下载的可执行文件） |
| **DSH** | 已支持 | 旧启动诊断日志、可重建会话搜索索引 |
| **ZCode** | 已支持 | 旧 CLI 与桌面按日诊断日志 |

## 与"通用电脑清理"工具的区别

`codex-clean` **不是**磁盘清理器，也不整理文件。市面上（以及本机可能已装的 `qing-li-dian-nao` 之类）通用清理技能，扫的是**整台电脑**的缓存/大文件/重复文件；本工具只处理 **AI 编程 Agent 的运行时数据**，并且具备通用工具没有的能力：

| 维度 | codex-clean | 通用电脑清理 |
|---|---|---|
| 清理对象 | 仅已注册 Agent 自己的家目录（`~/.codex`、`~/.claude`、`~/.pi/agent`） | 整台电脑的磁盘/文件 |
| 独有能力 | SQLite **VACUUM + WAL checkpoint**、超大日志库备份重建 | 通用文件扫描 |
| 输出语言 | 中英双语，随客户端语言自动切换 | 单一语言 |
| 触发时机 | "Codex / Claude Code / Pi 的缓存/日志/占空间" | "清理电脑/整理文件/C盘满了" |

## 为什么需要它

AI 编程 Agent 的家目录里会不断堆积可再生数据。以 Codex（CLI / 桌面版）为例，`~/.codex` 下：

| 项目 | 作用 | 增长情况 |
|---|---|---|
| `~/.codex/.tmp` | 插件/市场的临时下载与解压 | 数百 MB |
| `~/.codex/plugins/cache` | 插件缓存（可重新下载） | 取决于装的插件 |
| `~/.codex/logs_2.sqlite` | 诊断日志库（**不是**对话历史） | 反馈中可达数 GB；WAL 还会带来 SSD 写放大 |

`logs_2.sqlite` 只存诊断日志——删除或重建它**不会影响你的聊天记录**（聊天记录在 `state_5.sqlite` / `sessions/`），这就是清理它安全的原因。同一个原则适用于所有 Agent：只有可再生数据才会进入清理范围。

## 可清理项

以下内容都位于所选 Agent 的家目录内；未列出的项一律受保护。

| Agent | 删除类（可再生） | VACUUM + WAL | 重建日志库 |
|---|---|---|---|
| **Codex** | `.tmp/`、`tmp/`、`plugins/cache/` | 6 个已知 SQLite 库 | 支持，`logs_2.sqlite` > 100 MB 时 |
| **Claude Code** | `cache/`、`debug/`、`shell-snapshots/`、`statsig/` | 自动发现 | 不适用 |
| **Pi** | `cache/`、`tmp/`、`logs/`、`pi-debug.log` | 自动发现 | 不适用 |
| **opencode** | `log/`、`cache/`、`tmp/` | `opencode.db`（WAL） | 不适用 |
| **Gemini CLI** | `tmp/` | 自动发现 | 不适用 |
| **DSH** | `logs/startup-*.log`、`cache/session-search/` 中的指定索引文件 | 不适用 | 不适用 |
| **ZCode** | `cli/log/zcode-YYYY-MM-DD.jsonl`、`v2/logs/YYYY-MM-DD.log` | 不适用 | 不适用 |

- **VACUUM** 执行 `PRAGMA wal_checkpoint(TRUNCATE)` + `VACUUM`：保留数据，只回收空间。
- **自动发现**指扫描时用通配符在 Agent 家目录下查找 `*.sqlite` / `*.sqlite3` / `*.db`，而不是依赖硬编码清单。若某 Agent 没有数据库，该参数会提示"不适用"而非报错。
- Codex 的 `logs_2.sqlite` **只存诊断日志**——重建它绝不会影响聊天记录（聊天记录在 `state_5.sqlite` / `sessions/`）。

## 绝不触碰

各 Agent 由注册表强制维护的保护清单：

- **Codex** —— `bin/`、`runtimes/`、`sessions/`、`config.toml`、`auth.json`、`skills/`、`rules/`、`model-catalogs/`、`backups/`
- **Claude Code** —— `projects/`（你的对话）、`memory/`、`plugins/`、`skills/`、`settings.json`、`config.json`、`sessions/`、`ide/`、`history.jsonl`
- **Pi** —— `sessions/`（对话）、`skills/`、`npm/`（**用户已安装的包**）、`git/`、`bin/`、`tools/`、`prompts/`、`themes/`、`settings.json`、`trust.json`、`auth.json`、`models.json`、`AGENTS.md`、`SYSTEM.md`
- **opencode** —— `repos/`（用户克隆的仓库）、`config/`、`state/`（锁文件）、`auth.json`
- **Gemini CLI** —— `settings.json`、`oauth_creds.json`、`google_accounts.json`、`trustedFolders.json`、`commands/`、`skills/`、`agents/`、`policies/`，以及与之共用 `~/.gemini` 的聊天历史——只有 `tmp/` 可再生，其余全部保护
- **DSH** —— 会话文件、`storages/`（包括会话投影）、`profiles/`、凭据、插件与技能均保留；搜索索引是独立可重建的副本。
- **ZCode** —— 会话 SQLite、任务/工具输出、附件、缓存、插件、配置与凭据全部保留。官方将通用缓存/工具输出列为暂不可删，不能仅凭目录名判断。
- **所有 Agent** —— 状态库**内部的数据**（只 VACUUM，绝不删除），以及你的项目文件与工作目录

### 已知限制

以下是这些 Agent 自身的客观约束，经核实确认，并非本工具的能力缺失。

- **`--rebuild-logs`（Claude Code、Pi）** —— 不适用。两者都没有"超大诊断日志库"这一概念；它们的日志是普通文件（Claude 为 `debug/`，Pi 为 `logs/` 与 `pi-debug.log`），已在删除白名单中。该参数会打印"不适用"提示，而不是报错。
- **`--vacuum`（Claude Code、Pi）** —— **并非**被硬编码为不支持。两者都不声明固定的库清单，而是由扫描时自动发现（见上）。当前核实：`~/.claude` 下为 0 个此类文件，因此参数提示"不适用"；若将来版本引入数据库，VACUUM 会**自动生效，无需改代码**。
- **opencode 的路径在 Windows 上出人意料**。opencode 用 `xdg-basedir@5.1.0` 解析目录，而该版本**没有** macOS/Windows 回落，因此 XDG 根在**所有平台**上都被原样使用：数据目录是 `~/.local/share/opencode`，而**不是** `%LOCALAPPDATA%`。它的缓存与临时目录又分属另外的根（`XDG_CACHE_HOME` 与系统临时目录），这正是注册表需要为该 Agent 支持多根的原因。
- **Pi 的可清理项是"尽力而为"**。Pi 源码只记载了 `~/.pi/agent` 下的用户数据（`sessions/`、`skills/`、`npm/` 为用户安装包、`extensions/` 以及配置文件）。`cache/` / `tmp/` / `logs/` 因其普遍可再生而纳入，且**仅当实际存在时**才会处理；保护清单确保用户数据绝不会被碰。

- **DSH 与 ZCode**：只匹配官方源码明确的诊断文件名，以及 DSH 搜索索引的 64 位十六进制 SHA-256 文件名及 WAL/SHM。默认保留最近 24 小时修改的文件，日期日志再保留当天及未来日期；`--age N` 可进一步收窄。DSH 索引及其伴随文件必须整组过期，请在完全退出 DSH 后清理；若进程检查发现 DSH 仍运行，即使 `--yes` 也会跳过索引清理（显式使用 `--ignore-running` 除外）；搜索时会重建索引，耗时可能增加。两者都不支持会话数据库 VACUUM 或日志库重建。ZCode 默认检查 `~/.zcode`，设置 `ZCODE_DATA_BASE_DIR=/x` 则检查 `/x/.zcode`；不自动跟踪 GUI 自定义路径、其他 CLI 日志路径或 beta 目录。若使用不同的数据/CLI 路径，可分开扫描对应根目录。
  - 依据：[DSH home 路径](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/util/home-paths/src/index.ts)、[DSH 启动日志](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/apps/cli/src/startup-diagnostics.ts)、[DSH 搜索索引](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/session-search/session-search-sqlite/README.md)、[ZCode 存储清理分类](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/services/src/storage/domain/storageCatalog.ts)、[CLI 日志](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/adapters/src/logging/index.ts)、[桌面日志](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/desktop/src/main/logger.ts)。

## macOS 支持

同一套纯 Python CLI 支持 Apple Silicon（arm64）与 Intel（x86_64）Mac，
也支持 Windows 和 Linux。CI 覆盖两种 Mac 架构，并验证全部七种 Agent、
安装后的 CLI 与 Pi 扩展。

- CLI 和桌面 Agent 使用上表所列的数据目录。opencode 使用 XDG 数据与缓存
  目录和系统临时目录（包括 macOS 的用户级 `TMPDIR`），不使用 `~/Library`
  作为其数据根目录。
- 运行进程检测支持含空格的 macOS App bundle 可执行文件路径，但仍属于尽力
  检测。清理前请用 **Cmd+Q** 完全退出目标 Agent。默认用户目录不需要
  `sudo`、完全磁盘访问权限或辅助功能权限。
- 清理白名单保持不变：**不会**扫描 `~/Library/Application Support`、
  `~/Library/Caches`、应用程序包、钥匙串、系统缓存或任意桌面应用配置。

## 安装

macOS 用户如果已安装 [Homebrew](https://brew.sh/)，先安装
[pipx](https://pipx.pypa.io/stable/how-to/install-pipx.html)：

```bash
brew install pipx
pipx ensurepath
```

重新打开终端后执行下文安装命令。macOS/Linux 直接运行脚本时，请将示例
中的 `python` 替换为 `python3`，要求 Python 3.8+。

### 通过 pipx 安装 CLI（推荐）

安装后的命令为 `agent-cache-clean`，支持上述七种 Agent。PyPI 的
`codex-clean` 包名属于另一个项目，**不要**将其当作本工具安装。

通过 [PyPI](https://pypi.org/project/agent-cache-clean/) 安装：

```bash
pipx install agent-cache-clean
agent-cache-clean --scan
```

也可以直接安装本仓库 GitHub Release 提供的 wheel：

```bash
pipx install https://github.com/Merlin-Arthur05/codex-clean/releases/download/v1.11.1/agent_cache_clean-1.11.1-py3-none-any.whl
agent-cache-clean --scan
```

已有虚拟环境时，也可以用 `python -m pip install <wheel-url>` 安装同一个 wheel。
下文用法示例中的 `python scripts/codex_clean.py` 均可替换为 `agent-cache-clean`。

### 从源码运行（保持不变）

```bash
git clone https://github.com/Merlin-Arthur05/codex-clean.git
cd codex-clean
python scripts/codex_clean.py --scan
```

纯 Python 3.8+ 标准库实现，零依赖。

## 用法

```bash
# 1. 只读扫描（默认，安全）——列出可回收项及大小
python scripts/codex_clean.py --scan

# 2. 交互清理：逐项确认后才执行
python scripts/codex_clean.py --clean

# 3. 非交互：清理所有安全项
python scripts/codex_clean.py --clean --yes

# 4. 推荐全量清理：连 SQLite 库一起 VACUUM
python scripts/codex_clean.py --clean --yes --vacuum

# 5. 顺带重建超大日志库（>100MB，会先备份）
python scripts/codex_clean.py --clean --yes --rebuild-logs

# 6. 只清理 7 天前遗留的临时文件（保留近期文件）
python scripts/codex_clean.py --scan --age 7

# 7. 指定 Agent（Codex 为默认）
python scripts/codex_clean.py --scan --target claude-code
python scripts/codex_clean.py --scan --target pi

# 8. 一次巡检所有 Agent
python scripts/codex_clean.py --scan --target all

# 9. 机器可读输出（含每项的"将要执行什么"预览）
python scripts/codex_clean.py --scan --json

# 10. 指定输出语言：en | zh | auto（默认自动）
python scripts/codex_clean.py --scan --lang zh

# 11. 跳过或只保留指定项（项名或 agent:项名，逗号分隔）
python scripts/codex_clean.py --scan --target all --exclude "state-db,pi-cache"
python scripts/codex_clean.py --scan --target all --only claude-cache

# 12. 预演清理，不做任何改动
python scripts/codex_clean.py --clean --dry-run --target codex

# 13. 查看支持的 Agent 及其能力
python scripts/codex_clean.py --list-targets

# 14. 清理 opencode
python scripts/codex_clean.py --scan --target opencode

# 15. 跳过进程占用检查（无人值守任务用）
python scripts/codex_clean.py --clean --yes --ignore-running

# 16. 打印版本号
python scripts/codex_clean.py --version

# 17. 使用配置文件（见下文“配置文件”一节）
python scripts/codex_clean.py --scan --config ~/.config/codex-clean/config.json

# 17. 自动化：可回收达到 500 MB 时以退出码 3 返回
python scripts/codex_clean.py --scan --check 500
```

### `--age N` 按文件年龄过滤

加上 `--age N` 后，删除类项目**只处理修改时间在 N 天之前的文件**，较新的文件保留不动。适合不想清空整个缓存、只想清掉长期堆积垃圾的场景，也避免误删 Agent 正在使用的近期缓存。

- 扫描时：`size` 显示的是**符合条件的**（即可回收的）大小，`total_size` 显示目录总大小
- 清理时：只删除够老的文件，并顺带清掉因此变空的目录
- 只对删除类生效；VACUUM / 重建类不受影响（它们只收缩已有数据库，不涉及文件新旧）

### `--json` 输出格式

**扫描模式**（`--scan --json`）返回数组，每项在 `name`/`kind`/`size` 等稳定字段之外，附带将执行动作的预览：

```jsonc
{
  "name": "tmp", "kind": "delete", "path": "...", "size": "200.0 KB",
  "age_filter_days": 7,
  "eligible_bytes": 204800, "eligible_files": 1, "total_files": 2,
  "total_size": "230.0 KB",
  "planned_action": {
    "type": "delete", "target": "...",
    "reclaimable_bytes": 204800, "reclaimable": "200.0 KB",
    "reversible": false, "confirm_required": true, "age_filter_days": 7
  },
  "safe": true
}
```

**清理模式**（`--clean --yes --json`）返回报告对象，核心是**预估 vs 实际**的对比：

```jsonc
{
  "ok": true, "dry_run": false, "version": "1.6.0",
  "estimated_bytes": 215040, "actual_freed_bytes": 204800, "delta_bytes": -10240,
  "items": [
    { "name": "tmp", "kind": "delete", "status": "ok",
      "estimated_bytes": 204800, "actual_bytes": 204800, "message": "..." }
  ],
  "protected_untouched": ["sessions", "config.toml", "auth.json", "..."]
}
```

> `--clean --json` 必须与 `--yes` 同用（JSON 模式无法交互确认）。

VACUUM 的 `actual_bytes` 是**实测收缩量**（`VACUUM` 前后主库 + WAL + SHM 的体积差），不是估算——所以你看到的差值就是真实收益与预估的偏差。

### 输出语言

面向用户的文本（扫描列表、确认提示、结果、命令行帮助）均已本地化。解析顺序：
`--lang` 参数 → `CODEX_CLEAN_LANG` 环境变量 → `LANG`/`LC_ALL` → 操作系统 UI 语言 → 英文。

因此在中文客户端里直接 `CODEX_CLEAN_LANG=zh` 或 `--lang zh` 即可；英文环境默认英文。
`--json` 输出保留稳定的 `name`/`kind` 键供机器解析，仅 `desc`/`action` 字段随语言本地化。

### 进程占用检查

清理前，工具会检查所选 Agent 是否仍在运行。运行中的进程可能仍持有被删文件的句柄，磁盘空间要等它退出后才真正释放。命中时仅打印告警——`--json` 模式下输出到 stderr，以保证 stdout 可被解析。交互模式会请你确认；`--yes` 则告警并继续，但检测到 DSH 运行时会跳过其搜索索引清理。用 `--ignore-running` 可完全跳过该检查。检测为尽力而为且仅用标准库（Windows 用 `tasklist`，Linux 读 `/proc`，macOS 用 `ps`）：若检测失败则不上报任何结果，清理照常进行。

### 符号链接与如实上报

把这个工具指向一个目录时，有两条保证值得了解：

- **绝不跟随符号链接。** 软链按链接本身计量，且在统计时被跳过，因此绝不会用"家目录之外的
  目标大小"来虚报可回收空间。删除一棵目录树时，删除的是链接本身，而不是它指向的数据。
- **报告是实测而非估算。** `actual_bytes` 是删除前后的真实体积差。若有内容无法删除
  （典型情况是 Agent 仍在运行、持有文件句柄），该项会被标记为 `failed`，
  未删掉的部分**不会**计入已释放空间，进程以退出码 **4** 而非 `0` 结束，便于计划任务判断。

### 性能

目录遍历使用 `os.scandir` 而非 `os.walk`，直接复用操作系统读取目录时已返回的条目信息，
省去每个文件一次独立 `stat` —— 在 Windows 上对一棵 12000 文件的缓存树实测**快约 30 倍**。

> **最佳实践**：执行 `--clean` 前**完全退出目标 Agent**，避免进程仍持有被删文件的句柄——否则磁盘空间要等进程退出后才真正释放。

## 安装为技能

`codex-clean` 提供英文（`SKILL.md`）和简体中文（`SKILL.zh-CN.md`）两份技能说明，遵循 **Agent Skills 开放标准**。每个技能目录只选择一种语言安装为生效的 `SKILL.md`，并一同复制 `scripts/` 中的 Python 脚本。

| Agent | 安装路径（全新安装） | 调用方式 |
|---|---|---|
| **Codex** | `~/.agents/skills/codex-clean/` | 说"清理 Codex 缓存" |
| **Claude Code** | `~/.claude/skills/codex-clean/` | **`/codex-clean`** |
| **Pi** | `~/.pi/agent/skills/codex-clean/` | 说"清理 agent 缓存" |

请在仓库根目录执行以下命令。如需英文版，将复制命令的**源文件** `SKILL.zh-CN.md` 换为 `SKILL.md`，目标文件名始终为 `SKILL.md`。若此前已安装在 `~/.codex/skills/codex-clean/`，请沿用原路径而非重复安装。参见 [Codex 当前技能目录说明](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills)。

```bash
# Codex
mkdir -p ~/.agents/skills/codex-clean
cp SKILL.zh-CN.md ~/.agents/skills/codex-clean/SKILL.md
cp -r scripts ~/.agents/skills/codex-clean/

# Claude Code —— 目录名即斜杠命令
mkdir -p ~/.claude/skills/codex-clean
cp SKILL.zh-CN.md ~/.claude/skills/codex-clean/SKILL.md
cp -r scripts ~/.claude/skills/codex-clean/

# Pi
mkdir -p ~/.pi/agent/skills/codex-clean
cp SKILL.zh-CN.md ~/.pi/agent/skills/codex-clean/SKILL.md
cp -r scripts ~/.pi/agent/skills/codex-clean/
```

之后直接开口即可——Agent 会读取本技能、扫描，并在清理前与你确认。

## 安装为 Pi 包

本仓库同时是一个 Pi 包（`package.json` 中带 `pi` 清单），因此 Pi 还能获得原生工具与斜杠命令，而不只是技能：

```bash
pi install git:github.com/Merlin-Arthur05/codex-clean
```

将注册：

- **工具** —— `agent_cache_scan`、`agent_cache_clean`、`agent_cache_targets`
- **命令** —— `/clean-agents`（扫描 → 确认 → 清理）

该扩展是一层薄封装，实际调用同一个 Python 脚本，因此在各 Agent 中行为完全一致。它会在运行时探测 `python3` / `py -3` / `python`，无需固定解释器路径。macOS 上若 PATH 中没有可用的 Python 3.8+，还会尝试 Homebrew 的标准路径。也可通过 `CODEX_CLEAN_PYTHON` 指定解释器的完整路径（支持空格）。

## 路线图

- WAL 增长看护（定期扫描提醒）。
- 可选的 Windows 计划任务自集成（严格 opt-in）—— [#7](https://github.com/Merlin-Arthur05/codex-clean/issues/7)。
- Claude Code `projects/` 对话 JSONL 的 **opt-in** 按年龄清理（显式开关 + 逐项确认，绝不默认开启）。
- 删除失败必须如实上报，不得报成功 —— [#15](https://github.com/Merlin-Arthur05/codex-clean/issues/15)。
- 明确的符号链接策略 —— [#16](https://github.com/Merlin-Arthur05/codex-clean/issues/16)。
- 配置文件支持（JSON / INI）—— [#17](https://github.com/Merlin-Arthur05/codex-clean/issues/17)。
- 更多 Agent（Gemini CLI 等）—— [#18](https://github.com/Merlin-Arthur05/codex-clean/issues/18)。
- 支持通过 pipx / pip 安装 —— [#20](https://github.com/Merlin-Arthur05/codex-clean/issues/20)。

以上均跟踪于 [项目看板](https://github.com/users/Merlin-Arthur05/projects/3)。

## 配置文件

所有命令行参数都可以写进一个 JSON 配置文件，便于计划任务使用：

```json
{
  "lang": "zh",
  "target": "all",
  "age": 7,
  "exclude": ["codex:tmp"],
  "protected": ["my-own-notes"]
}
```

优先级为 **命令行参数 > 环境变量 > 配置文件 > 内置默认值**。用 `--config PATH` 指定文件；
不指定时的默认位置是 Windows 的 `%APPDATA%\codex-clean\config.json`，其他系统为
`$XDG_CONFIG_HOME/codex-clean/config.json`（即 `~/.config/codex-clean/config.json`）。
`CODEX_CLEAN_CONFIG` 可覆盖该路径。默认位置的文件不存在会被忽略；而**显式指定**的文件
必须存在，否则以退出码 **2** 结束。

**配置文件无法扩大删除范围。** 可清理集合只来自 `AGENTS` 注册表，配置文件只能
**收窄**它（`only` / `exclude`）或**增加**保护项（`protected` 与各 Agent 自身清单
取并集，而不是替换）。未知的键——以及任何看起来可能引入删除目标的键——都会被忽略并在
stderr 给出告警。这是安全属性而非整洁性要求：一个过期或拼错的键，绝不该触及注册表
尚未认定为可再生的数据。

## 过滤、演练与自动化

| 参数 | 作用 |
|---|---|
| `--target all` | 一次巡检全部已注册的 agent |
| `--exclude LIST` | 按 `项名` 或 `agent:项名` 跳过（逗号分隔） |
| `--only LIST` | 只保留列出的项（`--exclude` 的反义） |
| `--dry-run` | 打印 `--clean` 将要执行的计划，不做任何改动 |
| `--list-targets` | 打印支持的 agent、其数据目录与能力 |
| `--check N` | 可回收空间达到 N MB 时以退出码 **3** 返回（0=关闭） |

说明：

- 过滤只能**收窄**白名单。受保护项从来不在扫描结果里，因此任何模式都无法把它"放回"。
- `--dry-run` 复用 `--json` 扫描输出中已有的 `planned_action` 数据，
  所以预演与真实执行描述的是同一批动作。
- 退出码：`0` 正常，`2` 参数错误，`3` 可回收量达到 `--check` 阈值，
  `4` 清理未完全成功（有路径未能删除）。

## 测试

```bash
python tests/test_codex_clean.py          # 110 项回归检查，仅用标准库
node   tests/test_pi_extension.mjs        # Pi 扩展加载测试（未装 Pi 时自动跳过）
```

Python 测试通过把各 Agent 的家目录环境变量指向临时目录，永远不会触碰真实的 agent 数据。

## 许可

[MIT](https://github.com/Merlin-Arthur05/codex-clean/blob/main/LICENSE) © Merlin-Arthur05

## 贡献

见 [CONTRIBUTING.md](https://github.com/Merlin-Arthur05/codex-clean/blob/main/CONTRIBUTING.zh-CN.md)（[English](https://github.com/Merlin-Arthur05/codex-clean/blob/main/CONTRIBUTING.md)）。欢迎 PR——但安全契约是硬红线：不引入破坏性默认值、受保护项必须始终受保护、只用标准库。
