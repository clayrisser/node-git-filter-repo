# Vendored git-filter-repo

`git_filter_repo.py` is an unmodified copy of
[git-filter-repo](https://github.com/newren/git-filter-repo) **2.47.0**, taken
from the PyPI sdist `git_filter_repo-2.47.0.tar.gz`
(sha256 `411b27e68a080c07a69c233cb526dbc2d848b09a72f10477f4444dd0822cf290`).

It is bundled rather than installed at runtime because `pip install --user`
fails on any PEP 668 externally managed interpreter, which is the default on
Debian, Ubuntu and Homebrew Python. The script is a single file that imports
nothing outside the Python standard library, so shipping it makes installation
offline-safe and pins the Python API this binding is written against.

## Updating

1. Download the sdist for the target version from PyPI and verify its hash.
2. Replace `git_filter_repo.py` with the copy from the archive. Take
   `git_filter_repo.py`, not `git-filter-repo`; they are byte-identical.
3. Update the version here, in `NOTICE`, and in `vendoredScriptVersion` in
   `src/python.ts`.
4. Run `make test` and `make test/e2e`.

Licensed under the MIT license; see `COPYING.mit`. `COPYING` records the
upstream project's additional licensing options.
