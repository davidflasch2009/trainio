---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

From [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, see `LICENSE`), changed to ask through the question tool.

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Then wait for the user's answers before the next round.

Ask every question through the harness's question tool (Claude Code: `AskUserQuestion`), never as text in the reply:

- One decision per question, at most 4 questions per call; a larger frontier takes several calls in the same round.
- 2 to 4 options per question. Your recommended answer is the first option, its label ending in "(Recommended)". The user can always answer freely.
- Each question stands on its own: name what it is about and the fact it rests on, since the user may see only the dialog.
- An open question with no sensible options (a name, a description) still goes through the tool, with your best guesses as options.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, web, tools), look it up yourself; don't ask the user for anything you could find. Only the questions downstream of an open fact wait for it; ask the rest of the frontier now. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Then summarize the decisions and do not act on them until the user confirms you have reached a shared understanding.
