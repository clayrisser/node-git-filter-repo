#!/usr/bin/env bats
load helper.sh

@test "the fixture host really is an externally managed python environment" {
	run in_image 'ls /usr/lib/python3*/EXTERNALLY-MANAGED'
	[ "$status" -eq 0 ]
}

@test "pip install --user git-filter-repo still fails there" {
	run in_image 'pip install --user git-filter-repo 2>&1'
	[ "$status" -ne 0 ]
	echo "$output" | grep -q 'externally-managed-environment'
}

@test "python3 -m venv is unavailable without python3-full" {
	run in_image 'python3 -m venv /tmp/probe 2>&1'
	[ "$status" -ne 0 ]
}

@test "git filter-repo is not otherwise installed on the host" {
	run in_image 'git filter-repo --version 2>&1'
	[ "$status" -ne 0 ]
}

@test "the installed package rewrites real history from a javascript callback" {
	run docker run --rm "$IMAGE" node /work/verify.cjs
	echo "$output"
	[ "$status" -eq 0 ]
	echo "$output" | grep -q 'OK cjs consumer rewrote history'
}

@test "esm consumers resolve the package and its vendored script" {
	run docker run --rm "$IMAGE" node /work/verify.mjs
	echo "$output"
	[ "$status" -eq 0 ]
	echo "$output" | grep -q 'OK esm consumer resolved'
}

@test "no pip, venv or network access happens at install or run time" {
	run docker run --rm --network none "$IMAGE" node /work/verify.cjs
	echo "$output"
	[ "$status" -eq 0 ]
}
