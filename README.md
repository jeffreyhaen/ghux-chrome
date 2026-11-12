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

**Pull request list** (`/<owner>/<repo>/pulls`, including author-filtered lists):

- **PR list details** — adds creator and reviewer avatars, review status rings, source → target branches, and resolved/total review-discussion counts to GitHub's native list (on by default, requires a token). Replaces duplicate author text with an avatar; preserves native search, filters, sorting, checks, and pagination in both display densities. Counts refer to review discussions, not individual messages

All features can be toggled from the extension popup. Existing saved preferences are preserved; the former PR dashboard toggle now controls native-list details. On diff pages, word wrap, split view enhancements, and the diff minimap can also be toggled from GitHub's diff settings menu.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Select **Load unpacked**
4. Choose this repository

Open a GitHub page and use the GHUX icon to configure the features.

## GitHub API token (optional)

A token is optional for **quick review actions** in the conversation sidebar when no native review control
is available; without one, they fall back to UI automation. When a native
review control is available, and always on diff pages, reviews go through
GitHub's form so pending inline comments are submitted with them.

A token is required for **repo cleanup** (a repository can only be deleted
through the API) and **PR list details** (reviewer statuses and resolved discussion
counts come from the GraphQL API). Without a token or if the API request fails,
GitHub's native list and author text remain unchanged. API failures show an
explanation above the list with a Retry button.

Configure it once in the extension popup — all API-based features share the
same token. The token is stored locally (`storage.local`), never synced.

Which token to create:

- **Fine-grained token** — *Pull requests: read* for PR list details, or
  *Pull requests: read/write* to also submit reviews. Add *Administration: read/write*
  only for repository deletion. Scope access to the repositories you want to use
- **Classic token** — `repo` for PR list details and reviews; add `delete_repo`
  only for repository deletion. Access is limited by your account's permissions

If your organization enforces SAML SSO, authorize the token afterwards via
**Configure SSO** on the token page, otherwise the API returns `404 Not Found`.

## Development

GHUX is a Manifest V3 extension with no build step. After making changes, reload the extension from `chrome://extensions`.

## License

MIT
