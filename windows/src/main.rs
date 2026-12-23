#![windows_subsystem = "windows"]
mod collections;
mod native;
mod native_engine;
mod tray;
use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::Html,
    routing::{get, post},
    Json, Router,
};
use serde_json::{json, Value};
use std::{
    sync::{Arc, Mutex},
    time::Duration,
};
const ADDR: &str = "127.0.0.1:39176";
const ORIGIN: &str = "http://127.0.0.1:39176";
#[derive(Clone)]
struct App {
    client: reqwest::Client,
    product: Arc<Mutex<Value>>,
    key: String,
}
fn open() {
    unsafe {
        use windows_sys::{core::w, Win32::UI::WindowsAndMessaging::*};
        let window = FindWindowW(w!("TakhfifsanjTray"), std::ptr::null());
        if !window.is_null() {
            PostMessageW(window, native::SHOW, 0, 0);
        }
    }
}
async fn home(State(app): State<App>, h: HeaderMap) -> Result<Html<String>, StatusCode> {
    use base64::Engine;
    if h.get("host").and_then(|v| v.to_str().ok()) != Some(ADDR) {
        return Err(StatusCode::FORBIDDEN);
    }
    Ok(Html(
        include_str!("index.html")
            .replace("__KEY__", &app.key)
            .replace(
                "__BRAND__",
                &base64::engine::general_purpose::STANDARD
                    .encode(include_bytes!("../../extension/icons/icon128.png")),
            )
            .replace(
                "/*ENGINE*/",
                concat!(
                    include_str!("../../src/00-network.js"),
                    "\n",
                    include_str!("../../src/01-util.js"),
                    "\n",
                    include_str!("../../src/05-model.js"),
                    "\n",
                    include_str!("../../src/06-extract.js"),
                    "\n",
                    include_str!("../../src/07-match.js"),
                    "\n",
                    include_str!("../../src/08-sources.js"),
                    "\n",
                    include_str!("../../src/12-icons.js")
                ),
            ),
    ))
}
async fn product(State(app): State<App>, h: HeaderMap, Json(mut p): Json<Value>) -> StatusCode {
    if h.get("origin").and_then(|v| v.to_str().ok())
        != Some("chrome-extension://aolggnhhnbifmmiefnbcafmgghafkagh")
        || !p["title"].is_string()
    {
        return StatusCode::FORBIDDEN;
    }
    let mut last = app.product.lock().unwrap();
    if ["url", "title", "price", "unavailable", "variantId", "image"]
        .iter()
        .all(|key| last[*key] == p[*key])
    {
        return StatusCode::OK;
    }
    p["seq"] = json!(last["seq"].as_u64().unwrap_or_default() + 1);
    *last = p;
    drop(last);
    open();
    StatusCode::OK
}
async fn api(
    State(app): State<App>,
    h: HeaderMap,
    Json(v): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    if h.get("x-key").and_then(|v| v.to_str().ok()) != Some(&app.key)
        || h.get("origin").and_then(|v| v.to_str().ok()) != Some(ORIGIN)
    {
        return Err(StatusCode::FORBIDDEN);
    }
    match v["action"].as_str() {
        Some("current") => return Ok(Json(app.product.lock().unwrap().clone())),
        Some("exit") => std::process::exit(0),
        _ => (),
    }
    let raw = v["url"].as_str().ok_or(StatusCode::BAD_REQUEST)?;
    let url = reqwest::Url::parse(raw).map_err(|_| StatusCode::BAD_REQUEST)?;
    let host = url.host_str().unwrap_or("");
    if v["action"] == "image"
        && url.scheme() == "https"
        && url.port().is_none()
        && (host.ends_with(".digikala.com")
            || host.ends_with(".dkstatics.com")
            || host.ends_with(".torob.com"))
    {
        use base64::Engine;
        let response = app
            .client
            .get(url)
            .send()
            .await
            .map_err(|_| StatusCode::BAD_GATEWAY)?;
        if response.content_length().unwrap_or(0) > 5_000_000 {
            return Err(StatusCode::PAYLOAD_TOO_LARGE);
        }
        let data = response
            .bytes()
            .await
            .map_err(|_| StatusCode::BAD_GATEWAY)?;
        return Ok(Json(json!(
            base64::engine::general_purpose::STANDARD.encode(data)
        )));
    }
    let updates = raw == "https://api.github.com/repos/Soheil-Aghayani/Takhfifsanj/releases/latest";
    if url.scheme() != "https"
        || url.port().is_some()
        || !(updates
            || [
                "api.torob.com",
                "torob.com",
                "api.digikala.com",
                "www.digikala.com",
                "emalls.ir",
                "services.basalam.com",
                "basalam.com",
                "apix.snappshop.ir",
                "qcommercegw.tapsi.shop",
            ]
            .contains(&host))
    {
        return Err(StatusCode::FORBIDDEN);
    }
    let emalls_search = host == "emalls.ir" && url.path() == "/swservice/site_search";
    let mut request = if v["method"] == "POST"
        && (emalls_search || matches!(host, "apix.snappshop.ir" | "qcommercegw.tapsi.shop"))
    {
        app.client
            .post(url)
            .header(
                "Content-Type",
                if emalls_search {
                    "application/x-www-form-urlencoded; charset=UTF-8"
                } else {
                    "application/json"
                },
            )
            .body(v["body"].as_str().unwrap_or("").to_owned())
    } else {
        app.client.get(url)
    };
    if let Some(referer) = v["referer"].as_str() {
        if [
            "https://torob.com/",
            "https://www.digikala.com/",
            "https://basalam.com/",
            "https://emalls.ir/",
        ]
        .contains(&referer)
            || referer.starts_with("https://www.digikala.com/search/?q=")
        {
            request = request.header("Referer", referer);
        }
    }
    request = request.header("Accept-Language", "fa-IR,fa;q=0.9,en;q=0.8");
    if let Some(accept) = v["accept"].as_str() {
        request = request.header("Accept", accept);
    }
    if let Some(headers) = v["headers"].as_object() {
        for (k, val) in headers {
            if [
                "x-requested-with",
                "x-web-client",
                "x-web-client-id",
                "authorization",
                "accept",
                "content-type",
            ]
            .contains(&k.to_lowercase().as_str())
            {
                if let Some(s) = val.as_str() {
                    request = request.header(k, s)
                }
            }
        }
    }
    let res = request.send().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let status = res.status().as_u16();
    let text = res.text().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    Ok(Json(json!({"status":status,"text":text})))
}
#[tokio::main(worker_threads = 2)]
async fn main() {
    let Ok(listener) = tokio::net::TcpListener::bind(ADDR).await else {
        open();
        return;
    };
    let client = reqwest::Client::builder()
        .user_agent(concat!("Takhfifsanj-Windows/", env!("CARGO_PKG_VERSION")))
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(20))
        .build()
        .unwrap();
    let key = format!(
        "{:x}",
        u128::from_le_bytes({
            let mut bytes = [0u8; 16];
            getrandom::fill(&mut bytes).unwrap();
            bytes
        })
    );
    let app = App {
        client,
        product: Arc::new(Mutex::new(Value::Null)),
        key,
    };
    native::init(app.clone(), tokio::runtime::Handle::current());
    let show = !std::env::args().any(|a| a == "--background");
    std::thread::spawn(move || tray::run(show));
    let server = Router::new()
        .route("/", get(home))
        .route("/api", post(api))
        .route("/product", post(product))
        .with_state(app);
    axum::serve(listener, server).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn dashboard_and_product_origin() {
        let app = App {
            client: reqwest::Client::new(),
            key: "test-key".into(),
            product: Arc::new(Mutex::new(Value::Null)),
        };
        let mut h = HeaderMap::new();
        h.insert("host", ADDR.parse().unwrap());
        let html = home(State(app.clone()), h.clone()).await.unwrap().0;
        assert!(html.contains("const Sources ="));
        assert!(!html.contains("__KEY__"));
        assert_eq!(
            product(State(app.clone()), h.clone(), Json(json!({"title":"test"}))).await,
            StatusCode::FORBIDDEN
        );
        h.insert("origin", ORIGIN.parse().unwrap());
        h.insert("x-key", "test-key".parse().unwrap());
        let response = api(
            State(app.clone()),
            h.clone(),
            Json(json!({"action":"current"})),
        )
        .await
        .unwrap();
        assert_eq!(response.0, Value::Null);
        assert_eq!(
            api(State(app), h, Json(json!({"url":"https://example.com/"})))
                .await
                .unwrap_err(),
            StatusCode::FORBIDDEN
        );
    }
}
