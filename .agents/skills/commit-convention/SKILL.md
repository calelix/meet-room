---
name: commit-convention
description: Use when asked to split changes into Git commits, write or review commit messages, or create local commits in this repository.
---

# Commit conventions

- Use read-only operations when proposing a split, drafting a commit message, or reviewing one.
- Stage changes and create commits only when asked to create local commits.

## Split changes into commits

- Complete one objective per commit. Each change must contribute to the same specific outcome.
  - Split changes when there is a reason to review or revert them separately and each intermediate commit works and can be verified.
- Later commits may depend on verifiable earlier commits.
- Commit bug fixes with their regression tests. Keep schemas and generated files together when they must match. Commit dependency declarations with their lockfiles.
- Include any documentation and configuration changes needed to keep the contract consistent.
- If the deployment has a defined order or involves a database backfill, verify compatibility between the code versions and data that will coexist at each stage.

## Commit messages

- Write all commit messages in English.
- Write a one-line subject in the form `<type>: <change summary>`.
  - Identify what changed and how. Choose the type that matches the main purpose of the change.
- If you cannot inspect the changes, check only the message language, format, and whether the type is allowed.

### Types

- `feat` for new features
- `fix` for bug fixes
- `docs` for documentation additions or edits
- `style` for formatting changes that preserve code behavior
- `refactor` for structural improvements that preserve behavior
- `perf` for performance improvements
- `test` for additions or changes to tests
- `build` for changes to build configuration or dependencies
- `ci` for changes to CI configuration or scripts
- `chore` for other maintenance
- `revert` for reverting a previous commit

## Create a commit

### Scope and candidate

- **Scope**
  - Run `git status` to identify any Git operation in progress, such as a merge, rebase, or cherry-pick. Hold the commit if completing that operation is outside the request.
  - Read the relevant staged and unstaged diffs and the contents of any untracked files in scope.
  - Select only the requested changes, even within a single file. Preserve out-of-scope content and its staging state.
  - Hold the commit if you cannot determine the scope or isolate the changes safely.
- **Candidate**
  - A plain `git commit` records the entire index. When you specify only paths, Git records the working tree contents of those tracked paths.
  - Compare the full diff that the chosen method will record with the requested scope. If `git status` shows a path that belongs in the candidate diff and the diff omits it, find out why. Hold the commit if you cannot determine what it would record.
  - For every commit method, check in advance which changes will remain staged after the commit.
    - If you specify paths, check that out-of-scope changes already staged in those same paths will remain staged.
    - If you use a separate index, run `git diff --cached <candidate-tree>` against the original index to see what will remain staged after the commit.

### Verification

- Record the target branch or detached `HEAD` state, any Git operation in progress, the base commit, and the candidate tree ID or full diff.
- If you identify a hook that changes the candidate, confirm that the hook's changes are in scope and verify them.
- Run the relevant checks on the actual candidate.
  - If changes outside the candidate could affect the checks, isolate the candidate and run the checks there.
- **Failed checks**
  - Hold the commit.
  - If the same failure occurs on the base commit under the same conditions and you confirm it is unrelated to the current change, report it as a pre-existing failure. Proceed only if both the user and the repository rules allow committing with that failure.
- **Unverified checks**
  - Report any checks you could not run.
  - Hold the commit if the user or repository requires any of those checks.

### Execution and results

- **Before committing**
  - Recheck the commit target, any Git operation in progress, the base commit, and the candidate.
  - If any of these changed, start again with the scope check.
- **Commit failure**
  - Before retrying, recheck the commit target, any Git operation in progress, `HEAD`, the index, and the working tree.
- **Check the result**
  - Compare the actual commit target, parent commits, contents, and subject with what you expected. Also compare the remaining staged and unstaged changes with what you expected.
  - If you find a difference, stop before creating any further commits.
  - If the recorded content differs from the verified candidate, report the commit as unverified.
- **Report**
  - Report the actual commit hash and subject, along with the verification commands and results.
  - If there are any discrepancies, failures, or holds, report the reasons.
