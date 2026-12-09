---
name: auto-ship
description: Like ship, but merges the PR or MR itself once the merge gate passes. Use only when the user says "auto-ship" or "auto ship".
user-invocable: true
---

# Auto-ship

Follow [ship](../ship/SKILL.md) completely. Once the PR/MR is ready and the
proof covers the whole diff, merge it with the repo's merge style:

- GitHub: `gh pr merge <n> --squash --delete-branch --auto`.
- GitLab: `glab mr merge <n> --remove-source-branch` (auto-merge is on, so it
  merges when the pipeline passes); add `--squash` only if the repo squashes.

Keep waiting until it is merged and fix real CI failures. Never use `--admin`
or bypass a rule. `Closes #n` closes the issue only on the default branch;
after a merge into another base close it by hand with a link to the merge.
Report the link and the merge commit.

If the gate cannot pass, stop as `ship` does and leave the PR/MR open.
