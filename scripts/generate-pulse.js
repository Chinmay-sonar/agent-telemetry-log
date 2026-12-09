/**
 * Weekly Portfolio & Open-Source Intelligence Engine
 * Eliminates repetitive daily HEARTBEAT.md spam; focuses exclusively on
 * multi-repo portfolio hygiene audits and external open-source target discovery.
 * Strictly excludes the profile repository (Chinmay-sonar/Chinmay-sonar).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFullAudit } from './repo-orchestrator.js';
import { runWeeklyOSSContributor } from './weekly-oss-contributor.js';
import { orchestrateMultiRepoIssues } from './multi-repo-orchestrator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

async function runIntelligenceCycle() {
  const token = process.env.AGENT_PAT || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const dayOfWeek = now.getUTCDay(); // 0 = Sunday, 3 = Wednesday

  console.log(`[+] Executing Weekly Versatility & Intelligence Cycle for ${dateStr}...`);

  // 1. Wednesday (or first run): Refresh curated external OSS issue targets
  const weeklyBriefPath = path.join(REPO_ROOT, 'telemetry', 'weekly-oss-brief.md');
  if (dayOfWeek === 3 || !fs.existsSync(weeklyBriefPath) || process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    console.log('[+] Refreshing curated external open-source targets...');
    try {
      await runWeeklyOSSContributor();
    } catch (err) {
      console.warn(`[WARN] Weekly OSS contributor failed: ${err.message}`);
    }
  }

  // 2. Sunday (or first run): Deep security & hygiene audit across portfolio repos
  const auditReportPath = path.join(REPO_ROOT, 'telemetry', 'repo-audit-report.md');
  if (dayOfWeek === 0 || !fs.existsSync(auditReportPath) || process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    console.log('[+] Executing portfolio security & structural audit...');
    try {
      await runFullAudit();
    } catch (err) {
      console.warn(`[WARN] Portfolio audit failed: ${err.message}`);
    }
  }

  // 3. Rotate real engineering hygiene issues across personal repos (requires AGENT_PAT)
  if (process.env.AGENT_PAT || process.env.ENABLE_MULTI_REPO === 'true') {
    console.log('[+] Running multi-repo issue orchestrator (excluding Chinmay-sonar)...');
    try {
      await orchestrateMultiRepoIssues(token);
    } catch (err) {
      console.warn(`[WARN] Multi-repo orchestration failed: ${err.message}`);
    }
  } else {
    console.log('[i] AGENT_PAT not set; skipping cross-repo issue orchestration.');
  }

  console.log('[+] Weekly Versatility & Intelligence Cycle complete.');
}

runIntelligenceCycle().catch(err => {
  console.error('[FATAL] Intelligence cycle failed:', err);
  process.exit(1);
});
