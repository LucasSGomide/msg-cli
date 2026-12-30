.PHONY: build install-local install-dev release stable

build:  ## generate the CLI build
	npm run build

install-local:  ## build and link the CLI for local use
	@scripts/release.sh may-link
	npm run build
	npm link

install-dev:  ## put msg-dev and msg-dev-session of this checkout on the PATH
	ln -sfn "$(CURDIR)/scripts/msg-dev.mjs" "$$(npm prefix -g)/bin/msg-dev"
	ln -sfn "$(CURDIR)/scripts/msg-dev-session.sh" "$$(npm prefix -g)/bin/msg-dev-session"

release:  ## tag the version on main and make it the msg every project uses
	@scripts/release.sh release

stable:  ## go to a version that was released: make stable VERSION=0.5.0
	@scripts/release.sh stable "$(VERSION)"

# --- msg-roadmap:start
.PHONY: roadmap-sync roadmap-check

roadmap-sync:  ## recompute every derived status and table under docs/
	node scripts/roadmap-sync.mjs

roadmap-check:  ## fail on a stale table, a bad dependency, or a missing project.yml path
	node scripts/roadmap-sync.mjs --check
# --- msg-roadmap:end
