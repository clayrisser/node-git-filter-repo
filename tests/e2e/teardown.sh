#!/bin/sh
set -eu

PROJECT_ROOT="${PROJECT_ROOT:-$(cd "$(dirname -- "$0")/../.." && pwd)}"
IMAGE="${IMAGE:-git-filter-repo-pep668:test}"

[ -n "${KEEP_STACK:-}" ] && exit 0

docker image rm -f "$IMAGE" >/dev/null 2>&1 || true
rm -f "$PROJECT_ROOT/dist/git-filter-repo.tgz"
exit 0
