/**
 * Load test for the Pi extension (pi-extension/index.ts).
 *
 * Verifies that Pi's own extension loader can load the extension and that it
 * registers the expected tools and command. This is the only test that needs
 * Node and Pi; it skips cleanly when Pi is not installed so the Python suite
 * stays runnable everywhere.
 *
 * Usage:  node tests/test_pi_extension.mjs
 *   Requires @earendil-works/pi-coding-agent to be resolvable. Set
 *   PI_CODING_AGENT_DIR / HOME to a throwaway dir to avoid touching real data.
 *
 * Exit: 0 = passed (or skipped), 1 = failed.
 */
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..");
const EXT = resolve(REPO, "pi-extension", "index.ts");

const results = [];
const check = (name, ok, detail = "") => {
  results.push([name, !!ok]);
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "   " + detail : ""}`);
};

/**
 * Import Pi's public entry point.
 *
 * Pi's package.json `exports` declares only an "import" condition for ".".
 * `require.resolve()` therefore fails with ERR_PACKAGE_PATH_NOT_EXPORTED, and
 * deep paths such as /dist/core/extensions/loader.js are not exported at all.
 * A plain dynamic import is the supported way in, and it is also how Pi itself
 * pulls the loader in. `loadExtensions` is re-exported from the root.
 */
async function loadPi() {
  try {
    const m = await import("@earendil-works/pi-coding-agent");
    return m;
  } catch {
    return null;
  }
}

const pi = await loadPi();
if (!pi || typeof pi.discoverAndLoadExtensions !== "function") {
  console.log("SKIP  Pi is not installed (@earendil-works/pi-coding-agent not resolvable).");
  console.log("      Install it to run this test:  npm i @earendil-works/pi-coding-agent");
  process.exit(process.env.CODEX_CLEAN_REQUIRE_PI === "1" ? 1 : 0);
}

if (!existsSync(EXT)) {
  check("extension file exists", false, EXT);
  process.exit(1);
}

// Load exactly the way Pi does, so virtual modules (typebox, the pi packages)
// resolve from Pi's own tree.
const res = await pi.discoverAndLoadExtensions([EXT], process.cwd());

check("extension loads with no errors", (res.errors?.length ?? 0) === 0,
  JSON.stringify(res.errors ?? []).slice(0, 300));

const ext = (res.extensions ?? [])[0];
check("one extension was loaded", !!ext);
if (!ext) {
  console.log("\n0/" + results.length + " passed");
  process.exit(1);
}

// tools/commands are Maps keyed by name.
const toolNames = [...ext.tools.keys()];
check("registers agent_cache_scan", toolNames.includes("agent_cache_scan"),
  toolNames.join(", "));
check("registers agent_cache_clean", toolNames.includes("agent_cache_clean"));
check("registers agent_cache_targets", toolNames.includes("agent_cache_targets"));
check("registers /clean-agents command", ext.commands.has("clean-agents"));

// ToolDefinition requires these fields; a missing one makes Pi reject the tool.
for (const name of toolNames) {
  const def = ext.tools.get(name).definition;
  const missing = ["name", "label", "description", "parameters", "execute"]
    .filter((k) => !(k in def));
  check(`tool ${name} is well-formed`, missing.length === 0, "missing " + missing.join(","));
  check(`tool ${name} has object parameters`,
    def.parameters?.type === "object", JSON.stringify(def.parameters).slice(0, 80));
}

// The clean tool must gate on confirmation when `yes` is absent.
const clean = ext.tools.get("agent_cache_clean").definition;
let confirmCalls = 0;
const declined = await clean.execute("t1", { target: "pi" }, undefined, undefined, {
  cwd: REPO,
  ui: {
    confirm: async () => {
      confirmCalls += 1;
      return false;
    },
    notify: () => {},
  },
});
check("clean asks for confirmation by default", confirmCalls === 1);
check("declining confirmation cancels the clean", declined.details?.cancelled === true);

// A live read-only scan must succeed and cover registered agents.
const scan = ext.tools.get("agent_cache_scan").definition;
const r = await scan.execute("t2", { target: "all" }, undefined, undefined, { cwd: REPO });
check("live scan exits 0", r.details?.exitCode === 0,
  "exit=" + r.details?.exitCode + " " + JSON.stringify(r.content?.[0]?.text ?? "").slice(0, 160));
check("live scan returns parsed items", Array.isArray(r.details?.items));

const targets = ext.tools.get("agent_cache_targets").definition;
const tr = await targets.execute("t3", {}, undefined, undefined, { cwd: REPO });
let rows = [];
try {
  rows = JSON.parse(tr.content.map((c) => c.text).join(""));
} catch {
  /* leave empty */
}
// An explicit contract list, deliberately NOT derived by spawning python: this
// test runs under node, and node cannot reliably spawn an interpreter in every
// sandbox. Keeping it literal also makes the expectation readable here.
// Drift is caught by the Python suite instead (it asserts this very string
// matches the AGENTS registry), so adding an agent fails fast and locally
// rather than silently here. That check exists because this list went stale
// twice -- once for opencode, once for gemini.
check("list-targets reports every agent",
  rows.map((x) => x.name).sort().join(",") === "claude-code,codex,dsh,gemini,opencode,pi,zcode",
  rows.map((x) => x.name).join(","));
check("pi protected list includes user-installed packages",
  (rows.find((x) => x.name === "pi")?.protected ?? []).includes("npm"));

// Compare both native tool schemas with the CLI registry; only "all" is synthetic.
const expectedTargets = [...rows.map((x) => x.name), "all"].sort();
for (const tool of [scan, clean]) {
  const choices = tool.parameters.properties.target.anyOf.map((x) => x.const).sort();
  check(`${tool.name} accepts every target`, JSON.stringify(choices) === JSON.stringify(expectedTargets),
    choices.join(", "));
}

// Exercise the real extension loader and slash handler with a harmless fake
// script. Even when confirmation is accepted, it only logs argv and prints
// fixture output; it never invokes the real cleaner.
const fixture = mkdtempSync(resolve(tmpdir(), "codex-clean-pi-"));
const oldPythonOverride = process.env.CODEX_CLEAN_PYTHON;
try {
  mkdirSync(resolve(fixture, "pi-extension"));
  mkdirSync(resolve(fixture, "scripts"));
  const fakeExt = resolve(fixture, "pi-extension", "index.ts");
  const log = resolve(fixture, "invocations.jsonl");
  copyFileSync(EXT, fakeExt);
  writeFileSync(resolve(fixture, "scripts", "codex_clean.py"), [
    "import json, pathlib, sys",
    "args = sys.argv[1:]",
    "log = pathlib.Path(__file__).resolve().parent.parent / 'invocations.jsonl'",
    "with log.open('a', encoding='utf-8') as f:",
    "    f.write(json.dumps(args) + '\\n')",
    "if '--clean' in args and args[args.index('--target') + 1] == 'codex':",
    "    print('fixture cleanup failed: 1 item')",
    "    sys.exit(4)",
    "print('fixture output')",
  ].join("\n"));
  // Exercise an explicit interpreter path with spaces on macOS/Linux.
  // The wrapper only delegates to the already available test Python.
  if (process.platform !== "win32") {
    const wrapper = resolve(fixture, "Python With Spaces");
    writeFileSync(wrapper, '#!/bin/sh\nexec python3 "$@"\n');
    chmodSync(wrapper, 0o700);
    process.env.CODEX_CLEAN_PYTHON = wrapper;
  }
  const mock = await pi.discoverAndLoadExtensions([fakeExt], fixture);
  check("fixture extension loads", (mock.errors?.length ?? 0) === 0,
    JSON.stringify(mock.errors ?? []));
  const slash = mock.extensions?.[0]?.commands.get("clean-agents");
  if (!slash) throw new Error("fixture slash handler not registered");

  async function invoke(args, approve) {
    writeFileSync(log, "");
    const confirmations = [], notices = [];
    await slash.handler(args, {
      cwd: fixture,
      ui: {
        confirm: async (title, message) => {
          confirmations.push({ title, message });
          return approve;
        },
        notify: (message, level) => notices.push({ message, level }),
      },
    });
    const invocations = readFileSync(log, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
    return { confirmations, notices, invocations };
  }

  for (const [arg, target] of [...expectedTargets.map((x) => [x, x]), ["", "codex"],
    ["  ", "codex"], [" gemini ", "gemini"]]) {
    const res = await invoke(arg, false);
    const expectedScan = ["--scan", "--lang", "en", "--target", target];
    check(`slash ${JSON.stringify(arg)} scans and confirms only ${target}`,
      JSON.stringify(res.invocations) === JSON.stringify([expectedScan]) &&
      res.confirmations.length === 1 &&
      res.confirmations[0].title === `Clean agent caches (${target})` &&
      res.notices.some((x) => x.level === "info" && x.message.includes("cancelled")),
      JSON.stringify(res));
  }
  const typo = await invoke("gemni", true);
  check("unknown slash target rejected before scan or confirmation",
    typo.invocations.length === 0 && typo.confirmations.length === 0 &&
    typo.notices.some((x) => x.level === "error" && x.message.includes("gemni")),
    JSON.stringify(typo));

  for (const target of expectedTargets) {
    const result = await invoke(target, true);
    const expected = [
      ["--scan", "--lang", "en", "--target", target],
      ["--clean", "--yes", "--vacuum", "--lang", "en", "--target", target],
    ];
    check(`approved slash ${target} cleans only that target`,
      JSON.stringify(result.invocations) === JSON.stringify(expected) &&
      result.confirmations.length === 1 &&
      result.confirmations[0].title === `Clean agent caches (${target})`,
      JSON.stringify(result));
    if (target === "codex") {
      check("slash exit 4 shows stdout failure details",
        result.notices.some((x) => x.level === "error" && x.message.includes("fixture cleanup failed: 1 item")
          && x.message.includes("exit 4")), JSON.stringify(result.notices));
    }
  }
} finally {
  if (oldPythonOverride === undefined) delete process.env.CODEX_CLEAN_PYTHON;
  else process.env.CODEX_CLEAN_PYTHON = oldPythonOverride;
  rmSync(fixture, { recursive: true, force: true });
}

const bad = results.filter(([, ok]) => !ok).map(([n]) => n);
console.log(`\n${results.length - bad.length}/${results.length} passed`);
if (bad.length) console.log("FAILED:", bad);
process.exit(bad.length ? 1 : 0);
