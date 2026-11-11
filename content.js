const FEATURES = [
  {
    id: 'word-wrap',
    storageKey: 'wordWrapEnabled',
    defaultValue: false,
    attr: 'ghuxWrap',
  },
  {
    id: 'split-view',
    storageKey: 'splitViewEnabled',
    defaultValue: true,
    attr: 'ghuxSplit',
  },
  {
    id: 'diff-minimap',
    storageKey: 'diffMinimapEnabled',
    defaultValue: true,
    attr: 'ghuxMinimap',
  },
  // Quick approve lives on the PR conversation page (Reviewers sidebar)
  // and next to the Submit review control on the PR diff pages.
  {
    id: 'quick-approve',
    storageKey: 'quickApproveEnabled',
    defaultValue: true,
    attr: 'ghuxApprove',
    pages: ['pr', 'diff'],
  },
  // Repo cleanup lives on the repositories tab of your own profile.
  {
    id: 'repo-cleanup',
    storageKey: 'repoCleanupEnabled',
    defaultValue: false,
    attr: 'ghuxCleanup',
    page: 'repos',
  },
  // PR dashboard replaces the pull request list of a repository.
  {
    id: 'pr-dashboard',
    storageKey: 'prDashboardEnabled',
    defaultValue: false,
    attr: 'ghuxPrDash',
    page: 'pulls',
  },
  // Commit grouping lives on the PR conversation timeline.
  {
    id: 'pr-commits',
    storageKey: 'prCommitsEnabled',
    defaultValue: false,
    attr: 'ghuxCommits',
    page: 'pr',
  },
];

// Only diff "main pages" get GHUX treatment. Embedded diffs elsewhere
// (PR conversation comments, suggested changes, ...) stay untouched.
// Note: GitHub's new PR diff experience uses /pull/<n>/changes instead of
// /pull/<n>/files — same React diff view, both must match.
const DIFF_PAGE_RE =
  /^\/[^/]+\/[^/]+\/(?:pull\/\d+\/(?:files|changes|commits\/[0-9a-f]+)|commit\/[0-9a-f]+|compare\/\S)/i;

const isDiffPage = () => DIFF_PAGE_RE.test(location.pathname);

// PR pages with the Reviewers sidebar (conversation, commits, checks).
// Diff tabs are excluded: those are handled by DIFF_PAGE_RE above.
const PR_PAGE_RE = /^\/[^/]+\/[^/]+\/pull\/\d+(?:\/|$)/i;

const isPrPage = () => PR_PAGE_RE.test(location.pathname);

// The repositories tab on a user profile: /<user>?tab=repositories
const PROFILE_PAGE_RE = /^\/[^/]+\/?$/i;

const isReposPage = () =>
  PROFILE_PAGE_RE.test(location.pathname) &&
  new URLSearchParams(location.search).get('tab') === 'repositories';

// The pull request list of a repository: /owner/repo/pulls
const PULLS_PAGE_RE = /^\/[^/]+\/[^/]+\/pulls\/?$/i;

const isPullsPage = () => PULLS_PAGE_RE.test(location.pathname);

const state = {};

function refresh() {
  const root = document.documentElement;
  const diff = isDiffPage();
  const pr = !diff && isPrPage();
  const repos = !diff && !pr && isReposPage();
  const pulls = !diff && !pr && !repos && isPullsPage();
  if (diff) {
    root.dataset.ghuxPage = 'diff';
  } else if (pr) {
    root.dataset.ghuxPage = 'pr';
  } else if (repos) {
    root.dataset.ghuxPage = 'repos';
  } else if (pulls) {
    root.dataset.ghuxPage = 'pulls';
  } else {
    delete root.dataset.ghuxPage;
  }
  const pageFlags = { diff, pr, repos, pulls };
  for (const feature of FEATURES) {
    const pages = feature.pages || [feature.page || 'diff'];
    const onPage = pages.some((p) => pageFlags[p]);
    const value = state[feature.storageKey];
    if (!onPage || value === undefined) {
      delete root.dataset[feature.attr];
    } else {
      root.dataset[feature.attr] = value ? 'on' : 'off';
    }
  }
}

for (const feature of FEATURES) {
  chrome.storage.sync.get(
    { [feature.storageKey]: feature.defaultValue },
    (result) => {
      state[feature.storageKey] = result[feature.storageKey];
      refresh();
    }
  );
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  for (const feature of FEATURES) {
    const change = changes[feature.storageKey];
    if (change) state[feature.storageKey] = change.newValue;
  }
  refresh();
});

let lastRoute = `${location.pathname}${location.search}`;

function routeKey() {
  return `${location.pathname}${location.search}`;
}

function handleNavigation() {
  const nextRoute = routeKey();
  if (nextRoute === lastRoute) return;
  lastRoute = nextRoute;
  refresh();
  document.dispatchEvent(new CustomEvent('ghux:navigation'));
}

for (const eventName of ['turbo:load', 'turbo:render', 'popstate']) {
  document.addEventListener(eventName, handleNavigation);
}
window.addEventListener('hashchange', handleNavigation);

window.setInterval(handleNavigation, 250);

refresh();
