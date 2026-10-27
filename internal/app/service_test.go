package app

import (
	"context"
	"errors"
	"testing"

	"github.com/seyalco/ConTeXt-Lab/internal/build"
	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

type blockingRunner struct {
	entered chan struct{}
	release chan struct{}
}

func (b blockingRunner) Build(ctx context.Context, _ string) (build.Result, error) {
	close(b.entered)
	select {
	case <-b.release:
		return build.Result{Log: "done"}, nil
	case <-ctx.Done():
		return build.Result{}, ctx.Err()
	}
}
func TestBusyBuildDoesNotCreateAnotherJob(t *testing.T) {
	store, err := workspace.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	runner := blockingRunner{make(chan struct{}), make(chan struct{})}
	s := New(store, runner)
	done := make(chan error, 1)
	go func() { _, err := s.Build(context.Background(), "welcome", 0); done <- err }()
	<-runner.entered
	if _, err := s.Build(context.Background(), "welcome", 0); !errors.Is(err, ErrBusy) {
		t.Fatalf("wanted busy, got %v", err)
	}
	close(runner.release)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
}
