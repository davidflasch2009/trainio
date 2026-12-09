---
name: ship
description: Take an issue (or a task, filed as an issue first) to a pull or merge request that is ready to merge, and stop there. Works with GitHub and GitLab. Use when the user says "ship", "ship #12", "next issue", "continue #12" or asks to work on an issue. Without a number it takes the next issue.
user-invocable: true
---

# Ship

Take one issue to a PR (GitHub) or MR (GitLab) that is ready to merge. Never merge.

## 0. The repo's flow

- Tracker from `git remote`: `gh` for GitHub, `glab` for GitLab.
- Base branch: `dev` if the remote has one, else the default branch.
- Branch names, merge style, issue templates, labels, milestone, assignee and
  checks come from the repo's `CLAUDE.md`/`AGENTS.md`; they win over every
  default here. Defaults: squash merge, labels `bug`, `later`, `blocked`.
- Issue and MR texts go through files (`--body-file`, `--description-file`),
  never inline in the shell.

## 1. Pick the issue

- First clean up: `git fetch --prune`, then for each branch whose upstream is `[gone]`
  remove its worktree with `git worktree remove` (never `--force`) and delete the branch
  with `git branch -D`. Leave worktrees with uncommitted changes and name them in the report.
- A number given: that issue. A task given: file it as an issue first.
- Nothing given: the oldest open issue of the current milestone (else any) without
  `blocked` or `later`, without an open PR/MR and without open sub-issues;
  bugs before the rest.
- Before that, read the open `later` issues. One whose condition is met (its date
  has passed, the issue or feature it waits for is closed, the dependency exists):
  propose it with AskUserQuestion, doing it now first. On yes, remove `later` and
  take it; on no, take the next issue.
- An open PR/MR that closes the issue exists: continue on its branch.
- Too big for one PR, or vague: propose sub-issues with AskUserQuestion. On yes,
  create them (GitHub `--parent <n>`, GitLab linked issues) and take the first.
- State in one line which issue you take.

## 2. Work

- Learn the project from `README.md`, `CLAUDE.md` and `docs/`.
- Own git worktree off the latest `origin/<base>`. Commit after each step in the
  repo's style, staging files by name.
- After the first commit push and open a draft PR/MR against the base: the repo's
  template filled in, `Closes #<n>`. The description starts with the problem in
  1 to 2 sentences, not a list of changes.
- Stay within the issue. Anything else worth doing becomes a new issue unless one
  already covers it, linked in the PR; label it `later` if it can only be done later.

## 3. Proof

Evidence you saw yourself in this session:

- Reproduce the failure, fix it, watch the same reproduction pass.
- A focused test that fails without the change, when the repo has tests for it.
- For UI and runtime behaviour, run the app and look at it. A visible change gets
  before/after screenshots, motion or timing a short video. Never commit them on
  the PR branch. GitHub: push them to the orphan branch `pr-assets` and embed
  `https://github.com/<owner>/<repo>/blob/<sha>/<path>?raw=true`. GitLab: upload
  them with `glab api --method POST projects/:id/uploads -F file=@<path>` and embed
  the returned markdown.
- The fast checks and the slow tests the change touches.

Write under Verification what was checked and what was not. Without proof, ask
the user instead of calling the PR ready.

## 4. Ready

- Mark it ready. Wait for CI: GitHub `watch_pull_request` and end the turn;
  GitLab `glab ci status --live` in the background. Fix real failures, push,
  wait again. Merge the base in (or rebase, if the repo squashes) only on a
  conflict; being behind is no reason.
- Merge gate on the latest head: required checks green, mergeable, proof covers
  the whole diff.
- Report: PR/MR link, what changed, proof, and the decisions you made alone.
  The PR stays open for the user.
