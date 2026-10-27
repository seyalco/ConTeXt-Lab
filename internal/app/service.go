// Package app is the shared operation boundary for the browser and future AI/MCP adapters.
package app

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/seyalco/ConTeXt-Lab/internal/build"
	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

var ErrBusy = errors.New("a build is already running; try again when it finishes")

type Service struct {
	store  *workspace.Store
	runner build.Runner
	gate   chan struct{}
}
type BuildResult struct {
	Success bool    `json:"success"`
	Log     string  `json:"log"`
	PDFURL  *string `json:"pdf_url"`
}

func New(store *workspace.Store, runner build.Runner) *Service {
	return &Service{store: store, runner: runner, gate: make(chan struct{}, 1)}
}
func (s *Service) Workspace() (workspace.Workspace, error) { return s.store.Load() }
func (s *Service) Save(value workspace.Workspace) (workspace.Workspace, error) {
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
	result, err := s.runner.Build(ctx, workspace.Source(book, template))
	if err != nil {
		return BuildResult{}, err
	}
	output := BuildResult{Success: result.Success, Log: result.Log}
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
