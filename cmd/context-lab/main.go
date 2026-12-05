package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/seyalco/ConTeXt-Lab/internal/app"
	"github.com/seyalco/ConTeXt-Lab/internal/build"
	"github.com/seyalco/ConTeXt-Lab/internal/server"
	"github.com/seyalco/ConTeXt-Lab/web"
)

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

// isLoopback reports whether a bind address stays on this machine. "localhost"
// and the whole 127.0.0.0/8 range count; anything else is a network exposure
// and therefore requires authentication.
func isLoopback(bind string) bool {
	if strings.EqualFold(bind, "localhost") {
		return true
	}
	ip := net.ParseIP(bind)
	return ip != nil && ip.IsLoopback()
}

// browseURL is the address a browser should open. A wildcard bind such as
// 0.0.0.0 is not something a browser can navigate to, so fall back to loopback.
func browseURL(bind string, port int) string {
	host := bind
	if ip := net.ParseIP(bind); bind == "" || (ip != nil && ip.IsUnspecified()) {
		host = "127.0.0.1"
	}
	return "http://" + net.JoinHostPort(host, strconv.Itoa(port))
}

// openURL starts the platform's default browser. It is best-effort by design:
// a machine without a display simply gets the URL printed instead of an error
// that would look like a failed start.
func openURL(target string) error {
	var command *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		command = exec.Command("open", target)
	case "windows":
		command = exec.Command("rundll32", "url.dll,FileProtocolHandler", target)
	default:
		browser, err := exec.LookPath("xdg-open")
		if err != nil {
			return err
		}
		command = exec.Command(browser, target)
	}
	return command.Start()
}
func run() error {
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	defaultRoot := filepath.Join(home, "Documents", "ConTeXt-Lab")
	legacy := env("CONTEXT_LAB_DATA", "data")
	if os.Getenv("CONTEXT_LAB_DATA") != "" {
		defaultRoot = filepath.Join(legacy, "projects")
	}
	projectsDir := flag.String("projects-dir", env("CONTEXT_LAB_PROJECTS", defaultRoot), "Folder containing independent ConTeXt Lab projects")
	openFlag := flag.Bool("open", false, "Open the interface in the default browser once the server is listening")
	flag.Parse()
	// --open is used by the desktop entry: starting the server from an icon
	// must show something, so the interface opens once the listener is ready.
	// It is opt-in and never applies to a server started from a shell.
	openBrowser := *openFlag
	port, err := strconv.Atoi(env("CONTEXT_LAB_PORT", "3321"))
	if err != nil || port < 1 || port > 65535 {
		return errors.New("CONTEXT_LAB_PORT must be between 1 and 65535")
	}
	// Bind address. The default keeps the original single-user behaviour: the
	// service is reachable only from this machine and needs no login.
	bind := env("CONTEXT_LAB_BIND", "127.0.0.1")
	if bind == "" {
		bind = "127.0.0.1"
	}
	exposed := !isLoopback(bind)
	// CONTEXT_LAB_AUTH=1 demands sign-in even on loopback, for operators who
	// want a login on a shared machine and for end-to-end coverage of the
	// sign-in flow. It never weakens an exposed deployment: there, auth is
	// unconditional.
	authRequired := exposed || os.Getenv("CONTEXT_LAB_AUTH") == "1"
	authority := net.JoinHostPort(bind, strconv.Itoa(port))
	listener, err := net.Listen("tcp", authority)
	if err != nil {
		return err
	}
	defer listener.Close()
	runner := build.NewCompiler(*projectsDir, os.Getenv("CONTEXT_LAB_IMAGE"))
	projects, err := app.OpenProjects(*projectsDir, legacy, runner)
	if err != nil {
		return err
	}
	origin := os.Getenv("CONTEXT_LAB_DEV_ORIGIN")
	if origin != "" && origin != "http://127.0.0.1:5173" {
		return errors.New("CONTEXT_LAB_DEV_ORIGIN must be http://127.0.0.1:5173")
	}

	var opts []server.Option
	if authRequired {
		// Opening a network socket without authentication is refused outright
		// (docs/foundation/006-auth-and-remote-access.md): an exposed instance
		// would hand over every project and the ability to run builds.
		layer, err := server.NewAuth(
			filepath.Join(*projectsDir, ".context-lab-auth.json"),
			filepath.Join(*projectsDir, ".context-lab-audit.log"),
			true,
			os.Getenv("CONTEXT_LAB_TLS") == "1",
		)
		if err != nil {
			return fmt.Errorf("cannot start with authentication: %w", err)
		}
		opts = append(opts, server.WithAuth(layer))
		if host := os.Getenv("CONTEXT_LAB_HOST"); host != "" {
			opts = append(opts, server.WithPublicNames(host))
		} else {
			opts = append(opts, server.WithPublicNames())
		}
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	httpServer := &http.Server{Handler: server.NewProjects(projects, web.Files(), authority, origin, opts...), BaseContext: func(net.Listener) context.Context { return ctx }, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10}
	done := make(chan error, 1)
	go func() { done <- httpServer.Serve(listener) }()
	log.Printf("ConTeXt Lab: http://%s", authority)
	if authRequired {
		log.Printf("Sign-in is required (first run opens setup)")
	}
	if openBrowser {
		page := browseURL(bind, port)
		go func() {
			// Let the listener settle so the first request does not race startup.
			time.Sleep(300 * time.Millisecond)
			if err := openURL(page); err != nil {
				log.Printf("Cannot open a browser (%v); open %s yourself", err, page)
			}
		}()
	}
	listing, _ := projects.List()
	log.Printf("Projects folder: %s", listing.Root)
	select {
	case err := <-done:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 12*time.Second)
		defer cancel()
		if err = httpServer.Shutdown(shutdown); err != nil {
			_ = httpServer.Close()
		}
	}
	return nil
}
func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
