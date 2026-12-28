/**
 * Daily GSoC Readiness & Open-Source Intelligence Cycle
 * - Runs daily in GitHub Actions (08:45 AM IST / 03:15 UTC)
 * - Refreshes telemetry/gsoc-dashboard.md + telemetry/growth-history.json
 * - Scouts zero-competition GSoC org & repeat-contributor issues
 * - Tracks all open/merged external PRs for CI/review follow-ups
 * - Runs 24-repo security & leak audit every Sunday
 * - NEVER commits repetitive chore(intel) self-PRs (keeps PR tab pure real OSS!)
 * - STRICTLY excludes Chinmay-sonar/Chinmay-sonar profile repository
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fetchGrowthAndPRState } from './pr-tracker.js';
import { scoutGSoCOpportunities } from './gsoc-scout.js';
import { writeGSoCDashboard } from './gsoc-dashboard.js';
import { runFullAudit } from './repo-orchestrator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function run(cmd) {
  return execSync(cmd, { cwd: REPO_ROOT, stdio: 'inherit' });
}

function runCapture(cmd) {
  return execSync(cmd, { cwd: REPO_ROOT, encoding: 'utf-8' }).trim();
}

async function runDailyGSoCEngine() {
  const token = process.env.AGENT_PAT || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const dayOfWeek = now.getUTCDay(); // 0 = Sunday

  console.log(`[+] Executing Daily GSoC Intelligence Engine for ${dateStr}...`);

  // 1. Pull live growth metrics & external PR review/CI state
  let state = null;
  if (token) {
    try {
      state = await fetchGrowthAndPRState(token);
      console.log(`[+] Tracked @Chinmay-sonar: followers=${state.followers}, externalMerged=${state.externalStats.merged}, externalOpen=${state.externalStats.open}`);
    } catch (err) {
      console.warn(`[WARN] PR & growth tracking failed: ${err.message}`);
    }
  } else {
    console.warn('[WARN] No GitHub token available for GraphQL PR/growth tracking.');
  }

  // 2. Scout zero-competition GSoC & repeat-contributor issues
  console.log('[+] Scouting zero-competition GSoC org issues...');
  let scoutResults = [];
  try {
    scoutResults = await scoutGSoCOpportunities(token);
    const totalFound = scoutResults.reduce((s, g) => s + (g.items?.length || 0), 0);
    console.log(`[+] Found ${totalFound} zero-competition engineering targets across ${scoutResults.length} ecosystems.`);
  } catch (err) {
    console.warn(`[WARN] GSoC scouting failed: ${err.message}`);
  }

  // 3. Write Daily GSoC Dashboard & Growth History
  if (state) {
    const outPath = writeGSoCDashboard(state, scoutResults);
    console.log(`[+] Updated dashboard: ${outPath}`);
  }

  // 4. Sunday (or missing report): Deep security & leak audit across all repos
  const auditReportPath = path.join(REPO_ROOT, 'telemetry', 'repo-audit-report.md');
  if (dayOfWeek === 0 || !fs.existsSync(auditReportPath)) {
    console.log('[+] Executing scheduled Sunday portfolio security & secret audit...');
    try {
      await runFullAudit();
    } catch (err) {
      console.warn(`[WARN] Security audit failed: ${err.message}`);
    }
  }

  // 5. Commit updated dashboard directly in CI (no repetitive self-PR spam!)
  if (process.env.AUTO_COMMIT === 'true') {
    const status = runCapture('git status --porcelain telemetry/');
    if (!status) {
      console.log('[+] No telemetry changes to commit.');
      return;
    }
    run('git add telemetry/gsoc-dashboard.md telemetry/growth-history.json telemetry/repo-audit-report.md');
    run(`git commit -m "chore(gsoc): refresh daily PR tracker & GSoC issue radar (${dateStr})"`);
    run('git push origin main');
    console.log('[+] Pushed updated GSoC command center directly to main.');
  }

  console.log('[+] Daily GSoC Intelligence Engine complete.');
}

runDailyGSoCEngine().catch(err => {
  console.error('[FATAL] GSoC intelligence cycle failed:', err);
  process.exit(1);
});
