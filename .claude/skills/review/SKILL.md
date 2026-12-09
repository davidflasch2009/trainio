---
name: review
description: Fresh review of the whole project; files real findings as issues (GitHub or GitLab) and closes issues that no longer apply. No code changes. Use when the user asks for a review, audit or health check of the project.
user-invocable: true
---

# Review

Find what is wrong or missing in the project, file it, and say honestly how far
you looked. Look wide; the hints below are places past reviews missed, not a
checklist to work off.

## Setup

- `git fetch --prune` and review a detached worktree at `origin/dev` if it
  exists, else the default branch; never the local checkout. Name the commit.
- Tracker from `git remote` (`gh` or `glab`). Templates, labels, milestone,
  assignee and issue language come from the repo's `CLAUDE.md` and existing issues.
- Own database, port and env; never touch the user's containers.

## Look

Learn what the project is for, then use it the way its users would and read
the code the way an attacker and a tired teammate would. Run the
gates; a broken one is a finding, and so is a green one that checks little.

Often missed:

- what happens on reruns, duplicates, partial failure, concurrency and
  deletion, above all where data leaves for an outside service
- real services instead of fakes, where credentials exist
- whether the deployed version is the tested one
- docs, rules and closed issues that no longer match the code
- rules that only a text enforces, where a lint, type or test could
- secrets and personal data in tracked files

## File

Load all issues right before filing; others file in parallel. Add new facts to
an open issue that covers a finding; skip closed `wontfix` ones; close open
issues whose problem is gone, with a one-line reason.

One issue per finding: what is wrong, where, and how it showed (reproduced,
measured or read only). Name the problem, not the patch. Small findings go
together into one checklist issue per area. Bodies go through files, never
inline in the shell. Read back a sample afterwards: labels, milestone, assignee.

## Report

The reviewed commit, the issues filed, commented and closed with links, what
you looked at and what not, and where another round would most likely find
more. Commit nothing.
