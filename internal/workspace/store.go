package workspace

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"sync"
	"time"
)

var ErrConflict = errors.New("workspace changed in another tab; copy your edits before reloading")

// Store serializes updates inside one application instance. Run one instance per data directory.
type Store struct {
	dir string
	mu  sync.Mutex
}

func Open(dir string) (*Store, error) {
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	if err = os.MkdirAll(abs, 0700); err != nil {
		return nil, err
	}
	s := &Store{dir: abs}
	if _, err = s.Load(); err != nil {
		return nil, err
	}
	return s, nil
}
func (s *Store) Dir() string { return s.dir }
func Decode(data []byte) (Workspace, error) {
	var w Workspace
	if len(data) > MaxBytes {
		return w, errors.New("workspace exceeds 4 MiB")
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&w); err != nil {
		return w, err
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return w, errors.New("expected one JSON object")
	}
	if err := w.Normalize(); err != nil {
		return w, err
	}
	return w, nil
}
func (s *Store) load() (Workspace, error) {
	f, err := os.Open(filepath.Join(s.dir, "workspace.json"))
	if errors.Is(err, os.ErrNotExist) {
		return Default(), nil
	}
	if err != nil {
		return Workspace{}, err
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, MaxBytes+1))
	if err != nil {
		return Workspace{}, err
	}
	return Decode(data)
}
func (s *Store) Load() (Workspace, error) { s.mu.Lock(); defer s.mu.Unlock(); return s.load() }
func (s *Store) Save(next Workspace) (Workspace, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := next.Validate(); err != nil {
		return Workspace{}, err
	}
	current, err := s.load()
	if err != nil {
		return Workspace{}, err
	}
	if next.Revision != current.Revision {
		return Workspace{}, ErrConflict
	}
	if next.Revision == math.MaxUint64 {
		return Workspace{}, errors.New("revision overflow")
	}
	next.Revision++
	data, err := json.MarshalIndent(next, "", "  ")
	if err != nil {
		return Workspace{}, err
	}
	if len(data) > MaxBytes {
		return Workspace{}, errors.New("workspace exceeds 4 MiB")
	}
	// Preserve the exact previous-format file before its first v2 save.
	if original, readErr := os.ReadFile(filepath.Join(s.dir, "workspace.json")); readErr == nil {
		var old struct {
			SchemaVersion int `json:"schema_version"`
		}
		if json.Unmarshal(original, &old) == nil && old.SchemaVersion == 1 {
			backup := fmt.Sprintf("workspace-v1-backup-%d.json", time.Now().UnixNano())
			if err = AtomicWrite(s.dir, backup, original); err != nil {
				return Workspace{}, fmt.Errorf("cannot back up previous workspace: %w", err)
			}
		}
	}
	if err = AtomicWrite(s.dir, "workspace.json", data); err != nil {
		return Workspace{}, err
	}
	return next, nil
}
func AtomicWrite(dir, name string, data []byte) error {
	f, err := os.CreateTemp(dir, ".write-*")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer os.Remove(tmp)
	if _, err = f.Write(data); err != nil {
		f.Close()
		return err
	}
	if err = f.Sync(); err != nil {
		f.Close()
		return err
	}
	if err = f.Close(); err != nil {
		return err
	}
	if err = os.Rename(tmp, filepath.Join(dir, name)); err != nil {
		return fmt.Errorf("publish file: %w", err)
	}
	return nil
}
