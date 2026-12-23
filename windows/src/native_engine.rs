use rquickjs::{Context, Function, Promise, Runtime};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicU64, Ordering};

static COOLDOWN: AtomicU64 = AtomicU64::new(0);

pub fn compare(
    app: super::App,
    handle: tokio::runtime::Handle,
    product: Value,
    publish: impl Fn(String) + Clone + 'static,
) -> Result<(), String> {
    let rt = Runtime::new().map_err(|e| e.to_string())?;
    let ctx = Context::full(&rt).map_err(|e| e.to_string())?;
    COOLDOWN.fetch_max(product["cooldown"].as_u64().unwrap_or(0), Ordering::Relaxed);
    ctx.with(|ctx| -> rquickjs::Result<()> {
        let globals = ctx.globals();
        globals.set("input", product.to_string())?;
        globals.set("readEmallsCards", Function::new(ctx.clone(), emalls_cards)?)?;
        let emit = publish.clone();
        globals.set("publish", Function::new(ctx.clone(), move |s: String| emit(s))?)?;
        globals.set("cooldown", Function::new(ctx.clone(), || COOLDOWN.load(Ordering::Relaxed) as f64)?)?;
        globals.set("setCooldown", Function::new(ctx.clone(), |t: f64| { COOLDOWN.fetch_max(t as u64, Ordering::Relaxed); })?)?;
        globals.set("sleep", Function::new(ctx.clone(), |ms: u32| std::thread::sleep(std::time::Duration::from_millis(ms as u64)))?)?;
        globals.set("parseUrl", Function::new(ctx.clone(), |raw: String, base: String| {
            let url = reqwest::Url::parse(&raw).or_else(|_| reqwest::Url::parse(&base)?.join(&raw));
            url.map(|u| json!({"href":u.as_str(),"protocol":format!("{}:",u.scheme()),"hostname":u.host_str(),"pathname":u.path(),"search":u.query().map(|q|format!("?{q}")).unwrap_or_default(),"origin":u.origin().ascii_serialization()}).to_string()).unwrap_or_default()
        })?)?;
        globals.set("request", Function::new(ctx.clone(), move |url: String, opts: String| {
            let mut opts: Value = serde_json::from_str(&opts).unwrap_or_else(|_| json!({}));
            opts["url"] = json!(url);
            let mut headers = axum::http::HeaderMap::new();
            headers.insert("origin", super::ORIGIN.parse().unwrap());
            headers.insert("x-key", app.key.parse().unwrap());
            match handle.block_on(super::api(axum::extract::State(app.clone()), headers, axum::Json(opts))) {
                Ok(data) => data.0.to_string(),
                Err(status) => json!({"status":status.as_u16()}).to_string(),
            }
        })?)?;
        let code = [
            include_str!("native-engine.js"),
            include_str!("../../src/00-network.js"),
            include_str!("../../src/01-util.js"),
            include_str!("../../src/05-model.js"),
            include_str!("../../src/06-extract.js"),
            include_str!("../../src/07-match.js"),
            include_str!("../../src/08-sources.js"),
            "compare()",
        ].join("\n");
        ctx.eval::<Promise, _>(code)?.finish::<()>()
    }).map_err(|e| e.to_string())
}

fn emalls_cards(html: String) -> String {
    use scraper::{Html, Selector};
    let document = Html::parse_document(&html);
    let select = |query: &str| Selector::parse(query).expect("static selector");
    let Some(list) = document.select(&select("#mainlist")).next() else {
        return "null".into();
    };
    let name = select(".prd-name, h2");
    let image = select("img[alt]");
    let price = select(".prd-price, .price-box");
    let seller = select(".btn-buyshop");
    let link = select("[data-esrever]");
    let text = |node: scraper::ElementRef| node.text().collect::<String>();
    let cards: Vec<_> = list.select(&select(".item.product-block")).map(|card| {
        let shop = card.select(&seller).next();
        let name = card.select(&name).next().map(text).filter(|s| !s.trim().is_empty())
            .or_else(|| card.select(&image).next().and_then(|n| n.attr("alt")).map(str::to_owned));
        json!({"name":name, "price":card.select(&price).next().map(text), "seller":shop.map(text),
            "link":shop.and_then(|n|n.attr("data-esrever")).or_else(||card.select(&link).next().and_then(|n|n.attr("data-esrever")))})
    }).collect();
    json!(cards).to_string()
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_emalls_offer_cards() {
        let result = super::emalls_cards(r#"<div id="mainlist"><div class="item product-block"><h2>YRB/22</h2><div class="prd-price">۳٬۱۹۹٬۰۰۰</div><a class="btn-buyshop" data-esrever="link">خرید از فروشنده</a></div></div>"#.into());
        let data: serde_json::Value = serde_json::from_str(&result).unwrap();
        assert_eq!(data[0]["name"], "YRB/22");
        assert_eq!(data[0]["link"], "link");
    }
}
