/**
 * Daily GSoC Readiness & Follower Growth Dashboard Generator
 * Writes telemetry/gsoc-dashboard.md and appends daily deltas into
 * telemetry/growth-history.json so progress compounds transparently.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function fmtDelta(curr, prev) {
  if (prev == null || curr == null) return '—';
  const d = curr - prev;
  if (d > 0) return `+${d}`;
  if (d < 0) return `${d}`;
  return '0';
}

export function writeGSoCDashboard(state, scoutResults) {
  const telemetryDir = path.join(REPO_ROOT, 'telemetry');
  fs.mkdirSync(telemetryDir, { recursive: true });

  const historyPath = path.join(telemetryDir, 'growth-history.json');
  let history = [];
  if (fs.existsSync(historyPath)) {
    try {
      history = JSON.parse(fs.readFileSync(historyPath, 'utf-8'));
    } catch {
      history = [];
    }
  }

  const previous = history.find(h => h.date !== state.date) || null;

  const snapshot = {
    date: state.date,
    followers: state.followers,
    totalStars: state.totalStars,
    totalForks: state.totalForks,
    externalMerged: state.externalStats.merged,
    externalOpen: state.externalStats.open,
    externalIssuesTotal: state.externalStats.issuesTotal,
    externalMergeRatePct: state.externalStats.mergeRatePct,
    externalOrgs: state.externalStats.uniqueOrgs,
    externalPrs30d: state.externalStats.prs30d,
    externalMerged30d: state.externalStats.merged30d,
    externalIssues30d: state.externalStats.issues30d
  };

  history = history.filter(h => h.date !== state.date);
  history.unshift(snapshot);
  if (history.length > 180) history = history.slice(0, 180);
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf-8');

  let md = `# 🎯 GSoC Readiness & Open-Source Growth Command Center\n\n`;
  md += `**Updated:** \`${state.date}\`  \n`;
  md += `**Profile:** [@Chinmay-sonar](https://github.com/Chinmay-sonar)  \n`;
  md += `**Mode:** 100% EXTERNAL-ONLY GSoC Scorecard *(personal \`Chinmay-sonar/*\` repos excluded from PR/Issue counts; \`Chinmay-sonar\` profile repo untouched)*\n\n`;
  md += `---\n\n`;

  md += `## 📈 Live External-Only Growth & GSoC Scorecard\n\n`;
  md += `| Metric (EXTERNAL REPOS ONLY) | Current | Δ vs Previous | Target (GSoC Ready) |\n`;
  md += `| :--- | :---: | :---: | :---: |\n`;
  md += `| **Followers** | \`${state.followers}\` | \`${fmtDelta(state.followers, previous?.followers)}\` | \`50+\` organic OSS peers |\n`;
  md += `| **Public Repo Stars** | \`${state.totalStars}\` | \`${fmtDelta(state.totalStars, previous?.totalStars)}\` | \`25+\` |\n`;
  md += `| **External Merged PRs** | \`${state.externalStats.merged}\` | \`${fmtDelta(state.externalStats.merged, previous?.externalMerged)}\` | \`10+\` substantive PRs |\n`;
  md += `| **External Open PRs** | \`${state.externalStats.open}\` | \`${fmtDelta(state.externalStats.open, previous?.externalOpen)}\` | Active & responsive |\n`;
  md += `| **External Issues Filed** | \`${state.externalStats.issuesTotal}\` | \`${fmtDelta(state.externalStats.issuesTotal, previous?.externalIssuesTotal)}\` | Real repro bug reports |\n`;
  md += `| **External PR Merge Rate** | \`${state.externalStats.mergeRatePct != null ? state.externalStats.mergeRatePct + '%' : 'N/A'}\` | \`${fmtDelta(state.externalStats.mergeRatePct, previous?.externalMergeRatePct)}\` | \`>= 75%\` |\n`;
  md += `| **External Orgs Reached** | \`${state.externalStats.uniqueOrgs}\` | \`${fmtDelta(state.externalStats.uniqueOrgs, previous?.externalOrgs)}\` | \`3+\` GSoC orgs |\n`;
  md += `| **External 30d (Issues / PRs / Merged)** | \`${state.externalStats.issues30d} / ${state.externalStats.prs30d} / ${state.externalStats.merged30d}\` | — | Zero personal-repo inflation |\n\n`;

  md += `---\n\n`;
  md += `## 🚦 Open External PR Follow-Up Queue\n\n`;
  if (state.actionQueue.length === 0) {
    md += `*No open external PRs right now — pick a target below.*\n\n`;
  } else {
    md += `| Repository | PR | CI | Review | Age | Flags |\n`;
    md += `| :--- | :--- | :---: | :---: | :---: | :--- |\n`;
    for (const pr of state.actionQueue) {
      const flagText = pr.flags.length ? pr.flags.map(f => `\`${f}\``).join(' ') : '✅ Healthy';
      md += `| **${pr.repo}** (★${pr.stars}) | [#${pr.number}: ${pr.title}](${pr.url}) | \`${pr.ciState}\` | \`${pr.reviewDecision}\` | ${pr.ageDays}d | ${flagText} |\n`;
    }
    md += `\n`;
  }

  md += `---\n\n`;
  md += `## ✅ Merged External Open-Source PRs\n\n`;
  if (state.externalMerged.length === 0) {
    md += `*None recorded yet.*\n\n`;
  } else {
    md += `| Repository | PR | Merged Date | Repo Stars |\n`;
    md += `| :--- | :--- | :---: | :---: |\n`;
    for (const pr of state.externalMerged) {
      md += `| **${pr.repo}** | [#${pr.number}: ${pr.title}](${pr.url}) | \`${pr.mergedAt}\` | ★${pr.stars} |\n`;
    }
    md += `\n`;
  }

  md += `---\n\n`;
  md += `## 🐞 External Issues Filed (Outside @Chinmay-sonar)\n\n`;
  if (!state.externalIssues || state.externalIssues.length === 0) {
    md += `*No external issues filed yet — report verified, reproducible bugs in external orgs!*\n\n`;
  } else {
    md += `| Repository | Issue | State | Filed | Repo Stars |\n`;
    md += `| :--- | :--- | :---: | :---: | :---: |\n`;
    for (const iss of state.externalIssues) {
      md += `| **${iss.repo}** | [#${iss.number}: ${iss.title.replace(/\|/g, '-')}](${iss.url}) | \`${iss.state}\` | \`${iss.createdAt}\` | ★${iss.stars} |\n`;
    }
    md += `\n`;
  }

  md += `---\n\n`;
  md += `## 🎯 Zero-Competition GSoC & Repeat-Contributor Issue Targets\n\n`;
  md += `> Filtered to unassigned issues with **0 open competing PRs** and no active claims.\n\n`;
  const populated = (scoutResults || []).filter(r => r.items && r.items.length > 0);
  if (populated.length === 0) {
    md += `*No zero-competition targets matched in this cycle.*\n\n`;
  } else {
    for (const group of populated) {
      md += `### ${group.target.org} — ${group.target.role}\n`;
      md += `> **Policy:** ${group.target.policy}\n\n`;
      md += `| Score | Issue | Labels | Comments | Updated |\n`;
      md += `| :---: | :--- | :--- | :---: | :---: |\n`;
      for (const item of group.items) {
        const labels = item.labels.map(l => `\`${l}\``).join(' ') || '`none`';
        md += `| **${item.score}** | [${item.repo}#${item.number}: ${item.title.replace(/\|/g, '-')}](${item.url}) | ${labels} | ${item.comments} | \`${item.updated}\` |\n`;
      }
      md += `\n`;
    }
  }

  md += `---\n\n`;
  md += `## 🛡️ Daily Engineering Standards (How to Earn Real GSoC Acceptance & Followers)\n\n`;
  md += `1. **Follow Up Before Opening New PRs:** Clear \`CHANGES_REQUESTED\` and CI failures in the queue above first.\n`;
  md += `2. **Go Deep in 1–2 Orgs:** Repeat merged PRs (like \`openplimsoll/plimsoll\`) build mentor trust far faster than drive-by typo fixes.\n`;
  md += `3. **Respect AI & Claim Rules:** Never hijack claimed issues; on orgs requiring human-only ownership (e.g., Astropy), review every line yourself and disclose tool use honestly.\n`;
  md += `4. **Zero Spam Growth:** Followers come from merged PRs in active repos, reproducible bug reports, constructive PR reviews, and polished showcase READMEs — never follow-for-follow or bot comments.\n`;

  const outPath = path.join(telemetryDir, 'gsoc-dashboard.md');
  fs.writeFileSync(outPath, md, 'utf-8');
  return outPath;
}
