# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](http://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-08-13

### Fixed

- `git-filter-repo` is no longer installed with `pip install --user` at runtime.
  That call fails outright on any PEP 668 "externally managed" interpreter,
  which is the default on Debian, Ubuntu and Homebrew Python, so the package
  could not run at all on a stock modern host. The Python script is now bundled
  with the package.
- The callback unix socket was a fixed `$TMPDIR/captain_hook.sock`. Any local
  user could connect to it and invoke the command handlers. The socket now
  lives in a per-run `0700` directory and is bound `0600`.
- `invertPaths()` declared a `filteredPaths` array, never populated it, and
  pushed literal paths into the array it was iterating. Literal paths are now
  forwarded to `--path` as intended.
- Commands were built by joining argv into a string and running it through
  `sh -c`. Paths containing whitespace broke, and callback bodies, refnames and
  paths reached the shell as code. Everything now runs as a direct argv array
  with no shell.
- `gitTimezoneFromTimezone()` floored the signed offset, so `-1230` was written
  as `-1330`. It also disagreed with the Python side, which truncated the
  magnitude.
- Socket frames are reassembled properly. A message split across two `data`
  events was dropped, and two messages in one event were treated as one.
- Per-connection buffers are released on disconnect. They previously
  accumulated for the lifetime of the run.
- `obj2dict` called `.decode()` on values that were already `str`, `int` or
  `dict`.
- The python interpreter is resolved to an absolute path. filter-repo always
  runs with `cwd` set to the repository being rewritten, and version-manager
  shims (asdf, mise, pyenv) resolve their version from the current directory, so
  a bare `python3` that works where the process started could exit 126 once it
  was re-resolved inside the target repository.

### Changed

- **Breaking:** `Pip` is gone. Nothing is installed at runtime any more.
- **Breaking:** `Socket`'s constructor takes `(commands, name)` instead of
  `(name, commands)`, and derives its own path.
- **Breaking:** `Commit.authorDate` / `committerDate` now use the `DateArr` type
  exported by this package rather than by `kiss-date`.
- **Breaking:** the `es/` ESM build is gone. It was compiled from sources that
  use `__dirname`, so it never worked outside a bundler. The CommonJS build is
  the only entry point and Node's ESM loader consumes it directly.
- The class is now exported under its own name, so CommonJS consumers can write
  `const { GitFilterRepo } = require('git-filter-repo')` instead of reaching for
  `.default`. `.default` still resolves to the same class.
- `ensure()` verifies the interpreter and script instead of installing.
- One socket connection is reused for a whole filter-repo run rather than one
  per object.
- Type declarations are published; `types` was missing from the manifest.

### Removed

- Dependencies: `execa`, `uuid`, `hash-wasm`, `kiss-date`, `core-js`,
  `regenerator-runtime` and `@babel/runtime`. The package now has none.
- The `scripts/socket.py` and `scripts/types.py` helpers, which shadowed
  standard library modules of the same name.

### Added

- `vendor/git-filter-repo/git_filter_repo.py` 2.47.0, MIT licensed.
- `GIT_FILTER_REPO_PATH` and `GIT_FILTER_REPO_PYTHON` environment overrides,
  plus matching `script` and `python` options.
- A real test suite: unit tests, integration tests that run actual filter-repo
  passes over throwaway repositories, and a container suite proving the package
  installs and works on a PEP 668 host with networking disabled.
- Usage documentation.

## [0.0.1] - 2021-01-16

### Added

- Initial release
