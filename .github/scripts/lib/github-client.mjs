/**
 * Minimal, strict GitHub REST API client using Node.js native fetch.
 * All non-OK HTTP responses raise descriptive errors rather than failing silently.
 */

const GITHUB_API_BASE = 'https://api.github.com';
const USER_AGENT = 'eventbuddy-github-automation';

/**
 * Creates a GitHub API client bound to a repository and token.
 *
 * @param {string} token
 * @param {string} repository - "owner/repo"
 * @param {typeof fetch} [fetchImpl]
 */
export function createGitHubClient(token, repository, fetchImpl = globalThis.fetch) {
  if (!token) {
    throw new Error('GITHUB_TOKEN is required to initialize GitHub API client.');
  }
  if (!repository || !repository.includes('/')) {
    throw new Error(`Invalid GITHUB_REPOSITORY format: "${repository}"`);
  }

  const [owner, repo] = repository.split('/');

  async function request(method, path, body = undefined) {
    const url = path.startsWith('http')
      ? path
      : `${GITHUB_API_BASE}/repos/${owner}/${repo}${path}`;

    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': USER_AGENT
    };

    const options = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    const res = await fetchImpl(url, options);
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!res.ok) {
      const apiMsg =
        data && typeof data === 'object' && data.message ? data.message : text;
      const acceptedPerms = res.headers?.get?.('x-accepted-github-permissions');
      const requestId = res.headers?.get?.('x-github-request-id');
      const headerDetails = [
        acceptedPerms ? `accepted-permissions: ${acceptedPerms}` : null,
        requestId ? `request-id: ${requestId}` : null
      ]
        .filter(Boolean)
        .join(', ');
      const err = new Error(
        `GitHub API ${method} ${path} failed with HTTP ${res.status}: ${apiMsg}${headerDetails ? ` [${headerDetails}]` : ''}`
      );
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  async function listComments(issueNumber) {
    const all = [];
    let page = 1;
    const perPage = 100;

    while (true) {
      const batch = await request(
        'GET',
        `/issues/${issueNumber}/comments?per_page=${perPage}&page=${page}`
      );
      if (!Array.isArray(batch)) {
        throw new Error(
          `Unexpected non-array response listing comments for #${issueNumber}`
        );
      }
      all.push(...batch);
      if (batch.length < perPage) break;
      page += 1;
    }

    return all;
  }

  return {
    owner,
    repo,
    request,
    getIssue: (issueNumber) => request('GET', `/issues/${issueNumber}`),
    getPullRequest: (prNumber) => request('GET', `/pulls/${prNumber}`),
    listPullRequestReviews: async (prNumber) => {
      const allReviews = [];
      let page = 1;
      const perPage = 100;
      while (true) {
        const batch = await request(
          'GET',
          `/pulls/${prNumber}/reviews?per_page=${perPage}&page=${page}`
        );
        if (!Array.isArray(batch)) {
          throw new Error(
            `Unexpected non-array response listing reviews for PR #${prNumber}`
          );
        }
        allReviews.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
      }
      return allReviews;
    },
    requestReviewers: (prNumber, reviewers) =>
      request('POST', `/pulls/${prNumber}/requested_reviewers`, { reviewers }),
    listPullRequests: async ({ state = 'open', head = undefined } = {}) => {
      const allPrs = [];
      let page = 1;
      const perPage = 100;
      const maxPages = 10;
      while (page <= maxPages) {
        const params = new URLSearchParams({
          state,
          per_page: String(perPage),
          page: String(page)
        });
        if (head) params.set('head', head);
        const batch = await request('GET', `/pulls?${params.toString()}`);
        if (!Array.isArray(batch)) {
          throw new Error(`Unexpected non-array response listing pull requests (page ${page})`);
        }
        allPrs.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
      }
      return allPrs;
    },
    listPullRequestFiles: async (prNumber) => {
      const allFiles = [];
      let page = 1;
      const perPage = 100;
      while (true) {
        const batch = await request(
          'GET',
          `/pulls/${prNumber}/files?per_page=${perPage}&page=${page}`
        );
        if (!Array.isArray(batch)) {
          throw new Error(
            `Unexpected non-array response listing changed files for PR #${prNumber}`
          );
        }
        allFiles.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
      }
      return allFiles;
    },
    listRepositoryLabels: async () => {
      const allLabels = [];
      let page = 1;
      const perPage = 100;
      while (true) {
        const batch = await request('GET', `/labels?per_page=${perPage}&page=${page}`);
        if (!Array.isArray(batch)) {
          throw new Error('Unexpected non-array response listing repository labels');
        }
        allLabels.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
      }
      return allLabels;
    },
    createLabel: ({ name, color, description }) =>
      request('POST', '/labels', { name, color, description }),
    listComments,
    createComment: (issueNumber, body) =>
      request('POST', `/issues/${issueNumber}/comments`, { body }),
    updateComment: (commentId, body) =>
      request('PATCH', `/issues/comments/${commentId}`, { body }),
    addAssignees: (issueNumber, assignees) =>
      request('POST', `/issues/${issueNumber}/assignees`, { assignees }),
    removeAssignees: (issueNumber, assignees) =>
      request('DELETE', `/issues/${issueNumber}/assignees`, { assignees }),
    addLabels: (issueNumber, labels) =>
      request('POST', `/issues/${issueNumber}/labels`, { labels }),
    removeLabel: async (issueNumber, labelName) => {
      try {
        return await request(
          'DELETE',
          `/issues/${issueNumber}/labels/${encodeURIComponent(labelName)}`
        );
      } catch (err) {
        // Ignore 404 when label was already absent
        if (err.status === 404) return null;
        throw err;
      }
    },
    getCollaboratorPermission: (username) =>
      request(
        'GET',
        `/collaborators/${encodeURIComponent(username)}/permission`
      ),
    listWorkflowRunJobs: async (runId) => {
      const allJobs = [];
      let page = 1;
      const perPage = 100;
      while (true) {
        const res = await request(
          'GET',
          `/actions/runs/${runId}/jobs?per_page=${perPage}&page=${page}`
        );
        const jobs = Array.isArray(res?.jobs) ? res.jobs : null;
        if (!jobs) {
          throw new Error(
            `Malformed jobs payload for workflow run ${runId}`
          );
        }
        allJobs.push(...jobs);
        if (jobs.length < perPage || allJobs.length >= (res.total_count || 0)) {
          break;
        }
        page += 1;
      }
      return allJobs;
    }
  };
}
