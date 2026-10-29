package build

import (
	"context"
	"os/exec"
	"strings"
	"time"
)

type Readiness struct {
	Ready        bool   `json:"ready"`
	Backend      string `json:"backend,omitempty"`
	Root         string `json:"root,omitempty"`
	Configurable bool   `json:"configurable,omitempty"`
	Message      string `json:"message"`
}

// Check only inspects a local image; it never pulls images or runs author code.
func (p Podman) Check(parent context.Context) Readiness {
	if p.Image == "" || strings.HasPrefix(p.Image, "-") {
		return Readiness{Message: "Set CONTEXT_LAB_IMAGE to your trusted local ConTeXt image and restart the app."}
	}
	executable := p.Executable
	if executable == "" {
		executable = "podman"
	}
	if _, err := exec.LookPath(executable); err != nil {
		return Readiness{Message: "Podman is missing. Install rootless Podman, then restart the app."}
	}
	ctx, cancel := context.WithTimeout(parent, 5*time.Second)
	defer cancel()
	if err := exec.CommandContext(ctx, executable, "image", "exists", p.Image).Run(); err != nil {
		return Readiness{Message: "The configured image is unavailable locally, or Podman is not ready. Check podman info and provision your trusted ConTeXt image."}
	}
	return Readiness{Ready: true, Message: "Podman and the local image are available. Build PDF to verify the ConTeXt engine and document."}
}
