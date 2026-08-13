MAKEFLAGS += --no-print-directory

MAKEDIR := $(ROOTDIR)/node_modules/.make
MARKERS := $(MAKEDIR)/markers

export PATH := $(or $(ASDF_DATA_DIR),$(HOME)/.asdf)/shims:$(PATH)

GIT ?= git
BATS ?= bats
CLOC ?= cloc
PNPM ?= pnpm
OXFMT ?= $(PNPM) oxfmt
OXLINT ?= $(PNPM) oxlint

SUDO ?= $(eval SUDO := $(shell command -v sudo >/dev/null && echo sudo))$(SUDO)
PKG_INSTALL ?= $(eval PKG_INSTALL := $(or \
	$(shell command -v brew >/dev/null && echo 'brew install'), \
	$(shell command -v apt-get >/dev/null && echo '$(SUDO) apt-get update && $(SUDO) apt-get install -y'), \
	$(shell command -v dnf >/dev/null && echo '$(SUDO) dnf install -y'), \
	echo "no supported package manager" >&2;false))$(PKG_INSTALL)

export DOCKER_REGISTRY ?= registry.gitlab.com/bitspur/misc/node-git-filter-repo
export DOCKER_TAG ?= latest
export GIT_COMMIT ?= $(eval GIT_COMMIT := $(shell $(GIT) -C $(ROOTDIR) describe --tags --always --dirty 2>/dev/null))$(GIT_COMMIT)

.PHONY: FORCE
FORCE:

.PHONY: sudo
sudo:
	@$(SUDO) true
