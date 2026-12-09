/**
 * Multi-Repo Versatility & Issue Orchestrator
 * Scans personal engineering repositories (STRICTLY excluding Chinmay-sonar)
 * and opens well-scoped engineering issues for missing tests, CI, or licenses
 * so work rotates naturally across the entire portfolio.
 */

const OWNER = 'Chinmay-sonar';
const EXCLUDED_REPOS = new Set(['Chinmay-sonar', 'agent-telemetry-log']);

async function ghApi(endpoint, token, options = {}) {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Chinmay-MultiRepo-Orchestrator',
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API ${res.status} on ${endpoint}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

export async function orchestrateMultiRepoIssues(token) {
  if (!token) {
    console.log('[i] Missing token; skipping multi-repo issue orchestration.');
    return [];
  }

  const repos = await ghApi(`/users/${OWNER}/repos?sort=updated&per_page=30`, token);
  const candidates = repos.filter(r => !r.archived && !EXCLUDED_REPOS.has(r.name));
  const created = [];

  for (const repo of candidates) {
    if (created.length >= 1) break; // At most 1 real hygiene issue per scheduled cycle

    const openIssues = await ghApi(`/repos/${OWNER}/${repo.name}/issues?state=open&per_page=10`, token);
    if (openIssues.some(i => !i.pull_request && i.title.includes('[Engineering Hygiene]'))) {
      continue;
    }

    let tree;
    try {
      tree = await ghApi(`/repos/${OWNER}/${repo.name}/git/trees/${repo.default_branch}?recursive=1`, token);
    } catch {
      continue;
    }

    const paths = (tree.tree || []).map(t => t.path);
    const hasCI = paths.some(p => p.startsWith('.github/workflows/'));
    const hasTests = paths.some(p => /(^|\/)(test|tests|__tests__|spec)(\/|$)|\.(test|spec)\.(js|ts|jsx|tsx|py)$/i.test(p));
    const hasLicense = paths.some(p => /^license(\.md|\.txt)?$/i.test(p));

    const gaps = [];
    if (!hasTests) gaps.push('- [ ] Add automated unit tests covering core modules');
    if (!hasCI) gaps.push('- [ ] Add GitHub Actions CI workflow (`.github/workflows/ci.yml`) to validate builds/tests on push & PR');
    if (!hasLicense && !repo.private) gaps.push('- [ ] Add permissive open-source `LICENSE` file');

    if (gaps.length === 0) continue;

    const issueBody = `### [Engineering Hygiene] Improve CI, test coverage, and repository standards in \`${repo.name}\`

Automated portfolio audit identified missing engineering standards in **${repo.name}**:

${gaps.join('\n')}

**Acceptance Criteria:**
- Branch-first PR workflow with automated verification passing cleanly.
- Zero tracked secrets or `.env` files.`;

    const issue = await ghApi(`/repos/${OWNER}/${repo.name}/issues`, token, {
      method: 'POST',
      body: JSON.stringify({
        title: `[Engineering Hygiene] Add ${!hasTests ? 'unit tests & ' : ''}${!hasCI ? 'CI workflow' : 'repository license'}`,
        body: issueBody
      })
    });
    console.log(`[+] Created hygiene issue in ${OWNER}/${repo.name}: ${issue.html_url}`);
    created.push({ repo: repo.name, url: issue.html_url });
  }

  return created;
}
