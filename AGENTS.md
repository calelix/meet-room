<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

# Repository Development Rules

## General Development Principles

Behavioral guidelines to reduce common LLM coding mistakes.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

Before finishing, verify that every changed line traces directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## Project Work Standards

### Basic Principles

- Confirm the cause first.
- Write each request concisely and explicitly state what is prohibited.

### Requests and Scope of Changes

- List refactoring, formatting changes, and renaming only as separate proposals.
- Obtain approval before adding new packages, changing the database schema, or modifying authentication, authorization, or payment logic.
- For destructive commands such as deleting or reinitializing a database, force-pushing, or performing a Git reset, write only an execution plan.

### Comments

Assume nearly all comments are unnecessary. Write or keep a comment only if it fits one of the five exceptions below and omitting it would lose necessary information or affect required tool behavior.

- Legal notices or license headers.
- Explanations of non-obvious behavior required by an external dependency, platform, vendor, or protocol that this repository cannot change.
- Necessary tool directives such as `// prettier-ignore` or scoped suppressions for faulty, overly strict, or style-only lint rules.
- Doc comments that define a public API contract, including caller requirements, guarantees, or side effects.
- Issue or RFC links that explain constraints the code cannot express.

Enforce constraints this repository controls through APIs, types, lint rules, or tests.

### Vendored CSS

- Store only unmodified external CSS with a traceable, reproducible source in the vendor directory. ESLint and Prettier skip CSS in this directory.
- Keep app-specific CSS overrides in stylesheets covered by ESLint and Prettier.
- Move existing CSS into the vendor directory only when the user explicitly directs you to.

### Task Separation

- Start a new Codex thread when the objective changes. Assign exactly one objective to each thread and each subagent. When the cause is unclear, separate the investigation from the fix. When changing both the UI and the API, split the work into frontend and backend tasks.
- Split large features into planning, implementation, and QA. If the work includes deployment, separate the changes from release checks. When a review is needed, separate implementation from review.

### Subagent Delegation

- When delegating, assign work according to the role descriptions in `.codex/agents/`.
- If the same failure occurs twice with Terra or the cause spans multiple layers, assign analysis and planning to `t2-analyst`. Once analysis and planning are complete, hand off implementation to `t1-implementer` or `t1-complex-implementer` based on the implementation scope.
- If a difficult problem remains unresolved after two attempts with Sol, decide whether to assign the analysis to `t3-deep-analyst`.
- Use `xhigh` or `max` once, with the scope limited to one of analysis, planning, or review.

### Verification and Completion Reporting

- Before finishing, check the size of the diff, run the relevant tests, and perform manual checks. For UI changes, use a browser to inspect the rendered UI and check for console errors. Check the affected data flow.
- When using Superpowers, use `systematic-debugging` to investigate the cause and `verification-before-completion` to verify the work before finishing. Use GitHub to check PRs and investigate CI failures.
- Before deployment, review the diff summary and check for changes to authentication, authorization, payment, or data. Check for new packages and database migrations, review test results, identify screens that need manual verification, and confirm the rollback procedure. Report the highest-risk items first.
- In the completion report, list the files changed, the reasons for the changes, verification commands and results, and remaining risks. For bug fixes, also explain the cause.

### Documentation and Responses

- `docs/solutions/` records verified fixes, best practices, and workflow patterns. Entries are grouped by category and use YAML frontmatter (`module`, `tags`, `problem_type`) for lookup when planning or implementing changes, debugging issues, or making decisions in documented areas.
- Check the document's purpose, who it can be shared with, and whether sources are required. Distinguish facts, interpretations, and proposals. Mark content absent from the source material as `Needs confirmation`. For competitor research, record the source URLs and the date you checked them.
- For public-facing copy, check that it accurately describes the actual functionality and that you have permission to use customer names and figures. Flag exaggerations, unsupported figures, and legal or brand risks.
- Communicate outcomes, evidence, and blockers directly and concisely. Omit formulaic greetings, self-praise, unnecessary explanations, apologies, self-blame, euphemisms, exaggeration, meaningless modifiers, decorative emoji, and repeated summaries.
- Use one line each for work completed, work remaining, and work that failed. Include file paths and line numbers, along with the actual commands and their output. Mark anything uncertain as `Unverified`.
