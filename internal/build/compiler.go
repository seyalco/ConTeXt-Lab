package build

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"

	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

// Compiler shares one compiler configuration across projects in the root.
// CONTEXT_LAB_IMAGE explicitly retains the older Podman mode.
type Compiler struct {
	mu        sync.RWMutex
	gate      chan struct{}
	configDir string
	root      string
	image     string
	configErr error
}

func NewCompiler(configDir, image string) *Compiler {
	c := &Compiler{configDir: configDir, image: image, gate: make(chan struct{}, 1)}
	data, err := os.ReadFile(filepath.Join(configDir, ".context-lab-compiler.json"))
	if err == nil {
		var v struct {
			Root string `json:"root"`
		}
		if err = json.Unmarshal(data, &v); err != nil {
			c.configErr = errors.New("compiler configuration is unreadable; save the LMTX folder again")
		} else {
			c.root = v.Root
		}
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) && c.configErr == nil {
		c.configErr = err
	}
	return c
}
func (c *Compiler) chosenRoot() string {
	c.mu.RLock()
	root := c.root
	c.mu.RUnlock()
	if root != "" {
		return root
	}
	for _, key := range []string{"CONTEXT_LAB_CONTEXT_ROOT", "CONTEXT_ROOT"} {
		if v := os.Getenv(key); v != "" {
			return v
		}
	}
	if path, err := exec.LookPath("context"); err == nil {
		if path, err = filepath.Abs(path); err == nil {
			candidate := filepath.Clean(filepath.Join(filepath.Dir(path), "../../.."))
			if _, _, err = contextBinary(candidate); err == nil {
				return candidate
			}
		}
	}
	if home, err := os.UserHomeDir(); err == nil {
		return filepath.Join(home, "context")
	}
	return ""
}
func (c *Compiler) Configure(root string) error {
	root = strings.TrimSpace(root)
	real, _, err := contextBinary(root)
	if err != nil {
		return err
	}
	if c.image != "" {
		return errors.New("CONTEXT_LAB_IMAGE is set; unset it and restart to use local LMTX")
	}
	data, err := json.Marshal(struct {
		Root string `json:"root"`
	}{real})
	if err != nil {
		return err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if err = os.MkdirAll(c.configDir, 0700); err != nil {
		return err
	}
	if err = workspace.AtomicWrite(c.configDir, ".context-lab-compiler.json", data); err != nil {
		return err
	}
	c.root = real
	c.configErr = nil
	return nil
}
func (c *Compiler) Check(ctx context.Context) Readiness {
	if c.image != "" {
		s := (Podman{Image: c.image}).Check(ctx)
		s.Backend = "podman"
		return s
	}
	c.mu.RLock()
	err := c.configErr
	c.mu.RUnlock()
	if err != nil {
		return Readiness{Backend: "bubblewrap", Configurable: true, Message: err.Error()}
	}
	return (Bubblewrap{Root: c.chosenRoot()}).Check(ctx)
}
func (c *Compiler) Build(ctx context.Context, input Input) (Result, error) {
	select {
	case c.gate <- struct{}{}:
		defer func() { <-c.gate }()
	default:
		return Result{}, errors.New("another build or compiler test is already running")
	}
	if c.image != "" {
		return (Podman{Image: c.image}).Build(ctx, input)
	}
	c.mu.RLock()
	err := c.configErr
	c.mu.RUnlock()
	if err != nil {
		return Result{}, err
	}
	return (Bubblewrap{Root: c.chosenRoot()}).Build(ctx, input)
}
