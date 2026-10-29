package server

import (
	"encoding/json"
	"errors"

	"io"
	"io/fs"
	"net/http"
	"os"

	"github.com/seyalco/ConTeXt-Lab/internal/media"
	"strconv"
	"strings"

	"github.com/seyalco/ConTeXt-Lab/internal/app"
	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

type Server struct {
	service   *app.Service
	assets    fs.FS
	authority string
	devOrigin string
}

// New serves one local workspace. Authentication and remote hosting are deliberately not implied.
func New(service *app.Service, assets fs.FS, authority, devOrigin string) http.Handler {
	s := &Server{service: service, assets: assets, authority: authority, devOrigin: devOrigin}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/workspace", s.read)
	mux.HandleFunc("PUT /api/workspace", s.save)
	mux.HandleFunc("POST /api/build", s.compile)
	mux.HandleFunc("GET /api/compiler", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, s.service.CompilerStatus(r.Context())) })
	mux.HandleFunc("PUT /api/compiler", s.configureCompiler)
	mux.HandleFunc("POST /api/compiler/test", s.testCompiler)
	mux.HandleFunc("GET /api/source/{id}", s.source)
	mux.HandleFunc("GET /api/pdf/{id}", s.pdf)
	mux.HandleFunc("GET /api/assets", s.listAssets)
	mux.HandleFunc("POST /api/assets", s.uploadAsset)
	mux.HandleFunc("GET /api/assets/{id}", s.asset)
	mux.HandleFunc("GET /api/export/{id}", s.export)
	mux.HandleFunc("GET /api/project/{id}", s.project)
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]string{"status": "ok", "backend": "go", "version": "0.8.0"})
	})
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			http.NotFound(w, r)
			return
		}
		if r.URL.Path == "/" {
			if _, err := fs.Stat(s.assets, "index.html"); err != nil {
				http.Error(w, "Build the interface with: npm --prefix web ci && npm --prefix web run build", http.StatusServiceUnavailable)
				return
			}
		}
		http.FileServer(http.FS(s.assets)).ServeHTTP(w, r)
	})
	return s.guard(mux)
}
func (s *Server) guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors 'none'")
		if r.Host != s.authority {
			http.Error(w, "Untrusted host", http.StatusForbidden)
			return
		}
		origin := r.Header.Get("Origin")
		if origin != "" && origin != "http://"+s.authority && (s.devOrigin == "" || origin != s.devOrigin) {
			http.Error(w, "Untrusted origin", http.StatusForbidden)
			return
		}
		if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			http.Error(w, "Cross-site requests are not permitted", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}
func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}
func decode(w http.ResponseWriter, r *http.Request, v any) error {
	if strings.Split(r.Header.Get("Content-Type"), ";")[0] != "application/json" {
		return errors.New("expected application/json")
	}
	r.Body = http.MaxBytesReader(w, r.Body, workspace.MaxBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return errors.New("expected a single JSON object")
	}
	return nil
}
func (s *Server) read(w http.ResponseWriter, r *http.Request) {
	value, err := s.service.Workspace()
	if err != nil {
		http.Error(w, "Cannot read workspace", 500)
		return
	}
	writeJSON(w, value)
}
func (s *Server) save(w http.ResponseWriter, r *http.Request) {
	var value workspace.Workspace
	if err := decode(w, r, &value); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	if err := value.Normalize(); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	result, err := s.service.Save(value)
	if errors.Is(err, workspace.ErrConflict) {
		http.Error(w, err.Error(), 409)
		return
	}
	if err != nil {
		http.Error(w, "Cannot save workspace: "+err.Error(), 500)
		return
	}
	writeJSON(w, result)
}
func (s *Server) source(w http.ResponseWriter, r *http.Request) {
	source, err := s.service.Source(r.PathValue("id"))
	if err != nil {
		http.Error(w, "Book not found", 404)
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	_, _ = io.WriteString(w, source)
}
func (s *Server) compile(w http.ResponseWriter, r *http.Request) {
	var req struct {
		BookID   string `json:"book_id"`
		Revision uint64 `json:"revision"`
		Target   string `json:"target"`
		OutputID string `json:"output_id"`
		EntryID  string `json:"entry_id"`
	}
	if err := decode(w, r, &req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	if req.Target == "" {
		req.Target = "book"
	}
	if req.Target != "book" && req.Target != "cover" && req.Target != "template-cover" {
		http.Error(w, "Unknown build target", 400)
		return
	}
	result, err := s.service.BuildOutput(r.Context(), req.BookID, req.Revision, req.Target, req.OutputID, req.EntryID)
	if errors.Is(err, workspace.ErrConflict) || errors.Is(err, app.ErrBusy) {
		http.Error(w, err.Error(), 409)
		return
	}
	if errors.Is(err, os.ErrNotExist) {
		http.Error(w, "Book not found", 404)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), 503)
		return
	}
	writeJSON(w, result)
}
func (s *Server) pdf(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !workspace.ValidID(id) {
		http.NotFound(w, r)
		return
	}
	target := r.URL.Query().Get("target")
	if target == "" {
		target = "book"
	}
	selections := []string{}
	if r.URL.Query().Has("tags") {
		selections = append(selections, r.URL.Query().Get("tags"))
	}
	f, err := s.service.PDFTarget(id, target, r.URL.Query().Get("output_id"), r.URL.Query().Get("entry_id"), selections...)
	if err != nil {
		http.Error(w, "No successful PDF yet", 404)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/pdf")
	http.ServeContent(w, r, id+".pdf", info.ModTime(), f)
}

func (s *Server) listAssets(w http.ResponseWriter, r *http.Request) {
	assets, err := s.service.Assets()
	if err != nil {
		http.Error(w, "Cannot read media library", 500)
		return
	}
	writeJSON(w, assets)
}
func (s *Server) uploadAsset(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, media.MaxFileBytes+(64<<10))
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		http.Error(w, "Upload a PNG, JPEG, TTF, or OTF file up to 5 MiB", 400)
		return
	}
	defer r.MultipartForm.RemoveAll()
	file, header, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "An asset file is required", 400)
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, media.MaxFileBytes+1))
	if err != nil {
		http.Error(w, "Cannot read upload", 400)
		return
	}
	result, err := s.service.UploadAsset(header.Filename, data)
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	writeJSON(w, result)
}
func (s *Server) asset(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	data, err := s.service.Asset(id)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	mime := "image/png"
	if strings.HasSuffix(id, ".ttf") {
		mime = "font/ttf"
	}
	if strings.HasSuffix(id, ".otf") {
		mime = "font/otf"
	}
	if strings.HasSuffix(id, ".jpg") {
		mime = "image/jpeg"
	}
	w.Header().Set("Content-Type", mime)
	_, _ = w.Write(data)
}
func (s *Server) export(w http.ResponseWriter, r *http.Request) {
	revision, err := strconv.ParseUint(r.URL.Query().Get("revision"), 10, 64)
	if err != nil {
		http.Error(w, "A saved workspace revision is required", 400)
		return
	}
	data, err := s.service.Export(r.PathValue("id"), revision)
	if errors.Is(err, workspace.ErrConflict) {
		http.Error(w, err.Error(), 409)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", `attachment; filename="context-lab-project.zip"`)
	_, _ = w.Write(data)
}

func (s *Server) project(w http.ResponseWriter, r *http.Request) {
	target := r.URL.Query().Get("target")
	if target == "" {
		target = "book"
	}
	files, err := s.service.ProjectFiles(r.PathValue("id"), target)
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	writeJSON(w, files)
}

func (s *Server) configureCompiler(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Root string `json:"root"`
	}
	if err := decode(w, r, &req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	if err := s.service.ConfigureCompiler(req.Root); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	writeJSON(w, s.service.CompilerStatus(r.Context()))
}
func (s *Server) testCompiler(w http.ResponseWriter, r *http.Request) {
	result, err := s.service.TestCompiler(r.Context())
	if err != nil {
		http.Error(w, err.Error(), 503)
		return
	}
	writeJSON(w, result)
}
