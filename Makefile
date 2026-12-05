.PHONY: build test run clean install-desktop uninstall-desktop
build:
	npm --prefix web ci
	npm --prefix web run build
	mkdir -p bin
	go build -trimpath -o bin/context-lab ./cmd/context-lab
run: build
	./bin/context-lab
# Register the app in the desktop application list (icons + entry).
install-desktop: build
	./scripts/install-desktop-entry.sh
uninstall-desktop:
	./scripts/install-desktop-entry.sh --uninstall
test:
	npm --prefix web run build
	go test -race ./...
	go vet ./...
	npm --prefix web run test:e2e
clean:
	rm -rf bin web/dist
	mkdir -p web/dist
	touch web/dist/.gitkeep
