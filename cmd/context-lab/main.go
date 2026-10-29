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
	"os/signal"
	"path/filepath"
	"strconv"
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
	flag.Parse()
	port, err := strconv.Atoi(env("CONTEXT_LAB_PORT", "3321"))
	if err != nil || port < 1 || port > 65535 {
		return errors.New("CONTEXT_LAB_PORT must be between 1 and 65535")
	}
	authority := fmt.Sprintf("127.0.0.1:%d", port)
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
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	httpServer := &http.Server{Handler: server.NewProjects(projects, web.Files(), authority, origin), BaseContext: func(net.Listener) context.Context { return ctx }, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10}
	done := make(chan error, 1)
	go func() { done <- httpServer.Serve(listener) }()
	log.Printf("ConTeXt Lab: http://%s", authority)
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
