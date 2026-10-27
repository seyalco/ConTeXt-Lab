package app

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"image"
	"image/png"
	"testing"

	"github.com/seyalco/ConTeXt-Lab/internal/build"
	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

type blockingRunner struct {
	entered chan struct{}
	release chan struct{}
}

func (b blockingRunner) Build(ctx context.Context, _ build.Input) (build.Result, error) {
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

type captureRunner struct{ input build.Input }

func (c *captureRunner) Build(_ context.Context, input build.Input) (build.Result, error) {
	c.input = input
	return build.Result{Log: "fixture"}, nil
}
func TestProjectExportAndBuildIncludeImages(t *testing.T) {
	store, err := workspace.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	runner := &captureRunner{}
	s := New(store, runner)
	var encoded bytes.Buffer
	if err = png.Encode(&encoded, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	asset, err := s.UploadAsset("image.png", encoded.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	unused, err := s.UploadAsset("unused.png", encoded.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	w, _ := s.Workspace()
	w.Books[0].Document.Content = append(w.Books[0].Document.Content, workspace.Node{Type: "figure", Attrs: &workspace.Attributes{AssetID: asset.ID, Caption: "A figure", Width: 80}})
	w, err = s.Save(w)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Build(context.Background(), "welcome", w.Revision); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(runner.input.Assets[asset.ID], encoded.Bytes()) {
		t.Fatal("build omitted image")
	}
	data, err := s.Export("welcome", w.Revision)
	if err != nil {
		t.Fatal(err)
	}
	archive, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatal(err)
	}
	files := map[string]bool{}
	for _, f := range archive.File {
		files[f.Name] = true
	}
	for _, name := range []string{"main.tex", "setup.tex", "content.tex", asset.ID} {
		if !files[name] {
			t.Fatalf("export lacks %s", name)
		}
	}
	if files[unused.ID] {
		t.Fatal("structured export included an unrelated image")
	}
	if _, err = s.Export("welcome", 0); !errors.Is(err, workspace.ErrConflict) {
		t.Fatal("accepted stale export")
	}
}
