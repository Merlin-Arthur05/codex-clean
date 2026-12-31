# codex-clean

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/Merlin-Arthur05/codex-clean/blob/main/LICENSE)
[![Python](https://img.shields.io/badge/Python-3.8%2B-blue.svg)](https://www.python.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/Merlin-Arthur05/codex-clean/blob/main/CONTRIBUTING.md)
[![CI](https://github.com/Merlin-Arthur05/codex-clean/actions/workflows/ci.yml/badge.svg)](https://github.com/Merlin-Arthur05/codex-clean/actions/workflows/ci.yml)

**A safe, confirm-before-clean tool that frees disk space from AI coding agents' cache, logs, and WAL files. Supports OpenAI Codex, Claude Code, Pi, opencode, Gemini CLI, DeepSeek Harness (DSH), and ZCode. Never touches your conversations, configs, or projects.**

[English](https://github.com/Merlin-Arthur05/codex-clean/blob/main/README.md) | [简体中文](https://github.com/Merlin-Arthur05/codex-clean/blob/main/README.zh-CN.md)

`codex-clean` targets only the regenerable, self-produced data inside each agent's home directory — temporary downloads, caches, diagnostic logs and their write-ahead-logs, plus bloat in state databases via `VACUUM`. Conversation history, state data, authentication, configuration, and agent executables are **never** touched.

| Agent | Home | Select with |
|---|---|---|
| **OpenAI Codex** (default) | `~/.codex` (`CODEX_HOME`) | *(default)* |
| **Claude Code** | `~/.claude` (`CLAUDE_HOME`) | `--target claude-code` |
| **Pi** | `~/.pi/agent` (`PI_AGENT_HOME`) | `--target pi` |
| **opencode** | `~/.local/share/opencode` (`XDG_DATA_HOME`) | `--target opencode` |
| **Gemini CLI** | `~/.gemini` (`GEMINI_CLI_HOME`) | `--target gemini` |
| **DeepSeek Harness (DSH)** | `~/.dsh` (`DSH_HOME`) | `--target dsh` |
| **ZCode** | `~/.zcode` (`ZCODE_DATA_BASE_DIR` is its parent) | `--target zcode` |
| *all of the above* | — | `--target all` |

Each agent's home is resolved at runtime from its environment variable, falling back to the default path — nothing is hardcoded to one machine.

> Also packaged as an [Agent Skill](#install-as-a-skill) (available in [English](https://github.com/Merlin-Arthur05/codex-clean/blob/main/SKILL.md) and [简体中文](https://github.com/Merlin-Arthur05/codex-clean/blob/main/SKILL.zh-CN.md)) for Codex, Claude Code, and Pi: say *"clean my agent cache"* and it runs scan-confirm-clean for you.

---

## Supported agents

`codex-clean` handles **seven agents** today, each with the same scan -> confirm -> clean flow and protected-list safety contract. Adding another is a single entry in the `AGENTS` registry — differences are **data, not branches**.

| Agent | Status | What gets cleaned |
|---|---|---|
| **OpenAI Codex** | Supported | `~/.codex` tmp, plugin cache, logs, WAL, state-DB bloat |
| **Claude Code** | Supported | `~/.claude` cache, debug, shell-snapshots, statsig |
| **Pi** | Supported | `~/.pi/agent` cache, tmp, logs, debug log |
| **opencode** | Supported | `log/`, `cache/`, `tmp/`, and `opencode.db` WAL |
| **Gemini CLI** | Supported | `~/.gemini` `tmp/` (scratch files and downloaded binaries) |
| **DSH** | Supported | Old startup diagnostics and disposable session-search index |
| **ZCode** | Supported | Old CLI and desktop daily diagnostic logs |

## Not a generic computer cleaner

`codex-clean` does **not** scan your disk, organize files, or clean your whole
machine. Generic cleanup skills (e.g. `qing-li-dian-nao`) target the entire
computer; this tool targets the runtime data of **AI coding agents**, and adds
capabilities generic cleaners don't have:

| Dimension | codex-clean | Generic computer cleanup |
|---|---|---|
| Scope | Only registered agents' own homes (`~/.codex`, `~/.claude`, `~/.pi/agent`) | Whole-machine disk / files |
| Unique capability | SQLite **VACUUM + WAL checkpoint**, oversized log-DB rebuild | Generic file scanning |
| Output language | Bilingual (en/zh), follows client language | Single language |
| Trigger | "Codex / Claude Code / Pi cache, logs, disk usage" | "clean my computer / organize files / disk full" |

## Why

AI coding agents accumulate regenerable data in their home directory that grows without bound. Codex is a good example (CLI/Desktop), under `~/.codex`:

| Item | Role | Growth |
|---|---|---|
| `~/.codex/.tmp` | Temp downloads / extracted plugins | Hundreds of MB |
| `~/.codex/plugins/cache` | Plugin cache (re-downloadable) | Depends on plugins |
| `~/.codex/logs_2.sqlite` | Diagnostic log DB (**not** conversation history) | Reported to reach GBs; WAL adds SSD write amplification |

`logs_2.sqlite` only contains diagnostic logs — deleting or rebuilding it does **not** affect your chat history (that lives in `state_5.sqlite` / `sessions/`), which is why cleaning it is safe. The same principle applies to every agent: only regenerable data is ever in scope.

## What it cleans

Everything below sits inside the selected agent's home. Anything not listed is protected.

| Agent | Deleted (regenerable) | VACUUM + WAL | Rebuild log DB |
|---|---|---|---|
| **Codex** | `.tmp/`, `tmp/`, `plugins/cache/` | 6 known SQLite DBs | yes, if `logs_2.sqlite` > 100 MB |
| **Claude Code** | `cache/`, `debug/`, `shell-snapshots/`, `statsig/` | auto-discovered | not applicable |
| **Pi** | `cache/`, `tmp/`, `logs/`, `pi-debug.log` | auto-discovered | not applicable |
| **opencode** | `log/`, `cache/`, `tmp/` | `opencode.db` (WAL) | not applicable |
| **Gemini CLI** | `tmp/` | auto-discovered | not applicable |
| **DSH** | `logs/startup-*.log`, specific files in `cache/session-search/` | not applicable | not applicable |
| **ZCode** | `cli/log/zcode-YYYY-MM-DD.jsonl`, `v2/logs/YYYY-MM-DD.log` | not applicable | not applicable |

- **VACUUM** runs `PRAGMA wal_checkpoint(TRUNCATE)` + `VACUUM`: data is preserved, only space is reclaimed.
- **Auto-discovered** means the scan globs `*.sqlite` / `*.sqlite3` / `*.db` in the agent's home at scan time, rather than relying on a hardcoded list. If an agent has no databases, the flag reports "not applicable" instead of failing.
- Codex's `logs_2.sqlite` holds **diagnostic logs only** — rebuilding it never touches chat history (that lives in `state_5.sqlite` / `sessions/`).

## What it NEVER touches

Every agent's own protected set, enforced by the registry:

- **Codex** — `bin/`, `runtimes/`, `sessions/`, `config.toml`, `auth.json`, `skills/`, `rules/`, `model-catalogs/`, `backups/`
- **Claude Code** — `projects/` (your conversations), `memory/`, `plugins/`, `skills/`, `settings.json`, `config.json`, `sessions/`, `ide/`, `history.jsonl`
- **Pi** — `sessions/` (conversations), `skills/`, `npm/` (**user-installed packages**), `git/`, `bin/`, `tools/`, `prompts/`, `themes/`, `settings.json`, `trust.json`, `auth.json`, `models.json`, `AGENTS.md`, `SYSTEM.md`
- **opencode** — `repos/` (cloned user repos), `config/`, `state/` (lock files), `auth.json`
- **Gemini CLI** — `settings.json`, `oauth_creds.json`, `google_accounts.json`, `trustedFolders.json`, `commands/`, `skills/`, `agents/`, `policies/`, and the chat history that shares `~/.gemini` — only `tmp/` is regenerable, so everything else is protected
- **DSH** — session records, `storages/` (including session projections), `profiles/`, credentials, installed plugins and skills remain protected; the search index is a separate disposable copy.
- **ZCode** — session databases, task/tool outputs, attachments, general caches, plugins, configuration and credentials are never cleaned. Upstream explicitly classifies generic caches/tool outputs as not cleanable.
- **All agents** — data *inside* state databases (VACUUM only, never deletion), and your project files & work directories

### Known limitations

Verified constraints of the agents themselves, not gaps in the tool.

- **`--rebuild-logs` (Claude Code, Pi)** — not applicable. Neither has an oversized *diagnostic log database*; their logs are plain files (`debug/` for Claude, `logs/` + `pi-debug.log` for Pi) that are already in the delete whitelist. The flag prints a "does not apply" note instead of failing.
- **`--vacuum` (Claude Code, Pi)** — *not* hardcoded as unsupported. Both declare no fixed DB list and let the scan discover databases (see above). Verified: zero such files under `~/.claude`, so the flag reports "not applicable" and starts working automatically if a future release ships one.
- **opencode's paths surprise people on Windows.** opencode resolves its directories with `xdg-basedir@5.1.0`, which has **no** macOS/Windows fallback, so the XDG roots are used verbatim on every platform: the data directory is `~/.local/share/opencode`, *not* `%LOCALAPPDATA%`. Its cache and temp directories live under separate roots (`XDG_CACHE_HOME` and the OS temp dir), which is why the registry supports multiple roots for this agent.
- **Pi's cleanable set is best-effort.** Pi's own source documents only user data under `~/.pi/agent` (`sessions/`, `skills/`, `npm/` = user-installed packages, `extensions/`, plus settings). `cache/` / `tmp/` / `logs/` are offered because they are universally regenerable and are only touched if they actually exist; the protected list guarantees user data never is.

- **DSH and ZCode**: only verified diagnostic filenames and DSH's SHA-256-named disposable SQLite search index files (including WAL/SHM) are eligible. Files modified within the last 24 hours are always preserved, dated logs also preserve today/future dates, and `--age N` can narrow further. All files in a search-index group must be old; completely quit DSH first. If the best-effort process probe detects DSH, index cleanup is skipped even with `--yes` (unless `--ignore-running` was explicitly set). Search rebuilds its index as needed, which may take time. Neither target supports VACUUM of session databases or log-DB rebuild. ZCode scans `~/.zcode` by default, or `/x/.zcode` when `ZCODE_DATA_BASE_DIR=/x`; it does not auto-discover custom GUI paths, alternate CLI logger paths or beta directories. Scan different roots separately when needed.
  - Sources: [DSH home paths](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/util/home-paths/src/index.ts), [DSH startup diagnostics](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/apps/cli/src/startup-diagnostics.ts), [DSH search index](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/session-search/session-search-sqlite/README.md), [ZCode storage catalog](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/services/src/storage/domain/storageCatalog.ts), [CLI logger](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/adapters/src/logging/index.ts), [desktop logger](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/desktop/src/main/logger.ts).

## macOS support

The same pure-Python CLI runs on Apple Silicon (arm64) and Intel (x86_64)
Macs, as well as Windows and Linux. CI covers both Mac architectures and
exercises all seven targets, the installed CLI, and the Pi extension.

- CLI and desktop agents use the same documented agent data roots shown
  above. opencode uses XDG data/cache paths and the OS temporary directory
  (including macOS's per-user `TMPDIR`); it does not use `~/Library` as its data root.
- The running-process check recognizes app-bundle executable paths, including
  spaces. It is best-effort: fully quit the selected agent with **Cmd+Q**
  before cleaning. No `sudo`, Full Disk Access, or Accessibility permission
  is needed for the default user-owned roots.
- The whitelist is deliberately unchanged. The tool does **not** scan
  `~/Library/Application Support`, `~/Library/Caches`, app bundles,
  Keychain, system caches, or arbitrary desktop app profiles.

## Install

On macOS, with [Homebrew](https://brew.sh/) already installed, set up
[pipx](https://pipx.pypa.io/stable/how-to/install-pipx.html) first:

```bash
brew install pipx
pipx ensurepath
```

Open a new Terminal tab, then use the installation commands below. If using
the standalone script on macOS or Linux, use `python3` in place of
`python` in the examples. Python 3.8+ is required.

### Install the CLI with pipx (recommended)

The installed command is `agent-cache-clean`, for all seven supported agents.
The PyPI name `codex-clean` belongs to an unrelated project; do **not** install it
expecting this tool.

Install from [PyPI](https://pypi.org/project/agent-cache-clean/):

```bash
pipx install agent-cache-clean
agent-cache-clean --scan
```

Or install our wheel directly from the GitHub release:

```bash
pipx install https://github.com/Merlin-Arthur05/codex-clean/releases/download/v1.11.1/agent_cache_clean-1.11.1-py3-none-any.whl
agent-cache-clean --scan
```

With an existing virtual environment, the same wheel URL can be installed via
`python -m pip install <wheel-url>`. All usage examples below also work by
replacing `python scripts/codex_clean.py` with `agent-cache-clean`.

### Run from source (unchanged)

```bash
git clone https://github.com/Merlin-Arthur05/codex-clean.git
cd codex-clean
python scripts/codex_clean.py --scan
```

Pure standard-library Python 3.8+. No dependencies.

## Usage

```bash
# 1. Read-only scan (safe default) — shows what can be reclaimed
python scripts/codex_clean.py --scan

# 2. Interactive: confirm each item before cleaning
python scripts/codex_clean.py --clean

# 3. Non-interactive: clean all safe items
python scripts/codex_clean.py --clean --yes

# 4. Recommended full cleanup: also VACUUM the SQLite DBs
python scripts/codex_clean.py --clean --yes --vacuum

# 5. Also rebuild an oversized log DB (>100 MB, backs up first)
python scripts/codex_clean.py --clean --yes --rebuild-logs

# 6. Only clean temp files older than 7 days (keeps recent files)
python scripts/codex_clean.py --scan --age 7

# 7. Pick an agent (Codex is the default)
python scripts/codex_clean.py --scan --target claude-code
python scripts/codex_clean.py --scan --target pi

# 8. Sweep every agent at once
python scripts/codex_clean.py --scan --target all

# 9. Machine-readable output (with a per-item "what would happen" preview)
python scripts/codex_clean.py --scan --json

# 10. Choose output language: en | zh | auto (default)
python scripts/codex_clean.py --scan --lang zh

# 11. Skip or keep specific items (name or agent:name, comma separated)
python scripts/codex_clean.py --scan --target all --exclude "state-db,pi-cache"
python scripts/codex_clean.py --scan --target all --only claude-cache

# 12. Preview a cleanup without changing anything
python scripts/codex_clean.py --clean --dry-run --target codex

# 13. Inspect supported agents and their capabilities
python scripts/codex_clean.py --list-targets

# 14. Clean opencode
python scripts/codex_clean.py --scan --target opencode

# 15. Skip the running-process check (for unattended jobs)
python scripts/codex_clean.py --clean --yes --ignore-running

# 16. Print the version
python scripts/codex_clean.py --version

# 17. Apply a config file (see “Configuration file” below)
python scripts/codex_clean.py --scan --config ~/.config/codex-clean/config.json

# 17. Automation: exit 3 when reclaimable space reaches 500 MB
python scripts/codex_clean.py --scan --check 500
```

### `--age N` — filter by file age

With `--age N`, **delete** items only touch files whose modification time is
older than N days; newer files are left alone. Useful when you don't want to
wipe an entire cache, and it avoids deleting files an agent may be actively using.

- On scan: `size` shows the **eligible** (reclaimable) bytes, `total_size` shows
  the whole directory.
- On clean: only aged files are removed, plus directories left empty by that.
- Applies to delete items only; VACUUM / rebuild are unaffected (they shrink
  existing databases and involve no file ages).

### `--json` output

**Scan mode** (`--scan --json`) returns an array. Alongside the stable
`name` / `kind` / `size` keys, each item carries a preview of the action:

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

**Clean mode** (`--clean --yes --json`) returns a report whose core is the
**estimated vs actual** comparison:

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

> `--clean --json` requires `--yes` (JSON mode cannot prompt interactively).

For VACUUM items, `actual_bytes` is the **measured** shrink (main DB + WAL + SHM
before vs after `VACUUM`), not an estimate — so the delta tells you how far
reality landed from the prediction.

**Output language.** User-facing text (scan list, confirm prompts, results, and
the `--help` screen) is localized. Resolution order: `--lang` argument → `CODEX_CLEAN_LANG` env var →
`LANG`/`LC_ALL` → OS UI language → English. `--json` output keeps the stable
`name`/`kind` keys for machine parsing and localizes only the `desc`/`action` fields.

### Running-process check

Before cleaning, the tool checks whether the selected agent is still running. A live process may hold open handles on deleted files, so the space only comes back once it exits. On a hit it prints a warning — to stderr in `--json` mode, so stdout stays parseable. Interactively it asks for confirmation; with `--yes` it warns and continues, except for DSH search-index cleanup which is skipped when DSH is detected. Use `--ignore-running` to skip the check. Detection is best-effort and stdlib-only (`tasklist` on Windows, `/proc` on Linux, `ps` on macOS): if it fails, nothing is reported and cleaning proceeds.

### Symlinks and truthful reporting

Two guarantees that matter when you point this at a directory:

- **Symlinks are never followed.** A link is measured as the link itself and skipped while
  sizing, so it can never inflate the reclaimable figure with the size of a target living
  outside the agent's home. Deleting a tree unlinks the link — never the data behind it.
- **The report is measured, not assumed.** `actual_bytes` is the real size difference before
  and after the removal. If something could not be deleted (typically a running agent holding
  an open handle), the item is marked `failed`, the shortfall is *not* counted as freed, and
  the process exits **4** instead of `0`, so scheduled jobs can tell.

### Performance

Directory walks use `os.scandir` rather than `os.walk`, reusing the directory-entry data the OS
already returned instead of issuing a separate `stat` per file — measured **~30x faster** on a
12,000-file cache tree on Windows.

> **Best practice:** fully quit the target agent before `--clean`, so no process holds an open handle on deleted files — otherwise disk space isn't reclaimed until the process exits.

## Install as a Skill

`codex-clean` ships English (`SKILL.md`) and Simplified Chinese (`SKILL.zh-CN.md`) instructions that follow the **Agent Skills open standard**. Install exactly one language as the active `SKILL.md` in each skill folder, together with the Python helper in `scripts/`.

| Agent | Install path (fresh install) | Invoke with |
|---|---|---|
| **Codex** | `~/.agents/skills/codex-clean/` | *"clean Codex cache"* |
| **Claude Code** | `~/.claude/skills/codex-clean/` | **`/codex-clean`** |
| **Pi** | `~/.pi/agent/skills/codex-clean/` | *"clean my agent cache"* |

Run from the repository root. For Chinese, replace the **source** `SKILL.md` in the copy commands with `SKILL.zh-CN.md`; keep the destination filename `SKILL.md` in either language. For an existing Codex install under `~/.codex/skills/codex-clean/`, use that existing path instead of creating a duplicate. See [Codex's current skill locations](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills).

```bash
# Codex
mkdir -p ~/.agents/skills/codex-clean
cp SKILL.md ~/.agents/skills/codex-clean/SKILL.md
cp -r scripts ~/.agents/skills/codex-clean/

# Claude Code — the directory name becomes the slash command
mkdir -p ~/.claude/skills/codex-clean
cp SKILL.md ~/.claude/skills/codex-clean/SKILL.md
cp -r scripts ~/.claude/skills/codex-clean/

# Pi
mkdir -p ~/.pi/agent/skills/codex-clean
cp SKILL.md ~/.pi/agent/skills/codex-clean/SKILL.md
cp -r scripts ~/.pi/agent/skills/codex-clean/
```

Then just ask — the agent reads the skill, scans, and confirms with you before cleaning.

## Install as a Pi package

The repo is also a Pi package (`package.json` with a `pi` manifest), which gives Pi a native tool + slash command instead of only a skill:

```bash
pi install git:github.com/Merlin-Arthur05/codex-clean
```

This registers:

- **Tools** — `agent_cache_scan`, `agent_cache_clean`, `agent_cache_targets`
- **Command** — `/clean-agents` (scan → confirm → clean)

The extension is a thin wrapper that shells out to the same Python script, so its behaviour is identical across agents. It resolves `python3` / `py -3` / `python` at runtime and does not require a fixed interpreter path. On macOS it also tries the standard Homebrew Python locations when PATH does not provide Python 3.8+. To explicitly select a Python executable, set `CODEX_CLEAN_PYTHON` to its full path (spaces are supported).

## Roadmap / Ideas

- Automatic WAL-growth watchdog suggestion (periodic scan reminder).
- Optional Windows scheduled-task integration (opt-in only) — [#7](https://github.com/Merlin-Arthur05/codex-clean/issues/7).
- Opt-in age-based cleaning for Claude Code's `projects/` conversation JSONL (explicit flag + per-item confirmation, never on by default).
- Report delete failures instead of silently succeeding — [#15](https://github.com/Merlin-Arthur05/codex-clean/issues/15).
- Explicit symlink policy — [#16](https://github.com/Merlin-Arthur05/codex-clean/issues/16).
- Config file support (JSON/INI) — [#17](https://github.com/Merlin-Arthur05/codex-clean/issues/17).
- More agents (Gemini CLI, ...) — [#18](https://github.com/Merlin-Arthur05/codex-clean/issues/18).
- Make it installable via pipx/pip — [#20](https://github.com/Merlin-Arthur05/codex-clean/issues/20).

All tracked on the [project board](https://github.com/users/Merlin-Arthur05/projects/3).

## Configuration file

Flags can also be set once in a JSON config file, which is handy for scheduled runs:

```json
{
  "lang": "en",
  "target": "all",
  "age": 7,
  "exclude": ["codex:tmp"],
  "protected": ["my-own-notes"]
}
```

Precedence is **CLI flag > environment variable > config file > built-in default.** Point at a
specific file with `--config PATH`; otherwise the default location is
`%APPDATA%\codex-clean\config.json` on Windows and `$XDG_CONFIG_HOME/codex-clean/config.json`
(`~/.config/codex-clean/config.json`) elsewhere. `CODEX_CLEAN_CONFIG` overrides the path. A
missing file at the default location is ignored; one you name explicitly must exist, or the run
exits **2**.

**A config file cannot widen what gets deleted.** The cleanable set comes from the `AGENTS`
registry alone, so config can only *narrow* it (`only` / `exclude`) or *add* protections
(`protected` is unioned with each agent's own list, never a replacement). Unknown keys — and
any key that looks like it might introduce a delete target — are ignored with a warning on
stderr. That is a safety property, not tidiness: a stale or mistyped key must never be able to
reach data the registry does not already consider regenerable.

## Filtering, dry-run & automation

| Flag | What it does |
|---|---|
| `--target all` | sweep every registered agent in one run |
| `--exclude LIST` | skip items by `name` or `agent:name` (comma separated) |
| `--only LIST` | keep only the listed items (inverse of `--exclude`) |
| `--dry-run` | print the plan `--clean` would execute, change nothing |
| `--list-targets` | print supported agents, their homes and capabilities |
| `--config PATH` | read settings from a JSON file (see below) |
| `--check N` | exit **3** when reclaimable space reaches N MB (0 = off) |

Notes:

- Filtering can only **narrow** the whitelist. Protected entries are never part of the
  scanned items, so no pattern can bring one back.
- `--dry-run` reuses the `planned_action` data already present in `--json` scan output,
  so the preview and the real run describe the same actions.
- Exit codes: `0` ok, `2` bad arguments, `3` reclaimable reached the `--check` threshold,
  `4` the cleanup did not fully succeed (some paths survived).

## Tests

```bash
python tests/test_codex_clean.py          # 110 regression checks, standard library only
node   tests/test_pi_extension.mjs        # Pi extension load test (skips if Pi absent)
```

The Python suite points each agent's home env var at throwaway temp directories, so it never
touches real agent data.

## License

[MIT](https://github.com/Merlin-Arthur05/codex-clean/blob/main/LICENSE) © Merlin-Arthur05

## Contributing

See [CONTRIBUTING.md](https://github.com/Merlin-Arthur05/codex-clean/blob/main/CONTRIBUTING.md) ([简体中文](https://github.com/Merlin-Arthur05/codex-clean/blob/main/CONTRIBUTING.zh-CN.md)). PRs welcome — but the safety contract is strict: never add destructive defaults, keep protected items protected, stay stdlib-only.
