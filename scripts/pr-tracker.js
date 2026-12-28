/**
 * Daily Upstream PR, Review & Growth Tracker
 * Tracks all external Pull Requests authored by @Chinmay-sonar, their
 * merge/review/CI states, follower count, repository stars, and GSoC org reach.
 */

const LOGIN = 'Chinmay-sonar';

export async function fetchGrowthAndPRState(token) {
  if (!token) {
    throw new Error('Token required for GitHub GraphQL growth & PR tracking');
  }

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const query = `query {
    user(login: "${LOGIN}") {
      followers { totalCount }
      following { totalCount }
      repositories(first: 100, privacy: PUBLIC, isFork: false) {
        totalCount
        nodes { name stargazerCount forkCount }
      }
      last30d: contributionsCollection(from: "${thirtyDaysAgo}", to: "${now.toISOString()}") {
        totalCommitContributions
        totalIssueContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
      }
      pullRequests(first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) {
        totalCount
        nodes {
          number
          title
          url
          state
          merged
          createdAt
          updatedAt
          mergedAt
          reviewDecision
          comments { totalCount }
          reviews { totalCount }
          repository {
            nameWithOwner
            isPrivate
            stargazerCount
            owner { login }
          }
          commits(last: 1) {
            nodes {
              commit {
                statusCheckRollup { state }
              }
            }
          }
        }
      }
    }
  }`;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      'Authorization': `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Chinmay-GSoC-Tracker'
    },
    body: JSON.stringify({ query })
  });

  if (!res.ok) {
    throw new Error(`GraphQL HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }

  const payload = await res.json();
  if (payload.errors) {
    throw new Error(`GraphQL error: ${JSON.stringify(payload.errors).slice(0, 200)}`);
  }

  const u = payload.data.user;
  const allPrs = u.pullRequests.nodes || [];
  const externalPrs = allPrs.filter(pr => pr.repository.owner.login.toLowerCase() !== LOGIN.toLowerCase());
  const externalMerged = externalPrs.filter(pr => pr.merged);
  const externalOpen = externalPrs.filter(pr => pr.state === 'OPEN');
  const externalClosedUnmerged = externalPrs.filter(pr => pr.state === 'CLOSED' && !pr.merged);

  const totalStars = (u.repositories.nodes || []).reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
  const totalForks = (u.repositories.nodes || []).reduce((sum, r) => sum + (r.forkCount || 0), 0);

  const resolvedExternal = externalMerged.length + externalClosedUnmerged.length;
  const mergeRatePct = resolvedExternal > 0 ? Math.round((externalMerged.length / resolvedExternal) * 100) : null;

  const uniqueExternalRepos = [...new Set(externalPrs.map(pr => pr.repository.nameWithOwner))];
  const uniqueExternalOrgs = [...new Set(externalPrs.map(pr => pr.repository.owner.login))];

  const actionQueue = externalOpen.map(pr => {
    const ciState = pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state || 'NONE';
    const ageDays = Math.floor((now.getTime() - new Date(pr.updatedAt).getTime()) / (24 * 60 * 60 * 1000));
    const flags = [];
    if (pr.reviewDecision === 'CHANGES_REQUESTED') flags.push('CHANGES_REQUESTED');
    if (ciState === 'FAILURE' || ciState === 'ERROR') flags.push(`CI_${ciState}`);
    if (ageDays >= 7) flags.push(`STALE_${ageDays}D`);
    return {
      repo: pr.repository.nameWithOwner,
      number: pr.number,
      title: pr.title,
      url: pr.url,
      stars: pr.repository.stargazerCount,
      ciState,
      reviewDecision: pr.reviewDecision || 'PENDING',
      comments: pr.comments.totalCount,
      reviews: pr.reviews.totalCount,
      ageDays,
      flags
    };
  });

  return {
    capturedAt: now.toISOString(),
    date: now.toISOString().split('T')[0],
    followers: u.followers.totalCount,
    following: u.following.totalCount,
    publicRepos: u.repositories.totalCount,
    totalStars,
    totalForks,
    last30d: u.last30d,
    externalStats: {
      total: externalPrs.length,
      merged: externalMerged.length,
      open: externalOpen.length,
      closedUnmerged: externalClosedUnmerged.length,
      mergeRatePct,
      uniqueRepos: uniqueExternalRepos.length,
      uniqueOrgs: uniqueExternalOrgs.length,
      orgs: uniqueExternalOrgs
    },
    externalMerged: externalMerged.map(pr => ({
      repo: pr.repository.nameWithOwner,
      number: pr.number,
      title: pr.title,
      url: pr.url,
      mergedAt: (pr.mergedAt || '').slice(0, 10),
      stars: pr.repository.stargazerCount
    })),
    actionQueue
  };
}
