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
	w.Books[0].Entries[0].Sections[0].Document.Content = append(w.Books[0].Entries[0].Sections[0].Document.Content, workspace.Node{Type: "figure", Attrs: &workspace.Attributes{AssetID: asset.ID, Caption: "A figure", Width: 80}})
	w, err = s.Save(w)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Build(context.Background(), "welcome", w.Revision); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(runner.input.Files["Sources/Images/"+asset.ID], encoded.Bytes()) {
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
	for _, name := range []string{"main.tex", "Setups/layout.tex", "Setups/typography.tex", "Languages/en/Sections/body.tex", "Sources/Images/" + asset.ID, "project.json"} {
		if !files[name] {
			t.Fatalf("export lacks %s", name)
		}
	}
	if files["Sources/Images/"+unused.ID] {
		t.Fatal("structured export included an unrelated image")
	}
	if _, err = s.Export("welcome", 0); !errors.Is(err, workspace.ErrConflict) {
		t.Fatal("accepted stale export")
	}
}

func TestPDFNamesEncodeWholeTuple(t *testing.T) {
	seen := map[string]bool{}
	for _, tuple := range [][4]string{{"a-b", "book", "c", "d"}, {"a", "book", "c", "b-d"}, {"a", "book", "c-d", "b"}, {"a", "cover", "c-d", "b"}, {"a", "template-cover", "c-d", "b"}} {
		name := pdfName(tuple[0], tuple[1], tuple[2], tuple[3])
		if seen[name] {
			t.Fatal("variant filename collision")
		}
		seen[name] = true
	}
}

type successfulRunner struct{ inputs []build.Input }

func (r *successfulRunner) Build(_ context.Context, input build.Input) (build.Result, error) {
	r.inputs = append(r.inputs, input)
	return build.Result{Success: true, PDF: []byte("%PDF-1.7\n" + input.Source)}, nil
}
func TestBuildsRetainIndependentProfilesAndCoverTargets(t *testing.T) {
	store, err := workspace.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	runner := &successfulRunner{}
	s := New(store, runner)
	w, _ := s.Workspace()
	w.Books[0].Entries[0].Cover = workspace.Cover{Enabled: true, Title: "An author cover"}
	w.Templates[0].CoverDefaults = workspace.Cover{Title: "A template cover"}
	w, err = s.Save(w)
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range []struct{ target, output string }{{"book", "reading"}, {"book", "print"}, {"cover", "reading"}, {"template-cover", "reading"}} {
		result, err := s.BuildOutput(context.Background(), "welcome", w.Revision, item.target, item.output, "en")
		if err != nil || !result.Success || result.PDFURL == nil {
			t.Fatal("build failed", err)
		}
		f, err := s.PDFTarget("welcome", item.target, item.output, "en")
		if err != nil {
			t.Fatal("missing variant PDF", err)
		}
		f.Close()
		if item.target != "book" {
			for path, data := range runner.inputs[len(runner.inputs)-1].Files {
				if bytes.Contains(data, []byte("Your words belong here")) {
					t.Fatal("cover leaked body", path)
				}
			}
		}
	}
	if _, err := s.BuildOutput(context.Background(), "welcome", w.Revision, "book", "missing", "en"); err == nil {
		t.Fatal("accepted unknown output")
	}
	if _, err := s.BuildOutput(context.Background(), "welcome", w.Revision, "book", "reading", "missing"); err == nil {
		t.Fatal("accepted unknown entry")
	}
}
