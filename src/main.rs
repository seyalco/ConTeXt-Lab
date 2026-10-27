use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Path, State},
    http::{header, Request, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post}, Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{net::{IpAddr, Ipv4Addr, SocketAddr}, path::{Path as FsPath, PathBuf}, process::Stdio, sync::Arc, time::Duration};
use tokio::{io::{AsyncReadExt, AsyncSeekExt}, sync::Mutex};
use uuid::Uuid;

const HTML: &str = include_str!("../web/index.html");
const CSS: &str = include_str!("../web/app.css");
const JS: &str = include_str!("../web/app.js");
const MAX_WORKSPACE: usize = 4 * 1024 * 1024;

#[derive(Clone)]
struct App { data: PathBuf, lock: Arc<Mutex<()>>, build_lock: Arc<Mutex<()>>, port: u16 }
#[derive(Clone, Serialize, Deserialize)]
struct Book { id: String, title: String, body: String, template_id: String }
#[derive(Clone, Serialize, Deserialize)]
struct Template { id: String, name: String, setup: String }
#[derive(Clone, Serialize, Deserialize)]
struct Skill { id: String, name: String, instructions: String, scope: String }
#[derive(Clone, Serialize, Deserialize)]
struct Workspace { revision: u64, books: Vec<Book>, templates: Vec<Template>, skills: Vec<Skill> }
impl Default for Workspace {
    fn default() -> Self {
        Self { revision: 0, books: vec![Book { id: "welcome".into(), title: "A new beginning".into(), template_id: "simple".into(), body: "\\startchapter[title={A new beginning}]\n\nYour words belong here. Start writing, and make this book your own.\n\n\\stopchapter\n".into() }], templates: vec![Template { id: "simple".into(), name: "Simple book".into(), setup: "% This setup is shared by books using this template.\n\\setuppapersize[A5]\n\\setupbodyfont[11pt]\n\\setupwhitespace[medium]\n".into() }], skills: vec![Skill { id: "diagnose".into(), name: "Diagnose a build".into(), scope: "General".into(), instructions: include_str!("../skills/diagnose.md").into() }, Skill { id: "metapost".into(), name: "MetaPost".into(), scope: "General".into(), instructions: include_str!("../skills/metapost.md").into() }] }
    }
}
type ApiError = (StatusCode, String);
fn error(status: StatusCode, msg: impl ToString) -> ApiError { (status, msg.to_string()) }

fn valid_id(s: &str) -> bool { !s.is_empty() && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') }
fn validate(w: &Workspace) -> Result<(), ApiError> {
    if w.books.is_empty() || w.templates.is_empty() || w.skills.is_empty() { return Err(error(StatusCode::BAD_REQUEST, "The workspace requires a book, a template, and a skill.")); }
    if w.books.len() > 100 || w.templates.len() > 100 || w.skills.len() > 100 { return Err(error(StatusCode::BAD_REQUEST, "Too many items.")); }
    let mut ids = std::collections::HashSet::new();
    for id in w.books.iter().map(|v| &v.id).chain(w.templates.iter().map(|v| &v.id)).chain(w.skills.iter().map(|v| &v.id)) {
        if !valid_id(id) || !ids.insert(id) { return Err(error(StatusCode::BAD_REQUEST, "Invalid or duplicate item ID.")); }
    }
    if w.books.iter().any(|b| !w.templates.iter().any(|t| t.id == b.template_id)) { return Err(error(StatusCode::BAD_REQUEST, "A book references a missing template.")); }
    Ok(())
}
async fn read_workspace(app: &App) -> Result<Workspace, ApiError> {
    match tokio::fs::read(app.data.join("workspace.json")).await {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, format!("Cannot read workspace: {e}"))),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Workspace::default()),
        Err(e) => Err(error(StatusCode::INTERNAL_SERVER_ERROR, e)),
    }
}
async fn write_workspace(app: &App, w: &Workspace) -> Result<(), ApiError> {
    let data = serde_json::to_vec_pretty(w).map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    if data.len() > MAX_WORKSPACE { return Err(error(StatusCode::PAYLOAD_TOO_LARGE, "Workspace is too large.")); }
    let tmp = app.data.join(format!("workspace-{}.tmp", Uuid::new_v4()));
    tokio::fs::write(&tmp, data).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    tokio::fs::rename(&tmp, app.data.join("workspace.json")).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))
}
async fn read_api(State(app): State<App>) -> Result<Json<Workspace>, ApiError> { let _guard = app.lock.lock().await; Ok(Json(read_workspace(&app).await?)) }
async fn save_api(State(app): State<App>, Json(mut next): Json<Workspace>) -> Result<Json<Workspace>, ApiError> {
    validate(&next)?;
    let _guard = app.lock.lock().await;
    let current = read_workspace(&app).await?;
    if next.revision != current.revision { return Err(error(StatusCode::CONFLICT, "This workspace changed in another tab. Copy your edits before reloading.")); }
    next.revision = current.revision.checked_add(1).ok_or_else(|| error(StatusCode::INTERNAL_SERVER_ERROR, "Revision overflow"))?;
    write_workspace(&app, &next).await?;
    Ok(Json(next))
}

#[derive(Deserialize)]
struct BuildRequest { book_id: String, revision: u64 }
#[derive(Serialize)]
struct BuildResult { success: bool, log: String, pdf_url: Option<String> }
async fn build_api(State(app): State<App>, Json(req): Json<BuildRequest>) -> Result<Json<BuildResult>, ApiError> {
    let _build_guard = app.build_lock.lock().await;
    let workspace = { let _guard = app.lock.lock().await; read_workspace(&app).await? };
    if workspace.revision != req.revision { return Err(error(StatusCode::CONFLICT, "Save your latest changes before building.")); }
    let book = workspace.books.iter().find(|b| b.id == req.book_id).ok_or_else(|| error(StatusCode::NOT_FOUND, "Book not found."))?;
    let template = workspace.templates.iter().find(|t| t.id == book.template_id).ok_or_else(|| error(StatusCode::BAD_REQUEST, "Template not found."))?;
    let image = std::env::var("CONTEXT_LAB_IMAGE").map_err(|_| error(StatusCode::SERVICE_UNAVAILABLE, "Set CONTEXT_LAB_IMAGE to a locally available ConTeXt container image before building."))?;
    if image.is_empty() || image.starts_with('-') { return Err(error(StatusCode::SERVICE_UNAVAILABLE, "Invalid container image.")); }
    let job = app.data.join(format!("job-{}", Uuid::new_v4()));
    tokio::fs::create_dir(&job).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let result = run_build(&app, &job, &image, book, template).await;
    let _ = tokio::fs::remove_dir_all(&job).await;
    result.map(Json)
}
async fn run_build(app: &App, job: &FsPath, image: &str, book: &Book, template: &Template) -> Result<BuildResult, ApiError> {
    let source = format!("{}\n\\starttext\n{}\n\\stoptext\n", template.setup, book.body);
    let work = job.join("work");
    tokio::fs::create_dir(&work).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    tokio::fs::write(work.join("document.tex"), source).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let log_path = job.join("build.log");
    let stdout = std::fs::File::create(&log_path).map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let stderr = stdout.try_clone().map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let cid = job.join("container.cid");
    let mut cmd = tokio::process::Command::new("podman");
    cmd.args(["run", "--rm", "--pull=never", "--network=none", "--read-only", "--cap-drop=all", "--security-opt=no-new-privileges", "--pids-limit=128", "--memory=1g", "--cpus=2", "--userns=keep-id", "--tmpfs", "/tmp:rw,nosuid,nodev,size=128m", "--cidfile"])
        .arg(&cid).arg("--volume").arg(format!("{}:/work:rw,Z", work.display())).args(["--workdir", "/work", "--entrypoint", "context", image, "--batchmode", "document.tex"])
        .stdout(Stdio::from(stdout)).stderr(Stdio::from(stderr)).kill_on_drop(true);
    let mut child = cmd.spawn().map_err(|e| error(StatusCode::SERVICE_UNAVAILABLE, format!("Could not start Podman: {e}")))?;
    let outcome = tokio::time::timeout(Duration::from_secs(90), child.wait()).await;
    let status = match outcome {
        Ok(Ok(s)) => Some(s),
        Ok(Err(e)) => return Err(error(StatusCode::INTERNAL_SERVER_ERROR, e)),
        Err(_) => {
            let _ = child.kill().await;
            if let Ok(id) = tokio::fs::read_to_string(&cid).await {
                let _ = tokio::process::Command::new("podman").args(["rm", "--force", id.trim()]).output().await;
            }
            None
        }
    };
    let mut bytes = Vec::new();
    if let Ok(mut file) = tokio::fs::File::open(&log_path).await {
        if let Ok(metadata) = file.metadata().await {
            let _ = file.seek(std::io::SeekFrom::Start(metadata.len().saturating_sub(64 * 1024))).await;
            let _ = file.take(64 * 1024).read_to_end(&mut bytes).await;
        }
    }
    let mut log = String::from_utf8_lossy(&bytes).into_owned();
    if status.is_none() { log.push_str("\nBuild timed out after 90 seconds."); }
    let pdf = work.join("document.pdf");
    let success = status.map(|s| s.success()).unwrap_or(false) && tokio::fs::metadata(&pdf).await.is_ok();
    let pdf_url = if success {
        let target = app.data.join(format!("{}.pdf", book.id));
        let tmp = app.data.join(format!("pdf-{}.tmp", Uuid::new_v4()));
        tokio::fs::copy(pdf, &tmp).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
        tokio::fs::rename(tmp, target).await.map_err(|e| error(StatusCode::INTERNAL_SERVER_ERROR, e))?;
        Some(format!("/api/pdf/{}?revision={}", book.id, Uuid::new_v4()))
    } else { None };
    Ok(BuildResult { success, log, pdf_url })
}
async fn pdf_api(State(app): State<App>, Path(id): Path<String>) -> Result<Response, ApiError> {
    if !valid_id(&id) { return Err(error(StatusCode::BAD_REQUEST, "Invalid book ID.")); }
    let bytes = tokio::fs::read(app.data.join(format!("{id}.pdf"))).await.map_err(|_| error(StatusCode::NOT_FOUND, "No PDF yet."))?;
    Ok(([(header::CONTENT_TYPE, "application/pdf"), (header::CACHE_CONTROL, "no-store"), (header::X_CONTENT_TYPE_OPTIONS, "nosniff")], bytes).into_response())
}
async fn guard(State(app): State<App>, req: Request<Body>, next: Next) -> Response {
    // Bind and host checks prevent a remote page from reaching the local service through DNS rebinding.
    let allowed = [format!("127.0.0.1:{}", app.port), format!("localhost:{}", app.port)];
    let host = req.headers().get(header::HOST).and_then(|v| v.to_str().ok()).unwrap_or("");
    if !allowed.iter().any(|s| s == host) { return StatusCode::FORBIDDEN.into_response(); }
    if let Some(origin) = req.headers().get(header::ORIGIN) {
        let origin = origin.to_str().unwrap_or("");
        if origin != format!("http://{host}") { return StatusCode::FORBIDDEN.into_response(); }
    }
    let mut response = next.run(req).await;
    response.headers_mut().insert(header::X_CONTENT_TYPE_OPTIONS, "nosniff".parse().unwrap());
    response.headers_mut().insert(header::CONTENT_SECURITY_POLICY, "default-src 'self'; object-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors 'none'".parse().unwrap());
    response
}
fn app_router(app: App) -> Router {
    Router::new().route("/", get(|| async { ([(header::CONTENT_TYPE, "text/html; charset=utf-8")], HTML) }))
        .route("/app.css", get(|| async { ([(header::CONTENT_TYPE, "text/css; charset=utf-8")], CSS) }))
        .route("/app.js", get(|| async { ([(header::CONTENT_TYPE, "text/javascript; charset=utf-8")], JS) }))
        .route("/api/workspace", get(read_api).put(save_api))
        .route("/api/build", post(build_api)).route("/api/pdf/:id", get(pdf_api))
        .layer(DefaultBodyLimit::max(MAX_WORKSPACE)).layer(middleware::from_fn_with_state(app.clone(), guard)).with_state(app)
}
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port: u16 = std::env::var("CONTEXT_LAB_PORT").unwrap_or_else(|_| "3000".into()).parse()?;
    if port == 0 { return Err("Port must be nonzero".into()); }
    let data = PathBuf::from(std::env::var("CONTEXT_LAB_DATA").unwrap_or_else(|_| "data".into()));
    tokio::fs::create_dir_all(&data).await?;
    let data = data.canonicalize()?;
    let app = App { data, lock: Arc::new(Mutex::new(())), build_lock: Arc::new(Mutex::new(())), port };
    let addr = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), port);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    println!("ConTeXt Lab: http://{addr}");
    axum::serve(listener, app_router(app)).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::{Method, Request};
    use http_body_util::BodyExt;
    use tower::ServiceExt;
    async fn setup() -> App {
        let data = std::env::temp_dir().join(format!("context-lab-test-{}", Uuid::new_v4()));
        tokio::fs::create_dir_all(&data).await.unwrap();
        App { data, lock: Arc::new(Mutex::new(())), build_lock: Arc::new(Mutex::new(())), port: 3000 }
    }
    fn request(method: Method, uri: &str, body: Body) -> Request<Body> {
        Request::builder().method(method).uri(uri).header(header::HOST, "127.0.0.1:3000").header(header::CONTENT_TYPE, "application/json").body(body).unwrap()
    }
    #[tokio::test]
    async fn saves_persist_and_reject_stale_updates() {
        let app = setup().await;
        let mut w = Workspace::default(); w.books[0].body = "My work".into();
        let response = app_router(app.clone()).oneshot(request(Method::PUT, "/api/workspace", Body::from(serde_json::to_vec(&w).unwrap()))).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let response = app_router(app.clone()).oneshot(request(Method::PUT, "/api/workspace", Body::from(serde_json::to_vec(&w).unwrap()))).await.unwrap();
        assert_eq!(response.status(), StatusCode::CONFLICT);
        let response = app_router(app.clone()).oneshot(request(Method::GET, "/api/workspace", Body::empty())).await.unwrap();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        let loaded: Workspace = serde_json::from_slice(&body).unwrap();
        assert_eq!(loaded.revision, 1); assert_eq!(loaded.books[0].body, "My work");
        tokio::fs::remove_dir_all(app.data).await.unwrap();
    }
    #[tokio::test]
    async fn rejects_untrusted_origins_and_hosts() {
        let app = setup().await;
        let bad_origin = Request::builder().uri("/api/workspace").header(header::HOST, "127.0.0.1:3000").header(header::ORIGIN, "https://example.com").body(Body::empty()).unwrap();
        assert_eq!(app_router(app.clone()).oneshot(bad_origin).await.unwrap().status(), StatusCode::FORBIDDEN);
        let bad_host = Request::builder().uri("/api/workspace").header(header::HOST, "example.com:3000").body(Body::empty()).unwrap();
        assert_eq!(app_router(app.clone()).oneshot(bad_host).await.unwrap().status(), StatusCode::FORBIDDEN);
        tokio::fs::remove_dir_all(app.data).await.unwrap();
    }
    #[test]
    fn rejects_duplicate_ids_and_missing_template() {
        let mut w = Workspace::default(); w.books[0].template_id = "missing".into(); assert!(validate(&w).is_err());
        w.books[0].template_id = "simple".into(); w.skills[0].id = w.books[0].id.clone(); assert!(validate(&w).is_err());
        assert!(!valid_id("../secret"));
    }
}
