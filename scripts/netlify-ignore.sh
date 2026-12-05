#!/usr/bin/env bash
# Netlify "ignore" check: decides whether a push to the all-in-one branch
# becomes a new live build on https://kailias-story.netlify.app.
#
# Why: Netlify's free plan has 300 credits a month and every live build costs
# 15 of them (20 builds = the whole month, and then Netlify takes the site
# offline). So the site only rebuilds when someone asks for it on purpose.
#
# HOW TO PUBLISH: put  [deploy]  in the pull request title (or in any commit
# message in the merge). Everything else is merged quietly and goes live with
# the next [deploy].
#
# Exit 0 = skip the build (costs nothing). Exit 1 = build.
set -u

# Deploy previews / branch deploys are free, never block them.
if [ "${CONTEXT:-production}" != "production" ]; then exit 1; fi

# A build hook (a deploy link someone set up on purpose) always builds.
if [ -n "${INCOMING_HOOK_URL:-}" ]; then exit 1; fi

from="${CACHED_COMMIT_REF:-}"
to="${COMMIT_REF:-HEAD}"

# Rebuilding the commit that is already live ("Trigger deploy" / "Clear cache
# and deploy" in the Netlify dashboard) is always on purpose: build it.
if [ -n "$from" ] && [ "$from" = "$to" ]; then exit 1; fi

if [ -n "$from" ] && [ "$from" != "$to" ] && git cat-file -e "$from^{commit}" 2>/dev/null; then
  messages=$(git log --format=%B "$from..$to" 2>/dev/null)
else
  # No earlier build to compare with: look at the newest commit only.
  messages=$(git log -1 --format=%B "$to" 2>/dev/null)
fi

if printf '%s' "$messages" | grep -qiF '[deploy]'; then
  echo "Found [deploy]: building the live site."
  exit 1
fi

echo "No [deploy] in the new commits: skipping this build to save Netlify credits."
exit 0
