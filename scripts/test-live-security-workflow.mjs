import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workflow = fs.readFileSync(path.join(root, ".github/workflows/live-security-audit.yml"), "utf8");
const scriptPath = path.join(root, "scripts/run-live-security-smoke.mjs");
const script = fs.readFileSync(scriptPath, "utf8");
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const frameGuard = fs.readFileSync(path.join(root, "frame-guard.js"), "utf8");

assert.match(workflow, /^on:\s*\n\s+workflow_dispatch:/m, "Live security audit must remain manually triggerable");
assert.match(workflow, /^\s+workflow_run:/m, "Live security audit must run after a completed Pages deployment");
assert.match(workflow, /workflows:\s*\n\s+- ["']Deploy Rinemi to GitHub Pages["']/m, "Automatic audit must be tied to the real Pages deployment workflow");
assert.match(workflow, /branches:\s*\n\s+- main/m, "Automatic live audit must be limited to main deployments");
assert.match(workflow, /github\.event\.workflow_run\.head_sha/, "The audit must check out the exact deployed source revision");
assert.match(workflow, /workflow_run\.conclusion == 'success'/, "The automatic audit must run only after a successful deployment");
assert.match(workflow, /name: OWASP ZAP passive baseline \(manual advisory\)[\s\S]*?if: \$\{\{ github\.event_name == 'workflow_dispatch' \}\}/, "The slower advisory scan must stay manual-only");
assert.doesNotMatch(workflow, /^\s+(?:pull_request|push|schedule):/m, "Live probes must not run automatically on arbitrary pushes or PRs");
assert.match(workflow, /KANJI5_LIVE_URL:\s*https:\/\/ardkam\.github\.io\/kanji5/);
assert.match(workflow, /node scripts\/run-live-security-smoke\.mjs/);
assert.match(workflow, /zap-baseline\.py/);
assert.match(workflow, /name: rinemi-zap-passive-baseline/);
assert.match(script, /user_learning_state\?select=user_id&limit=1/, "The Supabase check must remain a read-only limited query");
assert.match(script, /STRICT_SECURITY_AUDIT_FAILED/, "Confirmed security findings must produce a visible failing audit result");
assert.match(script, /Response contents suppressed|response body suppressed|contents suppressed/i, "Audit must suppress private response bodies from logs");
assert.match(script, /if \(!cspHeader\)[\s\S]*?fail\("CSP_HTTP_HEADER", "MEDIUM"/, "An absent HTTP CSP response header must remain a blocking audit finding even if another framing control exists.");
assert.ok(index.includes('<script src="./frame-guard.js"></script>'), "The same-origin frame guard must load before the application shell.");
assert.ok(frameGuard.includes("window.self !== window.top"));
assert.ok(script.includes("BROWSER_FRAME_GUARD_DEFENSE_IN_DEPTH"), "The live iframe probe must independently verify the in-app guard.");
assert.ok(script.includes("CLICKJACKING_RESPONSE_POLICY_MISSING"), "The audit must continue to fail when the HTTP framing policy is absent.");

const syntax = spawnSync(process.execPath, ["--check", scriptPath], { cwd: root, encoding: "utf8" });
assert.equal(syntax.status, 0, "Live security script must parse: " + String(syntax.stderr || syntax.stdout));

console.log("Manual/deployment-triggered live-security workflow and read-only audit contracts passed.");
