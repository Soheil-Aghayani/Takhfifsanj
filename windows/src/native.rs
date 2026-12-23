use serde_json::{json, Value};
use std::{
    cell::RefCell,
    ptr::null_mut,
    sync::{Mutex, OnceLock},
};
use windows_sys::{
    core::w,
    Win32::{
        Foundation::*,
        Graphics::Gdi::*,
        UI::{Controls::Dialogs::*, Shell::ShellExecuteW, WindowsAndMessaging::*},
    },
};

static APP: OnceLock<(super::App, tokio::runtime::Handle)> = OnceLock::new();
static SAVED: Mutex<Option<String>> = Mutex::new(None);
static UPDATE: Mutex<Option<(u64, String)>> = Mutex::new(None);
pub const SHOW: u32 = WM_APP + 21;

#[derive(Default)]
struct Ui {
    query: HWND,
    search: HWND,
    info: HWND,
    offers: HWND,
    seller: HWND,
    torob: HWND,
    tools: [HWND; 5],
    library: Option<Vec<Value>>,
    sequence: u64,
    product_sequence: u64,
    product: Value,
    rows: Vec<String>,
    torob_url: String,
}
thread_local! { static UI: RefCell<Ui> = RefCell::new(Ui::default()); }
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
pub fn init(app: super::App, handle: tokio::runtime::Handle) {
    let _ = APP.set((app, handle));
}
unsafe fn text(hwnd: HWND, value: &str) {
    SetWindowTextW(hwnd, wide(value).as_ptr());
}
unsafe fn read(hwnd: HWND) -> String {
    let len = GetWindowTextLengthW(hwnd);
    let mut buffer = vec![0; len as usize + 1];
    let actual = GetWindowTextW(hwnd, buffer.as_mut_ptr(), len + 1);
    String::from_utf16_lossy(&buffer[..actual as usize])
}
fn open_link(url: &str) {
    if reqwest::Url::parse(url)
        .is_ok_and(|u| matches!(u.scheme(), "https" | "http") && u.host_str().is_some())
    {
        unsafe {
            ShellExecuteW(
                null_mut(),
                w!("open"),
                wide(url).as_ptr(),
                null_mut(),
                null_mut(),
                SW_SHOWNORMAL,
            );
        }
    }
}
fn start(ui: &mut Ui, mut product: Value) {
    let Some((app, handle)) = APP.get() else {
        return;
    };
    ui.sequence += 1;
    let sequence = ui.sequence;
    if product["unavailable"] == true {
        product["price"] = Value::Null;
    }
    ui.library = None;
    ui.product = product.clone();
    ui.rows.clear();
    ui.torob_url.clear();
    unsafe {
        text(ui.query, product["title"].as_str().unwrap_or(""));
        text(ui.info, "در حال بررسی فروشگاه‌ها…");
        SendMessageW(ui.offers, LB_RESETCONTENT, 0, 0);
    }
    let (app, handle) = (app.clone(), handle.clone());
    std::thread::spawn(move || {
        let emit = move |data| {
            let mut slot = UPDATE.lock().unwrap();
            if slot.as_ref().is_none_or(|(id, _)| *id <= sequence) {
                *slot = Some((sequence, data));
            }
        };
        if super::native_engine::compare(app, handle, product, emit).is_err() {
            emit(json!({"progress":"مقایسه انجام نشد"}).to_string());
        }
    });
}
unsafe fn refresh(ui: &mut Ui, data: Value) {
    let product = &data["product"];
    let mut details = Vec::new();
    if product["unavailable"] == true {
        details.push("ناموجود در صفحهٔ مبدأ".into());
    } else if let Some(price) = product["price"].as_u64() {
        details.push(format!("قیمت صفحه  {price} تومان"));
    }
    if let Some(progress) = data["progress"].as_str().filter(|s| !s.is_empty()) {
        details.push(progress.into());
    }
    if let Some(statuses) = data["status"].as_array() {
        for status in statuses {
            details.push(format!(
                "{} · {}",
                status[0].as_str().unwrap_or(""),
                status[1].as_str().unwrap_or("")
            ));
        }
    }
    text(ui.info, &details.join("\r\n"));
    let selected = SendMessageW(ui.offers, LB_GETCURSEL, 0, 0);
    let selected_url = ui.rows.get(selected as usize).cloned();
    SendMessageW(ui.offers, LB_RESETCONTENT, 0, 0);
    ui.rows.clear();
    if let Some(offers) = data["offers"].as_array() {
        for offer in offers {
            let label = format!(
                "{} · {} تومان · {}",
                offer["seller"].as_str().unwrap_or(""),
                offer["price"].as_u64().unwrap_or_default(),
                offer["matchTitle"].as_str().unwrap_or("")
            );
            SendMessageW(ui.offers, LB_ADDSTRING, 0, wide(&label).as_ptr() as isize);
            ui.rows
                .push(offer["sellerUrl"].as_str().unwrap_or("").into());
        }
    }
    if let Some(index) = selected_url.and_then(|url| ui.rows.iter().position(|row| row == &url)) {
        SendMessageW(ui.offers, LB_SETCURSEL, index, 0);
    }
    ui.torob_url = data["productUrl"].as_str().unwrap_or("").into();
    ShowWindow(
        ui.torob,
        if ui.torob_url.is_empty() {
            SW_HIDE
        } else {
            SW_SHOW
        },
    );
}
pub unsafe fn event(window: HWND, msg: u32, wp: WPARAM) -> Option<LRESULT> {
    match msg {
        WM_CREATE => {
            UI.with_borrow_mut(|ui| {
                let child = |class, label, style, id| {
                    let control = CreateWindowExW(
                        WS_EX_RTLREADING,
                        class,
                        label,
                        WS_CHILD | WS_VISIBLE | style,
                        0,
                        0,
                        0,
                        0,
                        window,
                        id as isize as HMENU,
                        null_mut(),
                        null_mut(),
                    );
                    SendMessageW(
                        control,
                        WM_SETFONT,
                        GetStockObject(DEFAULT_GUI_FONT) as usize,
                        1,
                    );
                    control
                };
                ui.query = child(
                    w!("EDIT"),
                    w!(""),
                    WS_BORDER | WS_TABSTOP | ES_RIGHT as u32 | ES_AUTOHSCROLL as u32,
                    10,
                );
                ui.search = child(w!("BUTTON"), w!("مقایسه"), WS_TABSTOP, 11);
                ui.info = child(
                    w!("EDIT"),
                    w!("نام محصول را وارد کنید یا صفحهٔ محصول را در مرورگر باز کنید."),
                    ES_MULTILINE as u32 | ES_RIGHT as u32 | ES_READONLY as u32 | WS_VSCROLL,
                    12,
                );
                ui.offers = child(
                    w!("LISTBOX"),
                    w!(""),
                    WS_BORDER | WS_TABSTOP | WS_VSCROLL | LBS_NOTIFY as u32,
                    13,
                );
                ui.seller = child(w!("BUTTON"), w!("باز کردن فروشنده"), WS_TABSTOP, 14);
                ui.torob = child(w!("BUTTON"), w!("مشاهدهٔ نتایج در ترب"), WS_TABSTOP, 15);
                for (i, label) in [
                    w!("ذخیره"),
                    w!("کالکشن‌ها"),
                    w!("جست‌وجو با عکس"),
                    w!("حذف کالا"),
                ]
                .into_iter()
                .enumerate()
                {
                    ui.tools[i] = child(w!("BUTTON"), label, WS_TABSTOP, i + 16);
                }
                ui.tools[4] = child(
                    w!("EDIT"),
                    w!("علاقه‌مندی‌ها"),
                    WS_BORDER | WS_TABSTOP | ES_RIGHT as u32 | ES_AUTOHSCROLL as u32,
                    20,
                );
                ShowWindow(ui.torob, SW_HIDE);
            });
            SetTimer(window, 1, 150, None);
        }
        WM_SIZE => {
            let mut bounds = RECT::default();
            GetClientRect(window, &mut bounds);
            let width = bounds.right.max(350);
            UI.with_borrow(|ui| {
                MoveWindow(ui.search, 16, 16, 92, 33, 1);
                MoveWindow(ui.query, 118, 16, width - 134, 33, 1);
                for (i, tool) in ui.tools.iter().take(4).enumerate() {
                    MoveWindow(*tool, 16 + i as i32 * 105, 58, 98, 31, 1);
                }
                MoveWindow(ui.tools[4], 439, 58, (width - 455).max(100), 31, 1);
                MoveWindow(ui.info, 16, 98, width - 32, 155, 1);
                MoveWindow(
                    ui.offers,
                    16,
                    265,
                    width - 32,
                    (bounds.bottom - 320).max(50),
                    1,
                );
                MoveWindow(
                    ui.seller,
                    width - 176,
                    (bounds.bottom - 48).max(285),
                    160,
                    32,
                    1,
                );
                MoveWindow(
                    ui.torob,
                    width - 365,
                    (bounds.bottom - 48).max(285),
                    178,
                    32,
                    1,
                );
            });
        }
        SHOW => {
            ShowWindow(window, SW_RESTORE);
            SetForegroundWindow(window);
            if let Some((app, _)) = APP.get() {
                let data = app.product.lock().unwrap().clone();
                let sequence = data["seq"].as_u64().unwrap_or_default();
                UI.with_borrow_mut(|ui| {
                    if sequence != 0 && sequence != ui.product_sequence {
                        ui.product_sequence = sequence;
                        start(ui, data);
                    }
                });
            }
        }
        WM_CLOSE => {
            ShowWindow(window, SW_HIDE);
        }
        WM_TIMER => {
            if let Some(message) = SAVED.lock().unwrap().take() {
                UI.with_borrow(|ui| text(ui.info, &message));
            }
            if let Some((sequence, data)) = UPDATE.lock().unwrap().take() {
                UI.with_borrow_mut(|ui| {
                    if sequence == ui.sequence {
                        if let Ok(data) = serde_json::from_str(&data) {
                            refresh(ui, data);
                        }
                    }
                });
            }
        }
        WM_COMMAND => {
            if (wp & 0xffff, wp >> 16) == (18, 0) {
                if let Some(path) = pick_image(window) {
                    let signature = super::collections::from_file(&path);
                    UI.with_borrow_mut(|ui| {
                        if let Some(signature) = signature {
                            show_library(ui, Some(&signature));
                        } else {
                            text(ui.info, "خواندن تصویر ممکن نشد.");
                        }
                    });
                }
                return Some(0);
            }
            if !matches!(
                (wp & 0xffff, wp >> 16),
                (11 | 14 | 15 | 16 | 17 | 19, 0) | (13, 2)
            ) {
                return Some(0);
            }
            UI.with_borrow_mut(|ui| match (wp & 0xffff, wp >> 16) {
                (11, _) => {
                    let query = read(ui.query);
                    let title = query.trim();
                    if !title.is_empty() {
                        let product = if ui.product["title"] == title {
                            ui.product.clone()
                        } else {
                            json!({"title":title,"manual":true})
                        };
                        start(ui, product);
                    }
                }
                (14, _) | (13, 2) => {
                    let index = SendMessageW(ui.offers, LB_GETCURSEL, 0, 0);
                    if let Some(items) = &ui.library {
                        if let Some(item) = items.get(index as usize).cloned() {
                            start(ui, item);
                        }
                    } else if let Some(url) = ui.rows.get(index as usize) {
                        open_link(url);
                    }
                }
                (15, _) => open_link(&ui.torob_url),
                (16, _) => save_current(ui),
                (17, _) => show_library(ui, None),
                (19, _) => {
                    let index = SendMessageW(ui.offers, LB_GETCURSEL, 0, 0);
                    if let Some(item) = ui
                        .library
                        .as_ref()
                        .and_then(|items| items.get(index as usize))
                    {
                        if super::collections::delete(item).is_ok() {
                            show_library(ui, None);
                        } else {
                            text(ui.info, "حذف کالا انجام نشد.");
                        }
                    }
                }
                _ => (),
            });
        }
        _ => return None,
    }
    Some(0)
}

unsafe fn pick_image(owner: HWND) -> Option<std::path::PathBuf> {
    let filter = wide("تصاویر PNG، JPEG، WebP و GIF\0*.png;*.jpg;*.jpeg;*.webp;*.gif\0");
    let mut path = vec![0u16; 32768];
    let mut dialog = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: owner,
        lpstrFilter: filter.as_ptr(),
        lpstrFile: path.as_mut_ptr(),
        nMaxFile: path.len() as u32,
        Flags: OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR,
        ..Default::default()
    };
    if GetOpenFileNameW(&mut dialog) == 0 {
        return None;
    }
    use std::os::windows::ffi::OsStringExt;
    let end = path.iter().position(|u| *u == 0)?;
    Some(std::ffi::OsString::from_wide(&path[..end]).into())
}

unsafe fn show_library(ui: &mut Ui, image: Option<&[u8]>) {
    ui.sequence += 1;
    let Ok(items) = super::collections::read() else {
        text(ui.info, "خواندن کالکشن‌ها ممکن نشد.");
        return;
    };
    let items = if let Some(signature) = image {
        let mut matches: Vec<_> = items
            .into_iter()
            .filter_map(|row| {
                super::collections::distance(&row, signature).map(|distance| (distance, row))
            })
            .collect();
        matches.sort_by_key(|row| row.0);
        matches.into_iter().map(|(_, row)| row).collect()
    } else {
        items
    };
    SendMessageW(ui.offers, LB_RESETCONTENT, 0, 0);
    ShowWindow(ui.torob, SW_HIDE);
    for row in &items {
        let label = format!(
            "{} · {}",
            row["group"].as_str().unwrap_or(""),
            row["title"].as_str().unwrap_or("")
        );
        SendMessageW(ui.offers, LB_ADDSTRING, 0, wide(&label).as_ptr() as isize);
    }
    text(
        ui.info,
        if items.is_empty() && image.is_some() {
            "کالای دارای تصویر در کالکشن‌ها پیدا نشد."
        } else if items.is_empty() {
            "کالکشن‌ها هنوز خالی‌اند."
        } else if image.is_some() {
            "کالاهای ذخیره‌شده به ترتیب شباهت تصویر. برای مقایسه روی کالا دوبار کلیک کنید."
        } else {
            "کالاهای ذخیره‌شده. برای مقایسه روی کالا دوبار کلیک کنید."
        },
    );
    ui.library = Some(items);
}

unsafe fn save_current(ui: &mut Ui) {
    use base64::Engine;
    let mut item = ui.product.clone();
    if item["title"].as_str().is_none_or(str::is_empty) {
        text(ui.info, "ابتدا یک کالا باز کنید.");
        return;
    }
    let group = read(ui.tools[4]);
    if group.trim().is_empty() {
        text(ui.info, "نام کالکشن را وارد کنید.");
        return;
    }
    item["group"] = json!(group.trim());
    let Some((app, runtime)) = APP.get() else {
        return;
    };
    let (app, runtime) = (app.clone(), runtime.clone());
    std::thread::spawn(move || {
        if let Some(url) = item["image"].as_str().filter(|url| !url.is_empty()) {
            let mut headers = axum::http::HeaderMap::new();
            headers.insert("origin", super::ORIGIN.parse().unwrap());
            headers.insert("x-key", app.key.parse().unwrap());
            let response = runtime.block_on(super::api(
                axum::extract::State(app),
                headers,
                axum::Json(json!({"action":"image","url":url})),
            ));
            if let Some(bytes) = response.ok().and_then(|data| {
                base64::engine::general_purpose::STANDARD
                    .decode(data.0.as_str()?)
                    .ok()
            }) {
                if let Some(signature) = super::collections::signature(&bytes) {
                    item["signature"] = json!(signature);
                }
            }
        }
        let with_image = item["signature"].is_array();
        let message = match super::collections::save(item) {
            Ok(()) if with_image => "کالا و تصویر آن در کالکشن ذخیره شد.",
            Ok(()) => "کالا ذخیره شد. تصویر قابل‌استفاده‌ای برای جست‌وجوی تصویری موجود نبود.",
            Err(_) => "ذخیره در کالکشن انجام نشد.",
        };
        *SAVED.lock().unwrap() = Some(message.into());
    });
}
