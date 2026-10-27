// Package app is the shared operation boundary for the browser and future AI/MCP adapters.
package app

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/seyalco/ConTeXt-Lab/internal/build"
	"github.com/seyalco/ConTeXt-Lab/internal/media"
	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

var ErrBusy = errors.New("a build is already running; try again when it finishes")

type Service struct {
	store  *workspace.Store
	runner build.Runner
	gate   chan struct{}
	media  *media.Store
}
type BuildResult struct {
	Success     bool               `json:"success"`
	Log         string             `json:"log"`
	PDFURL      *string            `json:"pdf_url"`
	Diagnostics []build.Diagnostic `json:"diagnostics"`
}

func New(store *workspace.Store, runner build.Runner) *Service {
	return &Service{store: store, runner: runner, gate: make(chan struct{}, 1), media: &media.Store{Root: filepath.Join(store.Dir(), "assets")}}
}
func (s *Service) Workspace() (workspace.Workspace, error) { return s.store.Load() }
func (s *Service) Save(value workspace.Workspace) (workspace.Workspace, error) {
	if err := value.Validate(); err != nil {
		return workspace.Workspace{}, err
	}
	for _, t := range value.Templates {
		for _, id := range t.Assets {
			if _, err := s.media.Read(id); err != nil {
				return workspace.Workspace{}, fmt.Errorf("template font %q is unavailable", id)
			}
		}
	}
	for _, b := range value.Books {
		for _, id := range workspace.FigureIDs(b.Document) {
			if _, err := s.media.Read(id); err != nil {
				return workspace.Workspace{}, fmt.Errorf("figure image %q is unavailable", id)
			}
		}
	}
	return s.store.Save(value)
}
func (s *Service) findBook(id string) (workspace.Workspace, workspace.Book, workspace.Template, error) {
	value, err := s.store.Load()
	if err != nil {
		return value, workspace.Book{}, workspace.Template{}, err
	}
	for _, b := range value.Books {
		if b.ID == id {
			for _, t := range value.Templates {
				if t.ID == b.TemplateID {
					return value, b, t, nil
				}
			}
		}
	}
	return value, workspace.Book{}, workspace.Template{}, os.ErrNotExist
}
func (s *Service) Source(id string) (string, error) {
	_, b, t, err := s.findBook(id)
	if err != nil {
		return "", err
	}
	return workspace.Source(b, t), nil
}
func (s *Service) Build(ctx context.Context, id string, revision uint64) (BuildResult, error) {
	select {
	case s.gate <- struct{}{}:
		defer func() { <-s.gate }()
	default:
		return BuildResult{}, ErrBusy
	}
	value, book, template, err := s.findBook(id)
	if err != nil {
		return BuildResult{}, err
	}
	if value.Revision != revision {
		return BuildResult{}, workspace.ErrConflict
	}
	assets, err := s.bookAssets(book, template)
	if err != nil {
		return BuildResult{}, err
	}
	result, err := s.runner.Build(ctx, build.Input{Source: workspace.Source(book, template), Assets: assets})
	if err != nil {
		return BuildResult{}, err
	}
	output := BuildResult{Success: result.Success, Log: result.Log, Diagnostics: build.Diagnostics(result.Log)}
	if result.Success {
		if err = workspace.AtomicWrite(s.store.Dir(), book.ID+".pdf", result.PDF); err != nil {
			return BuildResult{}, err
		}
		url := fmt.Sprintf("/api/pdf/%s?revision=%d", book.ID, value.Revision)
		output.PDFURL = &url
	}
	return output, nil
}
func (s *Service) PDF(id string) (*os.File, error) {
	if !workspace.ValidID(id) {
		return nil, os.ErrNotExist
	}
	return os.Open(filepath.Join(s.store.Dir(), id+".pdf"))
}

func (s *Service) Assets() ([]media.Asset, error) { return s.media.List() }
func (s *Service) UploadAsset(name string, data []byte) (media.Asset, error) {
	return s.media.Upload(name, data)
}
func (s *Service) Asset(id string) ([]byte, error) { return s.media.Read(id) }

// Export returns a self-contained source project from the saved book/template snapshot.
func (s *Service) Export(id string, revision uint64) ([]byte, error) {
	value, b, t, err := s.findBook(id)
	if err != nil {
		return nil, err
	}
	if value.Revision != revision {
		return nil, workspace.ErrConflict
	}
	assets, err := s.bookAssets(b, t)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	archive := zip.NewWriter(&buf)
	files := map[string][]byte{"main.tex": []byte("\\environment[setup]\n\\starttext\n\\input content.tex\n\\stoptext\n"), "setup.tex": []byte(t.Setup), "content.tex": []byte(workspace.Content(b)), "README.txt": []byte("Compile from this directory with: context main.tex\nThis export is a snapshot of your saved content, template setup, and images.\n")}
	for name, data := range assets {
		files[name] = data
	}
	names := make([]string, 0, len(files))
	for name := range files {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		data := files[name]
		f, err := archive.Create(name)
		if err != nil {
			return nil, err
		}
		if _, err = f.Write(data); err != nil {
			return nil, err
		}
	}
	if err = archive.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func (s *Service) bookAssets(b workspace.Book, t workspace.Template) (map[string][]byte, error) {
	// Raw TeX can resolve images dynamically; include the shared library for source books.
	if b.Mode == "source" {
		return s.media.Snapshot()
	}
	assets := map[string][]byte{}
	for _, id := range append(workspace.FigureIDs(b.Document), t.Assets...) {
		if _, ok := assets[id]; ok {
			continue
		}
		data, err := s.media.Read(id)
		if err != nil {
			return nil, fmt.Errorf("figure image %q is unavailable", id)
		}
		assets[id] = data
	}
	return assets, nil
}
