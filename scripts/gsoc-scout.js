/**
 * Daily GSoC & High-Approval Open-Source Issue Scout
 * Scans real GSoC organizations + repeat-contributor repos for
 * unassigned, low-comment, zero-competing-PR engineering issues.
 * Flags orgs with human-ownership / AI-disclosure policies so every PR
 * stays compliant and maintainer-respectful.
 */

const GSOC_TARGETS = [
  { org: 'openplimsoll', repo: 'openplimsoll/plimsoll', role: 'Repeat Contributor (PR #69 merged)', policy: 'DCO sign-off (-s), single source of truth, golden transcript' },
  { org: 'CircuitVerse', repo: null, role: 'GSoC Org (Simulators / JS / TS / Rails)', policy: 'Check v0 vs v1 rules; comment before claiming' },
  { org: 'processing', repo: null, role: 'GSoC Org (p5.js / Creative Coding / WebGL)', policy: 'Respect issue claims; follow contributor docs' },
  { org: 'oppia', repo: null, role: 'GSoC Org (EdTech / TS / Python / Android)', policy: 'Check issue approval & avoid claimed issues' },
  { org: 'PalisadoesFoundation', repo: null, role: 'GSoC Org (Talawa / TS / React / GraphQL)', policy: 'Wait for issue approval/assignment before PR' },
  { org: 'zulip', repo: null, role: 'GSoC Org (Python / TS / Real-time Chat)', policy: 'Follow Zulip commit/test guidelines & AI disclosure' },
  { org: 'astropy', repo: null, role: 'GSoC Org / OpenAstronomy (Space / Python)', policy: 'HUMAN-ONLY OWNERSHIP: AI policy requires full human engagement & disclosure' },
  { org: 'sunpy', repo: null, role: 'GSoC Org / OpenAstronomy (Solar Physics / Python)', policy: 'Follow OpenAstronomy scientific review standards' },
  { org: 'meshery', repo: null, role: 'GSoC Org / CNCF (Cloud Native / React / Go)', policy: 'Sign-off (-s) required; check existing PRs' },
  { org: 'OWASP', repo: null, role: 'GSoC Org (Security / AI Agentic Safety)', policy: 'Verify acceptance criteria & local checks' }
];

async function ghFetch(url, token) {
  const headers = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'Chinmay-GSoC-Scout'
  };
  if (token) headers['Authorization'] = `token ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

function scoreIssue(issue, target) {
  let score = 0;
  const labels = (issue.labels || []).map(l => (typeof l === 'string' ? l : l.name).toLowerCase());
  const title = (issue.title || '').toLowerCase();
  const body = (issue.body || '').toLowerCase();

  if (target.role.startsWith('Repeat Contributor')) score += 40;
  if (issue.comments === 0) score += 25;
  else if (issue.comments === 1) score += 15;
  else if (issue.comments <= 3) score += 5;

  if (labels.some(l => l.includes('bug') || l.includes('priority:p0') || l.includes('priority:p1') || l.includes('severity:high'))) score += 25;
  if (labels.some(l => l.includes('help wanted'))) score += 20;
  if (labels.some(l => l.includes('good first issue'))) score += 10;
  if (labels.some(l => l.includes('on hold') || l.includes('unapproved') || l.includes('blocked'))) score -= 50;

  if (/bug|fix|perf|test|regression|timeout|typecheck|memory|crash/.test(title)) score += 15;
  if (/typo|readme|translate|translation|docs only/.test(title)) score -= 15;
  if (/i(?:'d| would) like to work on|assign.*to me|are you working on this issue\?\s*yes/i.test(body)) score -= 60;

  return score;
}

export async function scoutGSoCOpportunities(token) {
  const results = [];
  const openPrCache = new Map();

  async function getOpenPrText(repo) {
    if (openPrCache.has(repo)) return openPrCache.get(repo);
    const prs = await ghFetch(`https://api.github.com/repos/${repo}/pulls?state=open&per_page=50`, token);
    const list = Array.isArray(prs) ? prs : [];
    const blob = list.map(p => `${p.title || ''}\n${p.body || ''}`);
    openPrCache.set(repo, blob);
    return blob;
  }

  for (const target of GSOC_TARGETS) {
    // Use REST core endpoint (5,000 req/hr) for targeted repos; reserve Search API (30 req/min) for org-wide scans.
    let items = [];
    if (target.repo) {
      const raw = await ghFetch(
        `https://api.github.com/repos/${target.repo}/issues?state=open&sort=updated&direction=desc&per_page=20`,
        token
      );
      items = Array.isArray(raw) ? raw : [];
    } else {
      const query = `is:issue is:open no:assignee org:${target.org} label:bug,Bug,"help wanted","good first issue","Good First Issue"`;
      const data = await ghFetch(
        `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=10`,
        token
      );
      items = data && Array.isArray(data.items) ? data.items : [];
    }

    const scored = items
      .filter(i => !i.pull_request && !i.assignee)
      .map(i => ({
        repo: target.repo || (i.repository_url || '').replace('https://api.github.com/repos/', ''),
        number: i.number,
        title: i.title,
        url: i.html_url,
        comments: i.comments,
        labels: (i.labels || []).map(l => (typeof l === 'string' ? l : l.name)).slice(0, 4),
        updated: (i.updated_at || '').slice(0, 10),
        score: scoreIssue(i, target),
        role: target.role,
        policy: target.policy
      }))
      .filter(i => i.score >= 20)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    // Check competing open PRs via cached REST pulls list (zero extra Search API quota)
    const verified = [];
    for (const item of scored) {
      if (verified.length >= 2) break;
      const prTexts = await getOpenPrText(item.repo);
      const needle = new RegExp(`(?:#|\\b)${item.number}\\b`);
      const competing = prTexts.filter(t => needle.test(t)).length;
      if (competing === 0) {
        item.competingPrs = 0;
        verified.push(item);
      }
    }

    results.push({ target, items: verified });
  }

  return results;
}
