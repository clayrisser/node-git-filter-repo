.POSIX:
export ROOTDIR ?= $(eval ROOTDIR := $(shell git rev-parse --show-toplevel))$(ROOTDIR)
include $(ROOTDIR)/make.mk

.DEFAULT_GOAL := build

ASDF_VERSION ?= v0.18.0

.PHONY: prepare prepare/asdf prepare/cloc
prepare: sudo
	@command -v asdf >/dev/null 2>&1 || $(MAKE) prepare/asdf
	@command -v cloc >/dev/null 2>&1 || $(MAKE) prepare/cloc
	@awk '!/^#/ && NF {print $$1}' .tool-versions | \
		while read t; do asdf plugin add "$$t" 2>/dev/null || true; done
	@rcfile=$$(mktemp); \
		{ asdf install 2>&1; echo $$? >$$rcfile; } | grep --line-buffered -v 'is already installed' || true; \
		rc=$$(cat $$rcfile); rm -f $$rcfile; exit $$rc
	@$(PNPM) install
prepare/asdf:
	@command -v brew >/dev/null 2>&1 && brew install asdf || { \
		o=$$(uname | tr A-Z a-z); a=$$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/'); \
		curl -fsSL "https://github.com/asdf-vm/asdf/releases/download/$(ASDF_VERSION)/asdf-$(ASDF_VERSION)-$$o-$$a.tar.gz" \
			| $(SUDO) tar -xz -C /usr/local/bin asdf; \
	}
prepare/cloc:
	@$(PKG_INSTALL) cloc

# python3 is checked by running it, not just by resolving it: an asdf shim for
# an uninstalled version is on PATH and exits non-zero, which `command -v`
# happily reports as present.
.PHONY: configure
configure:
	@for cmd in $(PNPM) $(GIT); do \
		command -v $$cmd >/dev/null 2>&1 || { echo "$$cmd is missing, run \`make prepare\`"; exit 1; }; \
	done
	@python3 -c 'import sys; sys.exit(sys.version_info < (3, 6))' >/dev/null 2>&1 || \
		{ echo "python3 >= 3.6 is missing, run \`make prepare\`"; exit 1; }

.PHONY: deps ~deps
~deps: node_modules/.modules.yaml
node_modules/.modules.yaml: pnpm-lock.yaml package.json
	@$(MAKE) deps
deps: FORCE
	@$(PNPM) install

.PHONY: build
build: configure ~deps
	@$(PNPM) build

.PHONY: test test/unit test/integration
test: test/unit test/integration
test/unit: configure ~deps
	@$(PNPM) run test/unit
test/integration: configure ~deps build
	@$(PNPM) run test/integration

# The e2e suite proves a clean container install works where the old
# `pip install --user` path died on PEP 668. It builds images, so it is
# deliberately excluded from `test`.
.PHONY: test/e2e
test/e2e: configure ~deps
	@cd tests/e2e && export PROJECT_ROOT=$(ROOTDIR) && \
		trap './teardown.sh' EXIT INT TERM; \
		./setup.sh && $(BATS) .

.PHONY: format
format: configure ~deps
	@$(PNPM) format

.PHONY: lint
lint: configure ~deps
	@$(PNPM) lint

.PHONY: count
count:
	@$(CLOC) $(shell $(GIT) ls-files)

.PHONY: clean
clean:
	@rm -rf lib coverage
	@rm -rf $(MAKEDIR)

.PHONY: purge
purge: clean
	@$(GIT) clean -fxd
