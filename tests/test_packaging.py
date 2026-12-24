"""Install one built distribution into a fresh venv and compare it to the script.

Run: python tests/test_packaging.py dist/agent_cache_clean-*.whl
      python tests/test_packaging.py dist/agent_cache_clean-*.tar.gz
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import venv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def run(cmd, cwd, env):
    return subprocess.check_output([str(x) for x in cmd], cwd=str(cwd),
                                   env=env, text=True, encoding="utf-8")


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: test_packaging.py <wheel-or-sdist>")
    artifact = Path(sys.argv[1]).resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="agent-cache-clean-install-") as tmp:
        base = Path(tmp)
        venv_dir = base / "venv"
        venv.EnvBuilder(with_pip=True, symlinks=os.name != "nt").create(venv_dir)
        bin_dir = venv_dir / ("Scripts" if os.name == "nt" else "bin")
        python = bin_dir / ("python.exe" if os.name == "nt" else "python")
        command = bin_dir / ("agent-cache-clean.exe" if os.name == "nt" else "agent-cache-clean")
        work = base / "outside-checkout"
        work.mkdir()
        # Do not inherit user-specific cleanup settings, import paths or agent homes.
        env = {k: v for k, v in os.environ.items()
               if not k.startswith("CODEX_CLEAN_") and k not in ("PYTHONPATH", "PYTHONHOME")}
        env["PYTHONIOENCODING"] = "utf-8"
        for name in ("CODEX_HOME", "CLAUDE_HOME", "PI_AGENT_HOME", "XDG_DATA_HOME", "GEMINI_CLI_HOME"):
            env[name] = str(base / name)
        home = Path(env["CODEX_HOME"])
        cache = home / ".tmp" / "cache.bin"
        protected = home / "sessions" / "keep.jsonl"
        for path, content in ((cache, b"x" * 4096), (protected, b"preserve me")):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
        cfg = base / "config.json"
        cfg.write_text("{}", encoding="utf-8")
        env["CODEX_CLEAN_CONFIG"] = str(cfg)

        run([python, "-m", "pip", "install", "--no-deps", artifact], work, env)
        run([python, "-m", "pip", "check"], work, env)
        standalone = [sys.executable, ROOT / "scripts" / "codex_clean.py"]
        installed = [command]
        version = run(standalone + ["--version"], work, env).strip()
        assert run(installed + ["--version"], work, env).strip() == version
        metadata = run([python, "-c",
                        "from importlib.metadata import version, requires; "
                        "assert not requires('agent-cache-clean'); print(version('agent-cache-clean'))"],
                       work, env).strip()
        assert version == "codex-clean " + metadata
        args = ["--scan", "--json", "--target", "codex", "--lang", "en"]
        direct = json.loads(run(standalone + args, work, env))
        wheel = json.loads(run(installed + args, work, env))
        assert direct == wheel, (direct, wheel)
        assert any(i["name"] == "tmp" and i["size_bytes"] == 4096 for i in wheel), wheel
        dry_run = json.loads(run(installed + ["--clean", "--yes", "--dry-run", "--json",
                                               "--target", "codex", "--lang", "en"], work, env))
        assert dry_run["dry_run"] is True
        assert cache.read_bytes() == b"x" * 4096
        assert protected.read_bytes() == b"preserve me"
        print("PASS: installed", artifact.name, version, "zero dependencies; scan parity and safe dry-run")


if __name__ == "__main__":
    main()
