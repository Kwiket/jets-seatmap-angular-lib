# Dependabot: skip major updates we are not ready for

**What:**
- Dependabot no longer opens PRs for these major updates:
  - `@angular/*`, `ng-packagr`: Angular 22 needs TypeScript 6 and new library peer dependencies.
    Remove the rule when we upgrade to Angular 22.
  - `vitest`: Angular 21 supports vitest 4 only. Remove the rule when we upgrade to Angular 22.
  - `jsdom`: version 30+ needs Node 22.22.2+ or 24.15+. Remove the rule when we raise the minimum Node.
  - `actions/checkout`, `actions/setup-node`: v7 touches the publish workflows, which CI cannot run.
    Remove the rule at a release where the publish workflows can be checked.
- Minor and patch updates still come as before.

**Why:** These PRs cannot be merged now and came back every week.

**Clients:** none (repository tooling only).

**Links:** Task https://app.asana.com/1/11346199683971/project/1221047965910269/task/1221048100581365
