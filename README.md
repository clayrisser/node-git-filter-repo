# node-git-filter-repo

> node bindings to the [git-filter-repo](https://github.com/newren/git-filter-repo) python api

![](assets/node-git-filter-repo.png)

`git filter-repo` is the tool for rewriting git history, and its most powerful
feature is its callback API — you hand it a snippet of Python and it invokes
that snippet for every commit, blob, tag, filename, message, author name, email
and refname in the repository. This package exposes that API to Node and
TypeScript: you write the callback in JavaScript, and every object round-trips
between the two runtimes over a private unix socket.

## Install

```sh
pnpm add git-filter-repo
```

The `git-filter-repo` Python script is **bundled with this package**. You do not
need to `pip install` anything, and nothing is downloaded at install or run
time. The only host requirements are `git` and a `python3` interpreter (3.6 or
newer) on `PATH`.

## Usage

```js
const { GitFilterRepo } = require("git-filter-repo");
// or: import { GitFilterRepo } from 'git-filter-repo';
// or: import GitFilterRepo from 'git-filter-repo';   // TypeScript / esModuleInterop

const gitFilterRepo = new GitFilterRepo("/path/to/repo");
```

Every method rewrites the repository in place and resolves when
`git filter-repo` exits. Rewriting history is destructive — run it on a clone.

### Rewrite commits

`commitCallback` receives each commit as a plain object and applies whatever you
return. Fields you leave alone are untouched.

```js
await gitFilterRepo.commitCallback((commit) => ({
  ...commit,
  authorName: "Real Name",
  authorEmail: "real@example.com",
  message: `${commit.message.trim()}\n\nRewritten-By: node-git-filter-repo\n`,
}));
```

Dates are `[unixTimestamp, utcOffsetInSeconds]` pairs, so shifting a whole
history forward by a day and moving it to IST is:

```js
await gitFilterRepo.commitCallback((commit) => ({
  ...commit,
  authorDate: [commit.authorDate[0] + 86400, 5 * 3600 + 30 * 60],
  committerDate: [commit.committerDate[0] + 86400, 5 * 3600 + 30 * 60],
}));
```

The `Commit` object exposes `authorDate`, `authorEmail`, `authorName`,
`branch`, `committerDate`, `committerEmail`, `committerName`, `dumped`, `id`,
`message`, `oldId`, `originalId` and `type`.

### Rewrite one field at a time

Each of these takes and returns a single value, which is cheaper than a full
commit callback when that is all you need.

```js
await gitFilterRepo.messageCallback((message) => message.replace(/JIRA-\d+/g, ""));
await gitFilterRepo.emailCallback((email) => email.replace("@old.test", "@new.test"));
await gitFilterRepo.nameCallback((name) => (name === "jdoe" ? "Jane Doe" : name));
await gitFilterRepo.filenameCallback((filename) => filename.replace(/^src\//, "lib/"));
await gitFilterRepo.refnameCallback((refname) => refname.replace("/master", "/main"));
await gitFilterRepo.blobCallback((blob) => blob);
await gitFilterRepo.tagCallback((tag) => tag);
await gitFilterRepo.resetCallback((reset) => reset);
```

Returning a filename of `''` from `filenameCallback` drops that file from the
commit, which is how `git filter-repo` deletes paths.

### Purge paths from history

`invertPaths` keeps everything **except** the paths you list — the standard way
to scrub a leaked secret or a large binary out of every commit.

```js
const { PathType } = require("git-filter-repo");

await gitFilterRepo.invertPaths([
  "secrets.env", // exact path
  { type: PathType.Glob, value: "*.pem" }, // glob
  { type: PathType.Regex, value: "^build/.*" }, // regex
]);
```

### Options

```js
new GitFilterRepo("/path/to/repo", {
  pipe: true, // stream filter-repo's progress to stdout/stderr (default true)
  preserveOrigin: false, // keep the `origin` remote, which filter-repo removes by default
  python: "python3.12", // override the interpreter
  script: "/usr/bin/git-filter-repo", // use a different git-filter-repo than the bundled one
});
```

The last two also read from the environment, which is handy in CI:

| variable                 | effect                                                                |
| ------------------------ | --------------------------------------------------------------------- |
| `GIT_FILTER_REPO_PYTHON` | interpreter to run the script with                                    |
| `PYTHON`                 | fallback interpreter, checked after the above                         |
| `GIT_FILTER_REPO_PATH`   | path to a `git-filter-repo` script to use instead of the bundled copy |

### Dry runs

Any method accepts `dryrun: true`, which returns the command that would have
run instead of running it.

```js
await gitFilterRepo.invertPaths(["secrets.env"], { dryrun: true });
// => '/usr/bin/python3 …/vendor/git-filter-repo/git_filter_repo.py --invert-paths --path secrets.env --force'
```

## How it works

1. Node opens a unix socket in a freshly created `0700` directory and binds it
   `0600`.
2. It writes a short Python shim and passes its path to
   `git filter-repo --<name>-callback`.
3. `git filter-repo` runs the shim for every object. The shim imports the
   bundled bridge module, which holds one socket connection open for the whole
   run.
4. Each object is flattened to JSON, sent to Node, handed to your JavaScript
   callback, and the response is merged back onto the Python object with its
   original types restored.

## Requirements

- [Node.js](https://nodejs.org) 18 or newer
- [Python](https://www.python.org) 3.6 or newer
- [Git](https://git-scm.com)

## Development

```sh
make prepare        # one-time toolchain setup
make build
make test           # unit + integration, both against real git repositories
make test/e2e       # container proof that installs work on a PEP 668 host
make format lint
```

## License

Apache-2.0. This package bundles [git-filter-repo](https://github.com/newren/git-filter-repo)
by Elijah Newren under the MIT license; see `vendor/git-filter-repo/COPYING.mit`.
