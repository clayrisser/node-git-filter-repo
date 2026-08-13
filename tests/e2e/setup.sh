#!/bin/sh
# Pack the package exactly as npm would publish it, then build the PEP 668
# fixture image around that tarball.
set -eu

PROJECT_ROOT="${PROJECT_ROOT:-$(cd "$(dirname -- "$0")/../.." && pwd)}"
IMAGE="${IMAGE:-git-filter-repo-pep668:test}"

cd "$PROJECT_ROOT"
pnpm build
mkdir -p dist
rm -f dist/git-filter-repo.tgz
pnpm pack --pack-destination dist >/dev/null
mv dist/git-filter-repo-*.tgz dist/git-filter-repo.tgz

docker build -f docker/pep668/Dockerfile -t "$IMAGE" .
