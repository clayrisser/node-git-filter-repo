# Shared helpers for the bats e2e suite. POSIX sh.
PROJECT_ROOT="${PROJECT_ROOT:-$(cd "${BATS_TEST_DIRNAME:-${BATS_SUITE_DIRNAME:-$(dirname -- "$0")}}/../.." && pwd)}"
IMAGE="${IMAGE:-git-filter-repo-pep668:test}"

in_image() {
	docker run --rm "$IMAGE" sh -c "$1"
}
