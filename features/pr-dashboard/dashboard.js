(() => {
  const NODE_ATTR = 'data-ghux-prdash-node';
  const CACHE_TTL = 5 * 60 * 1000;
  const cache = new Map();
  const CONNECTIONS = {
    latestReviews: 'state author { login avatarUrl }',
    reviewRequests: `requestedReviewer {
      ... on User { login avatarUrl }
      ... on Bot { login avatarUrl }
      ... on Mannequin { login avatarUrl }
      ... on Team { login: slug avatarUrl }
    }`,
    reviewThreads: 'isResolved',
  };
  const REVIEW_STATES = {
    APPROVED: { cls: 'approved', label: 'approved' },
    CHANGES_REQUESTED: { cls: 'changes', label: 'changes requested' },
    COMMENTED: { cls: 'commented', label: 'commented' },
    DISMISSED: { cls: 'commented', label: 'dismissed' },
    PENDING: { cls: 'pending', label: 'review requested' },
  };

  let token = '';
  let controller = null;
  let pendingKey = '';
  let failed = null;
  let rendered = new WeakMap();

  function isActive() {
    const root = document.documentElement;
    return root.dataset.ghuxPage === 'pulls' && root.dataset.ghuxPrDash === 'on';
  }

  function repoFromPath() {
    const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/pulls(?:\/[^/]+)?\/?$/i);
    return match ? { owner: match[1], repo: match[2] } : null;
  }

  function rowsFor(repo) {
    const rows = [];
    const prefix = `/${repo.owner}/${repo.repo}/pull/`.toLowerCase();
    for (const link of document.querySelectorAll('a[data-testid="listitem-title-link"][href]')) {
      if (!link.pathname.toLowerCase().startsWith(prefix)) continue;
      const match = link.pathname.match(/\/pull\/(\d+)\/?$/i);
      const row = link.closest('li');
      if (!match || !row) continue;
      const author = row.querySelector('[data-testid="author-filter-link"]');
      const target = row.querySelector('[data-testid="timestamp-container"]')?.parentElement ||
        link.closest('[data-listview-item-title-container]');
      if (target) rows.push({ row, target, author, number: Number(match[1]) });
    }
    return rows;
  }

  function cleanup(row = document) {
    row.querySelectorAll(`[${NODE_ATTR}]`).forEach((node) => node.remove());
    row.querySelectorAll('.ghux-prdash-author').forEach((node) => node.classList.remove('ghux-prdash-author'));
    if (row === document) rendered = new WeakMap();
    else rendered.delete(row);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function avatar(actor, label) {
    const image = el('img', 'ghux-prdash-avatar');
    image.src = actor.avatarUrl;
    image.alt = label;
    image.title = label;
    image.width = 20;
    image.height = 20;
    image.loading = 'lazy';
    return image;
  }

  function reviewersFor(pr) {
    const reviewers = new Map();
    for (const review of pr.latestReviews.nodes) {
      if (!review.author || review.author.login === pr.author?.login || review.state === 'PENDING') continue;
      reviewers.set(review.author.login, { ...review.author, state: review.state });
    }
    for (const request of pr.reviewRequests.nodes) {
      const actor = request.requestedReviewer;
      if (!actor?.login || actor.login === pr.author?.login) continue;
      reviewers.set(actor.login, { ...actor, state: 'PENDING' });
    }
    return [...reviewers.values()];
  }

  function render(entry, data) {
    const previous = rendered.get(entry.row);
    if (previous?.data === data && previous.author === entry.author &&
      previous.details.parentElement === entry.target &&
      (!entry.author || !data.pr.author || entry.author.querySelector(`[${NODE_ATTR}]`))) return;
    cleanup(entry.row);
    const pr = data.pr;
    const details = el('span', 'ghux-prdash-details');
    details.setAttribute(NODE_ATTR, '');

    if (pr.author?.avatarUrl) {
      const image = avatar(pr.author, `Creator: ${pr.author.login}`);
      if (entry.author) {
        image.alt = '';
        image.setAttribute(NODE_ATTR, '');
        entry.author.append(image);
        entry.author.classList.add('ghux-prdash-author');
      } else {
        details.append(image);
      }
    }

    const branches = el('span', 'ghux-prdash-branch');
    branches.title = `${pr.headRefName} → ${pr.baseRefName}`;
    branches.append(
      el('span', 'ghux-prdash-ref', pr.headRefName),
      document.createTextNode(' → '),
      el('span', 'ghux-prdash-ref', pr.baseRefName)
    );
    details.append(branches);

    const reviewers = reviewersFor(pr);
    if (reviewers.length) {
      const stack = el('span', 'ghux-prdash-stack');
      for (const reviewer of reviewers) {
        const state = REVIEW_STATES[reviewer.state] || REVIEW_STATES.PENDING;
        const ring = el('span', `ghux-prdash-ring ${state.cls}`);
        ring.append(avatar(reviewer, `${reviewer.login}: ${state.label}`));
        stack.append(ring);
      }
      details.append(stack);
    }

    const threads = pr.reviewThreads.nodes;
    const resolved = threads.filter((thread) => thread.isResolved).length;
    const state = !threads.length ? 'empty' : resolved === threads.length ? 'resolved' : 'open';
    const progress = el('span', `ghux-prdash-progress ${state}`, `${resolved}/${threads.length} resolved`);
    progress.title = `${resolved} of ${threads.length} review discussions resolved`;
    progress.setAttribute('aria-label', progress.title);
    details.append(progress);
    entry.target.append(details);
    rendered.set(entry.row, { data, author: entry.author, details });
  }

  async function request(query, variables, auth, signal) {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      signal,
    });
    const data = await response.json();
    if (!response.ok || data.errors) throw new Error(data.errors?.[0]?.message || data.message || `${response.status}`);
    return data.data;
  }

  async function fetchPrs(repo, numbers, auth, signal) {
    const connections = Object.entries(CONNECTIONS).map(([field, selection]) =>
      `${field}(first: 100) { nodes { ${selection} } pageInfo { hasNextPage endCursor } }`
    ).join('\n');
    const fields = numbers.map((number) => `pr${number}: pullRequest(number: ${number}) {
      number headRefName baseRefName author { login avatarUrl }
      ${connections}
    }`).join('\n');
    const query = `query ($owner: String!, $repo: String!) {
      repository(owner: $owner, name: $repo) { ${fields} }
    }`;
    const data = await request(query, repo, auth, signal);
    const prs = Object.values(data.repository).filter(Boolean);
    for (const pr of prs) {
      for (const [field, selection] of Object.entries(CONNECTIONS)) {
        const connection = pr[field];
        while (connection.pageInfo.hasNextPage) {
          const next = await request(`query ($owner: String!, $repo: String!, $number: Int!, $cursor: String!) {
            repository(owner: $owner, name: $repo) {
              pullRequest(number: $number) {
                ${field}(first: 100, after: $cursor) {
                  nodes { ${selection} } pageInfo { hasNextPage endCursor }
                }
              }
            }
          }`, { ...repo, number: pr.number, cursor: connection.pageInfo.endCursor }, auth, signal);
          const page = next.repository.pullRequest[field];
          connection.nodes.push(...page.nodes);
          connection.pageInfo = page.pageInfo;
        }
      }
    }
    return prs;
  }

  function cancel() {
    controller?.abort();
    controller = null;
    pendingKey = '';
  }

  async function refresh() {
    const repo = repoFromPath();
    if (!isActive() || !token || !repo) {
      cancel();
      cleanup();
      return;
    }
    const key = `${repo.owner}/${repo.repo}`.toLowerCase();
    const rows = rowsFor(repo);
    const missing = new Set();
    for (const entry of rows) {
      const data = cache.get(`${key}/${entry.number}`);
      if (data && Date.now() - data.fetchedAt < CACHE_TTL) {
        if (data.pr) render(entry, data);
        else cleanup(entry.row);
      } else {
        cleanup(entry.row);
        missing.add(entry.number);
      }
    }
    if (!missing.size) {
      cancel();
      return;
    }
    const requestKey = `${key}:${[...missing].sort((a, b) => a - b).join(',')}`;
    if (pendingKey === requestKey || (failed?.key === requestKey && Date.now() < failed.until)) return;
    cancel();
    const current = new AbortController();
    controller = current;
    pendingKey = requestKey;
    try {
      const prs = await fetchPrs(repo, [...missing], token, current.signal);
      if (controller !== current) return;
      for (const number of missing) {
        const pr = prs.find((item) => item.number === number) || null;
        cache.set(`${key}/${number}`, { pr, fetchedAt: Date.now() });
      }
      failed = null;
    } catch (error) {
      if (controller !== current || error.name === 'AbortError') return;
      failed = { key: requestKey, until: Date.now() + CACHE_TTL };
    } finally {
      if (controller === current) {
        controller = null;
        pendingKey = '';
        schedule();
      }
    }
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      refresh();
    });
  }

  chrome.storage.local.get({ githubToken: '' }, (config) => {
    token = config.githubToken;
    schedule();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.githubToken) return;
    token = changes.githubToken.newValue || '';
    cancel();
    cache.clear();
    failed = null;
    cleanup();
    schedule();
  });
  new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.target.closest?.(`[${NODE_ATTR}]`)) continue;
      const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
      if (nodes.length && nodes.every((node) => node.nodeType === 1 && node.hasAttribute(NODE_ATTR))) continue;
      schedule();
      return;
    }
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-ghux-page', 'data-ghux-pr-dash'],
    childList: true,
    subtree: true,
  });
  document.addEventListener('ghux:navigation', () => {
    cancel();
    failed = null;
    schedule();
  });
  window.setInterval(schedule, CACHE_TTL);
  schedule();
})();
