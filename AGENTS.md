<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## UbatKu continuity (vault task board & progress)

- **Canonical execution plan:** `UbatKu_Task_Board.md` in the project's Obsidian vault folder `projects/UbatKu/`. Task IDs (MEM, RULE, FE, BE, QA and DEMO series) are the single source of truth for execution status. Do not maintain conflicting status tables elsewhere.
- **Vault resolution:** the vault root is documented in the user-level workspace `AGENTS.md` used by OpenCode ("Daily logging (Obsidian)" section). On the original workstation it resolves to `..\..\OBSIDIAN\OPENCODE` relative to this repository root. If the vault cannot be located from either source, ask the user for the path — do not guess and do not write notes outside the vault.
- **Session startup:** read this file → resolve the vault → read `projects/UbatKu/UbatKu.md` (current-state snapshot) → read the selected task in `UbatKu_Task_Board.md` plus its dependencies and per-task record. Confirm branch, HEAD, staged/unstaged/untracked changes and relevant source before continuing. Do not load every historical session note.
- **Checkpointing:** at meaningful milestones and before stopping, update the task's per-task progress record in the board, the snapshot in `UbatKu.md`, and the session note `projects/UbatKu/sessions/YYYY-MM-DD.md` (Asia/Kuala_Lumpur dates; append to the same-day note if one exists). Read back the checkpoint. Never store secrets (`.env` values, API keys) or real patient data in notes.
- **Status rules:** statuses and evidence rules are defined in the task board (`todo`, `in_progress`, `blocked`, `needs_verification`, `done`, `deferred`). `done` requires acceptance criteria met with recorded evidence. Implementation, verification, commit, push and deployment are tracked separately — a typecheck pass or dev-server 200 does not establish a production build or full user flow.
- **Scope discipline:** a task request authorises its implementation and verification only. Do not commit, push, merge or deploy unless the user separately requests it. Preserve the backend/frontend ownership split documented in the task board.
