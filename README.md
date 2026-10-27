# ConTeXt Lab

A writing workspace for ConTeXt. This first Linux preview separates the words in a book from the setup of its template. It includes a small web interface, multiple books and templates, editable skill instructions, explicit saving with conflict detection, and a container-based build path with a PDF preview and build log.

This is an early foundation, **not a finished IDE**. The writing view currently edits raw ConTeXt; files/media, font management, friendly components, model connections, image generation, MCP, template updates, translations and multi-user/network access are not implemented. See [architecture and priorities](docs/architecture.md).

## Run on Linux

Install a stable Rust toolchain. In the repository directory:

```sh
cargo run
```

Open <http://127.0.0.1:3000>. Use `CONTEXT_LAB_PORT` to choose another nonzero port, and `CONTEXT_LAB_DATA` to choose the data directory. The app binds only to localhost. It has no login, TLS or per-user permissions and must not be exposed on a LAN or VPS in this preview.

### Build a PDF

Install rootless Podman and provision a **trusted local image** containing a working `context` command on its `PATH`. The image needs to run as the current user, write to `/work` and use `/tmp`; it must work with a read-only root filesystem. Set `CONTEXT_LAB_IMAGE` to the image name or ID before starting the server. The app never pulls an image automatically. The container has no network and uses resource limits, but builds are not yet suitable for untrusted documents or multi-user hosting. Disk use is not quota-limited.

```sh
CONTEXT_LAB_IMAGE=your-local-context-image cargo run
```

Write ConTeXt body content in a book, choose its template, then select **Build PDF**. The app wraps the content in `\starttext` and `\stoptext` after the template setup. It retains the last successful PDF when a build fails. Use **Build log** to inspect output. There is no image or font upload in this version.

Changes are saved explicitly with **Save changes** or Ctrl+S. A conflicting save from another browser tab is rejected: copy your unsaved text before reloading. Back up the data directory; the on-disk format can change during early development.

## Development

```sh
cargo test
cargo clippy --all-targets -- -D warnings
node --check web/app.js
```

The web assets are bundled into the Rust binary. They have no runtime CDN dependency. Interface text is English; basic bidirectional input is supported, but full RTL layout and translation support still need implementation and testing.
