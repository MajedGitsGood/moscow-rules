---
name: release
description: >-
  Cut an approved release of Spymaster: smoke-test dev, roll CHANGELOG's [Unreleased] into a dated,
  versioned section, merge dev into main, tag, push, redeploy the Cloudflare Worker in the same step,
  publish a GitHub Release, and confirm the live site and Worker are healthy. Use only when the user
  says to release / ship / publish / "push to prod" / "make it live". Never on your own initiative:
  releases need the user's explicit OK.
---

# Release

Production is two things that must move together:
- **GitHub `main`**, which GitHub Pages serves at https://majedgitsgood.github.io/moscow-rules/
- **the Cloudflare Worker** `spymaster-api` (`worker/`), which only accepts the exact system prompts in
  `js/prompts.js`. If the page and the Worker disagree, open games lose Claude.

Work happens on the local `dev` branch. This skill is the only way it reaches production.

## Pre-flight (do not skip)

1. **On dev, clean tree.** `git status` clean, current branch `dev`.
2. **Tests.** `npm test` passes. If rules changed since the last release, `npm run simulate` too.
3. **Smoke-test.** Run the `smoke-test` skill. If it fails, stop and fix.
4. **Real content.** `CHANGELOG.md` `[Unreleased]` has at least one change bullet.
5. **What's going out.** `git log --oneline main..dev`. Show the user that list plus the
   `[Unreleased]` bullets, and say whether `js/prompts.js`, `api/models.js` or `worker/` changed
   (`git diff --stat main..dev -- js/prompts.js api/models.js worker/`), since that is what decides
   whether the Worker deploy is load-bearing. Get the user's go-ahead.

## Choose the version (semver)

From the latest `## [x.y.z]` heading in `CHANGELOG.md` (if there is none, this is `v1.0.0`):
- **patch**: fixes and small tweaks.
- **minor**: new features or rule changes that stay compatible with saved games.
- **major**: breaking changes (saved games won't load, identity-level change).
Confirm with the user if unsure.

## Release steps

Use today's real date.

1. **Roll the changelog.** Rename `## [Unreleased]` to `## [X.Y.Z] — YYYY-MM-DD`, put a fresh empty
   `## [Unreleased]` above it, and add at the bottom:
   `[X.Y.Z]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/vX.Y.Z`
2. **Commit on dev.** `git commit -am "Release vX.Y.Z"`.
3. **Merge.** `git checkout main && git merge --ff-only dev` (if it can't fast-forward, stop and ask).
4. **Tag and push, then deploy the Worker immediately after.** Keep the gap short:
   ```bash
   git tag vX.Y.Z && git push origin main --tags
   cd worker && npx --yes wrangler@4.168.0 deploy && cd ..
   ```
   Never push `backup/before-license-rewrite`.
5. **Back to dev.** `git checkout dev` (dev and main now point at the same commit).
6. **GitHub Release.** `gh release create vX.Y.Z --title "vX.Y.Z" --notes "<this version's bullets>"`.
7. **Verify.**
   - Pages: `curl -s -o /dev/null -w "%{http_code}" https://majedgitsgood.github.io/moscow-rules/` → 200
     (Pages takes about a minute to redeploy).
   - Worker: `curl -s https://spymaster-api.moscow-rules.workers.dev/api/status` returns JSON.
   - Load the live site in the preview browser, start a game against Claude, and confirm Claude
     places (no "Offline KARLA" plate).
8. **Vocabulary check.** If the game's name or on-screen vocabulary changed in this release, the
   highlight page `docs/the-berlin-draw.html` should already be updated (CLAUDE.md); republish it to
   https://claude.ai/artifact/349nis6eZWsqwNqZeDxWRR.
9. **Report.** Release URL, tag, live link, and whether the Worker was redeployed.

## Notes

- A player with the page already open keeps the old prompts until they refresh; the Worker tells them
  to refresh (409 stale). That's expected after a prompt change.
- Never deploy the Worker on its own or push `main` on its own outside this skill.
