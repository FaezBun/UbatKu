<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## UbatKu shared guidance

- **Determine behaviour from evidence:** current behaviour comes from executable configuration and runtime evidence (e.g. `lib/ilmu.ts` model constants, actual API responses), not from documentation. Flag documentation mismatches explicitly instead of fixing them silently. Never change models or other configuration just to make code match documentation — model changes require an explicit team decision and compatibility checks (image input, structured output).
- **Git state first:** confirm branch, HEAD and staged/unstaged/untracked changes before changing anything. Preserve unrelated work and the latest application code.
- **Verification honesty:** a passing typecheck or a dev-server HTTP 200 does not establish a production build, a full user flow, or deployed behaviour. Record implementation, verification, commit, push and deployment separately. A commit alone never marks a task done.
- **Scope discipline:** a task request authorises its implementation and verification only. Do not commit, push, merge or deploy unless separately requested. Preserve the backend/frontend ownership split (backend: `app/api/**`, `lib/ilmu.ts`, `lib/pipeline.ts`, `prisma/**`; frontend: pages, `components/**`, `lib/i18n.ts`, `lib/ui.ts` — see design.md).
- **Contract by agreement:** `shared/types.ts` is the single source of truth for the API contract; changes need agreement between both owners.
- **Optional personal continuity:** some contributors track execution progress in a personal Obsidian task board (`UbatKu_Task_Board.md` with MEM/RULE/FE/BE/QA/DEMO task IDs and status rules) that lives outside this repository. If your own local setup provides one, follow it for session startup and checkpointing. Otherwise work from this file, `prd.md`, `design.md` and Git. Do not ask other collaborators for their vault paths, and never commit vault files, personal notes or secrets.
