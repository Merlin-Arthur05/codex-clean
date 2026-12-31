#!/usr/bin/env python3
"""Native macOS integration checks; never touch a real agent home."""
from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "codex_clean.py"


@unittest.skipUnless(sys.platform == "darwin", "native macOS only")
class MacOSIntegration(unittest.TestCase):
    def test_native_default_homes_and_safe_cleanup(self):
        with tempfile.TemporaryDirectory(prefix="agent-cache-ci-") as tmp:
            base = Path(tmp)
            home = base / "Mac 用户 Home"
            home.mkdir()
            temp = base / "OS Temp"
            temp.mkdir()
            env = os.environ.copy()
            for key in ("CODEX_HOME", "CLAUDE_HOME", "PI_AGENT_HOME", "XDG_DATA_HOME",
                        "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "OPENCODE_TMPDIR",
                        "GEMINI_CLI_HOME", "DSH_HOME", "ZCODE_DATA_BASE_DIR",
                        "CODEX_CLEAN_CONFIG", "CODEX_CLEAN_LANG"):
                env.pop(key, None)
            env.update(HOME=str(home), TMPDIR=str(temp), PYTHONIOENCODING="utf-8")
            # The seven agent defaults on macOS; include an XDG cache and the
            # actual OS temporary directory. Test with spaces and Unicode.
            fixture = {
                home / ".codex/.tmp/a": b"codex",
                home / ".claude/cache/a": b"claude",
                home / ".pi/agent/cache/a": b"pi",
                home / ".local/share/opencode/log/a": b"opencode",
                home / ".cache/opencode/a": b"cache",
                temp / "opencode/a": b"temp",
                home / ".gemini/tmp/a": b"gemini",
                home / ".dsh/logs/startup-2025-01-01T00-00-00.000Z-12345678-1234-1234-1234-123456789abc.log": b"dsh",
                home / ".zcode/v2/logs/2025-01-01.log": b"zcode",
            }
            protected = {
                home / ".codex/sessions/history.jsonl": b"history",
                home / ".claude/projects/history.jsonl": b"history",
                home / ".pi/agent/settings.json": b"settings",
                home / ".local/share/opencode/repos/work": b"project",
                home / ".gemini/settings.json": b"settings",
                home / ".dsh/storages/session": b"session",
                home / ".zcode/v2/sessions/history": b"history",
                home / "Library/Application Support/Codex/Local Storage/user": b"state",
                home / "Library/Preferences/com.openai.codex.plist": b"prefs",
                home / "Library/Caches/unrelated/cache": b"unrelated",
            }
            for path, data in {**fixture, **protected}.items():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
                old = time.time() - 7 * 86400
                os.utime(path, (old, old))
            def run(*args):
                result = subprocess.run(
                    [sys.executable, str(SCRIPT), "--target", "all", "--lang", "en", "--json", *args],
                    env=env, capture_output=True, text=True, encoding="utf-8", check=True)
                return json.loads(result.stdout)
            scan = run("--scan")
            self.assertEqual({row["agent"] for row in scan if row["size_bytes"] > 0},
                             {"codex", "claude-code", "pi", "opencode", "gemini", "dsh", "zcode"})
            self.assertEqual(sum(row["size_bytes"] for row in scan), sum(map(len, fixture.values())))
            for path, data in {**fixture, **protected}.items():
                self.assertEqual(path.read_bytes(), data)
            preview = run("--clean", "--yes", "--dry-run", "--ignore-running")
            self.assertTrue(preview["dry_run"])
            for path, data in {**fixture, **protected}.items():
                self.assertEqual(path.read_bytes(), data)
            report = run("--clean", "--yes", "--ignore-running")
            self.assertTrue(report["ok"])
            self.assertEqual(report["actual_freed_bytes"], sum(map(len, fixture.values())))
            self.assertTrue(all(not path.exists() for path in fixture))
            for path, data in protected.items():
                self.assertEqual(path.read_bytes(), data)

    def test_native_ps_recognizes_app_bundle_executable(self):
        # Copy a benign system executable to a fake .app path. No real AI
        # agent or GUI is launched. Copy only executable bytes, not macOS
        # system-file metadata (copy2 may try to copy restricted flags).
        sys.path.insert(0, str(SCRIPT.parent))
        import codex_clean as cleaner
        with tempfile.TemporaryDirectory(prefix="mac-app-fixture-") as tmp:
            executable = Path(tmp) / "DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness"
            executable.parent.mkdir(parents=True)
            shutil.copyfile("/bin/sleep", executable)
            executable.chmod(0o700)
            proc = subprocess.Popen([str(executable), "30"])
            try:
                for _ in range(30):
                    if "DeepSeek Harness" in dict(cleaner.running_agents(["dsh"])):
                        break
                    if proc.poll() is not None:
                        self.fail("benign process exited prematurely")
                    time.sleep(0.1)
                else:
                    self.fail("native ps did not recognize the app-bundle executable")
            finally:
                if proc.poll() is None:
                    proc.terminate()
                proc.wait(timeout=10)


if __name__ == "__main__":
    print(f"Native integration: {platform.system()} {platform.machine()}")
    unittest.main()
