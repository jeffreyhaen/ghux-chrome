<p align="center">
  <img src="icons/icon_full.png" alt="GHUX logo" width="180">
</p>

<h1 align="center">GHUX - GitHub UX</h1>

Chrome extension that improves the GitHub code review experience similar to Azure DevOps.

## Features

**Diff pages** (pull requests, commits, compare):

- **Word wrap** — toggle word wrapping in diffs (off by default)
- **Split view enhancements** — draggable divider, synchronized scrolling when word wrap is off, and scrollbar bars that stay pinned to the viewport bottom while scrolling long files (on by default)
- **Diff minimap** — marker strip for long, fully expanded files that contain both context and additions/deletions; click a marker to jump to it (on by default)

**Pull request pages**:

- **Quick review actions** — Approve split button alongside GitHub's own Submit review control, with a Reviewers-sidebar fallback on the conversation page: approve, approve with a fixed comment, or request changes. Native review controls stay visible. When a native review control is available, and always on diff pages, actions use GitHub's form so pending inline comments are submitted with the review (on by default)
- **Commit grouping** — consecutive push blocks of more than five commits in the conversation timeline collapse into one summary row (“pushed 36 commits · 5 days ago → 2 days ago”), keeping the 3 most recent commits visible; click the row to expand the original list again (off by default)

**Profile repositories tab** (`/<you>?tab=repositories`):

- **Repo cleanup** — delete button (trash icon) next to the Star dropdown on each of your own repositories; asks you to type the full `owner/repo` name to confirm and deletes via the GitHub API (off by default, requires a token)

**Pull request list** (`/<owner>/<repo>/pulls`):

- **PR dashboard** — replaces the native pull request list with an Azure DevOps board style table: Open/Draft/Merged/Closed state badges, checks status, creator avatars, open/resolved comment chips, reviewer avatars with status rings, branch flow (head → base), plus its own filter/search/sort toolbar and a ⇄ toggle back to the native list (off by default, requires a token). Loads up to 50 open and 25 recently updated closed/merged PRs, not the complete repository history. URLs with search/filter or pagination parameters keep GitHub's native list

All features can be toggled from the extension popup. Existing saved preferences are preserved; turn off commit grouping and the dashboard there if you previously enabled them and want to try GitHub's native layout. On diff pages, word wrap, split view enhancements, and the diff minimap can also be toggled from GitHub's diff settings menu.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Select **Load unpacked**
4. Choose this repository

Open a GitHub page and use the GHUX icon to configure the features.

## GitHub API token (optional)

Some features use the GitHub API instead of automating the GitHub interface,
which makes them faster and more reliable. A token is optional for **quick
review actions** in the conversation sidebar when no native review control
is available; without one, they fall back to UI automation. When a native
review control is available, and always on diff pages, reviews go through
GitHub's form so pending inline comments are submitted with them.

A token is required for **repo cleanup** (a repository can only be deleted
through the API) and **PR dashboard** (reviewer statuses and resolved comment
counts come from the GraphQL API). Without a token, repo cleanup is disabled
and the dashboard leaves GitHub's native pull request list in place.

Configure it once in the extension popup — all API-based features share the
same token. The token is stored locally (`storage.local`), never synced.

Which token to create:

- **Fine-grained token** with *Pull requests: read/write* (reviews) and
  *Administration: write* (repository delete) — scoped to a single
  organization or set of repositories
- **Classic token** with the `repo` scope (reviews) and `delete_repo` scope
  (repository delete) — works across all organizations and repositories you
  can access

If your organization enforces SAML SSO, authorize the token afterwards via
**Configure SSO** on the token page, otherwise the API returns `404 Not Found`.

## Development

GHUX is a Manifest V3 extension with no build step. After making changes, reload the extension from `chrome://extensions`.

## License

MIT
