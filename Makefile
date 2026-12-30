# Sets up a clone for development. Everything else is a notch Target:
# `notch workspace` lists them and `notch run <target>` runs them.
.DEFAULT_GOAL := help
.PHONY: help dev-setup

help:
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN { FS = ":.*## " } { printf "  %-10s %s\n", $$1, $$2 }'

dev-setup: ## Install notch and the dependencies, and write .env
	@bash scripts/install-notch.sh
	@dir="$${NOTCH_INSTALL_DIR:-$$HOME/.local/bin}"; \
	case ":$$PATH:" in \
		*":$${dir%/}:"* | *":$${dir%/}/:"*) ;; \
		*) echo "warning: $$dir is not on the PATH" >&2 ;; \
	esac
	npm ci
	@if [ -f .env ]; then \
		echo ".env exists; leaving it untouched."; \
	else \
		sed -e 's/^DEMO_MODE=.*/DEMO_MODE=true/' .env.example > .env; \
		echo "Wrote .env (DEMO_MODE=true). Set SPOTIFY_CLIENT_ID to play with Spotify."; \
	fi
