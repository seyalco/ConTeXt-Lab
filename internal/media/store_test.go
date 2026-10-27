package media

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func pngBytes(t *testing.T) []byte {
	t.Helper()
	var b bytes.Buffer
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	img.Set(0, 0, color.RGBA{R: 120, G: 180, B: 200, A: 255})
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}
func TestUploadSnapshotAndUnsafeFiles(t *testing.T) {
	s := &Store{Root: filepath.Join(t.TempDir(), "assets")}
	data := pngBytes(t)
	a, err := s.Upload("../../hello.png", data)
	if err != nil {
		t.Fatal(err)
	}
	if a.Name != "hello.png" || !ValidID(a.ID) || a.Width != 2 {
		t.Fatalf("%+v", a)
	}
	files, err := s.Snapshot()
	if err != nil || !bytes.Equal(files[a.ID], data) {
		t.Fatalf("snapshot err=%v", err)
	}
	if _, err = s.Upload("fake.png", []byte("<svg onload='alert(1)'>")); err == nil {
		t.Fatal("accepted spoofed image")
	}
	if _, err = s.Read("../workspace.json"); err == nil {
		t.Fatal("accepted traversal")
	}
	if err = os.Remove(filepath.Join(s.Root, a.ID)); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Snapshot(); err == nil {
		t.Fatal("missing asset was silently omitted")
	}
}
func TestUploadQuotas(t *testing.T) {
	s := &Store{Root: t.TempDir()}
	if _, err := s.Upload("huge.png", make([]byte, MaxFileBytes+1)); err == nil {
		t.Fatal("accepted oversized file")
	}
}

// This only exercises the SFNT envelope validator, not glyph interpretation.
func TestFontEnvelopeValidation(t *testing.T) {
	data := make([]byte, 32)
	copy(data, []byte{0, 1, 0, 0})
	data[5] = 1
	copy(data[12:], []byte("cmap"))
	data[23] = 28
	data[27] = 4
	s := &Store{Root: t.TempDir()}
	a, err := s.Upload("fixture.ttf", data)
	if err != nil {
		t.Fatal(err)
	}
	if a.MediaType != "font/ttf" || !strings.HasSuffix(a.ID, ".ttf") {
		t.Fatal(a)
	}
	data[23] = 250
	if _, err = s.Upload("broken.ttf", data); err == nil {
		t.Fatal("accepted out-of-bounds font table")
	}
}
