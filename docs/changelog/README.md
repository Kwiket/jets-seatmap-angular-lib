# Changelog

One short file per pull request. The newest change is the file with the latest date.

Release notes per version live in [GitHub Releases](https://github.com/Kwiket/jets-seatmap-angular-lib/releases).

## Rules

- Every PR adds one file here.
- File name: `YYYY-MM-DD-<short-slug>.md`. Date = the day the PR is opened. Slug = a few words, e.g. the task name.
- As short as possible, only the essence. Usually 5-10 lines; longer only for big changes, still short bullets.
- No filler, no code details.
- **Clients:** `none`, or what changes for library users. Mark breaking changes with **breaking** and say what
  to do.
- **Links:** the tracker task URL only. No PR link: GitHub shows the PR for the commit that added the file.
  No task: no Links line.

## Template

```markdown
# <title>

**What:**
- <1-3 bullets>

**Why:** <one line>

**Clients:** none | <what changes for library users; mark **breaking**>

**Links:** Task <url>
```

## Example

```markdown
# Preset colour themes

**What:**
- Five ready-made `colorTheme` presets exported from the package.

**Why:** Hosts get a good look without writing a full theme.

**Clients:** none (new exports only).
```
