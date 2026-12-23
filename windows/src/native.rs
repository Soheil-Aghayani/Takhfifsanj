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
        Graphics::{Dwm::DwmSetWindowAttribute, Gdi::*},
        System::Registry::*,
        UI::{
            Controls::{Dialogs::*, DRAWITEMSTRUCT, ODS_DISABLED, ODS_FOCUS, ODS_SELECTED},
            Shell::ShellExecuteW,
            WindowsAndMessaging::*,
        },
    },
};

static APP: OnceLock<(super::App, tokio::runtime::Handle)> = OnceLock::new();
static SAVED: Mutex<Option<String>> = Mutex::new(None);
static UPDATE: Mutex<Option<(u64, String)>> = Mutex::new(None);
pub const SHOW: u32 = WM_APP + 21;

#[derive(Default)]
struct Ui {
    title: HWND,
    subtitle: HWND,
    heading: HWND,
    font: HFONT,
    title_font: HFONT,
    background: HBRUSH,
    surface: HBRUSH,
    dark: bool,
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
pub unsafe fn event(window: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> Option<LRESULT> {
    match msg {
        WM_CREATE => {
            UI.with_borrow_mut(|ui| {
                ui.dark = system_is_dark();
                ui.background = CreateSolidBrush(palette(ui.dark).0);
                ui.surface = CreateSolidBrush(palette(ui.dark).1);
                ui.font = CreateFontW(
                    -17,
                    0,
                    0,
                    0,
                    FW_NORMAL as i32,
                    0,
                    0,
                    0,
                    DEFAULT_CHARSET as u32,
                    0,
                    0,
                    CLEARTYPE_QUALITY as u32,
                    0,
                    w!("Segoe UI"),
                );
                ui.title_font = CreateFontW(
                    -28,
                    0,
                    0,
                    0,
                    FW_SEMIBOLD as i32,
                    0,
                    0,
                    0,
                    DEFAULT_CHARSET as u32,
                    0,
                    0,
                    CLEARTYPE_QUALITY as u32,
                    0,
                    w!("Segoe UI"),
                );
                let dark: i32 = ui.dark.into();
                let backdrop: i32 = 2;
                let _ = DwmSetWindowAttribute(
                    window,
                    20,
                    &dark as *const _ as _,
                    std::mem::size_of_val(&dark) as u32,
                );
                let _ = DwmSetWindowAttribute(
                    window,
                    38,
                    &backdrop as *const _ as _,
                    std::mem::size_of_val(&backdrop) as u32,
                );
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
                    SendMessageW(control, WM_SETFONT, ui.font as usize, 1);
                    control
                };
                ui.title = child(w!("STATIC"), w!("تخفیف‌سنج"), 2, 30);
                SendMessageW(ui.title, WM_SETFONT, ui.title_font as usize, 1);
                ui.subtitle = child(
                    w!("STATIC"),
                    w!("مقایسهٔ قیمت و کالکشن‌های شما"),
                    2,
                    31,
                );
                ui.heading = child(w!("STATIC"), w!("پیشنهادها"), 2, 32);
                ui.query = child(
                    w!("EDIT"),
                    w!(""),
                    WS_TABSTOP | ES_RIGHT as u32 | ES_AUTOHSCROLL as u32,
                    10,
                );
                ui.search = child(
                    w!("BUTTON"),
                    w!("مقایسه"),
                    WS_TABSTOP | BS_OWNERDRAW as u32,
                    11,
                );
                ui.info = child(
                    w!("EDIT"),
                    w!("نام محصول را وارد کنید یا صفحهٔ محصول را در مرورگر باز کنید."),
                    ES_MULTILINE as u32 | ES_RIGHT as u32 | ES_READONLY as u32 | WS_VSCROLL,
                    12,
                );
                ui.offers = child(
                    w!("LISTBOX"),
                    w!(""),
                    WS_TABSTOP | WS_VSCROLL | LBS_NOTIFY as u32,
                    13,
                );
                ui.seller = child(
                    w!("BUTTON"),
                    w!("باز کردن فروشنده"),
                    WS_TABSTOP | BS_OWNERDRAW as u32,
                    14,
                );
                ui.torob = child(
                    w!("BUTTON"),
                    w!("مشاهدهٔ نتایج در ترب"),
                    WS_TABSTOP | BS_OWNERDRAW as u32,
                    15,
                );
                for (i, label) in [
                    w!("ذخیره"),
                    w!("کالکشن‌ها"),
                    w!("جست‌وجو با عکس"),
                    w!("حذف کالا"),
                ]
                .into_iter()
                .enumerate()
                {
                    ui.tools[i] = child(
                        w!("BUTTON"),
                        label,
                        WS_TABSTOP | BS_OWNERDRAW as u32,
                        i + 16,
                    );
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
            let width = bounds.right.max(520);
            let bottom = bounds.bottom.max(530);
            let margin = 28;
            UI.with_borrow(|ui| {
                MoveWindow(ui.title, width - 260, 20, 230, 42, 1);
                MoveWindow(ui.subtitle, width - 380, 61, 350, 28, 1);
                MoveWindow(ui.query, 150, 112, width - 190, 32, 1);
                MoveWindow(ui.search, 30, 104, 104, 48, 1);
                let tool_width = ((width - 72) / 5).max(94);
                for (i, tool) in ui.tools.iter().take(4).enumerate() {
                    MoveWindow(
                        *tool,
                        margin + i as i32 * (tool_width + 4),
                        170,
                        tool_width,
                        44,
                        1,
                    );
                }
                MoveWindow(
                    ui.tools[4],
                    margin + 4 * (tool_width + 4) + 10,
                    178,
                    (width - (margin + 4 * (tool_width + 4) + 24)).max(90),
                    28,
                    1,
                );
                MoveWindow(ui.info, 42, 236, width - 84, 108, 1);
                MoveWindow(ui.heading, width - 205, 357, 165, 28, 1);
                MoveWindow(ui.offers, 42, 396, width - 84, (bottom - 475).max(55), 1);
                MoveWindow(ui.seller, width - 205, bottom - 65, 175, 42, 1);
                MoveWindow(ui.torob, width - 402, bottom - 65, 185, 42, 1);
            });
            InvalidateRect(window, null_mut(), 1);
        }
        WM_GETMINMAXINFO => {
            let limits = &mut *(lp as *mut MINMAXINFO);
            limits.ptMinTrackSize.x = 560;
            limits.ptMinTrackSize.y = 570;
        }
        WM_ERASEBKGND => return Some(1),
        WM_PAINT => {
            let mut paint: PAINTSTRUCT = std::mem::zeroed();
            let dc = BeginPaint(window, &mut paint);
            let mut bounds = RECT::default();
            GetClientRect(window, &mut bounds);
            UI.with_borrow(|ui| {
                FillRect(dc, &bounds, ui.background);
                draw_card(
                    dc,
                    RECT {
                        left: 28,
                        top: 98,
                        right: bounds.right - 28,
                        bottom: 160,
                    },
                    ui.dark,
                );
                draw_card(
                    dc,
                    RECT {
                        left: 28,
                        top: 225,
                        right: bounds.right - 28,
                        bottom: 350,
                    },
                    ui.dark,
                );
                draw_card(
                    dc,
                    RECT {
                        left: 28,
                        top: 385,
                        right: bounds.right - 28,
                        bottom: (bounds.bottom - 74).max(450),
                    },
                    ui.dark,
                );
            });
            EndPaint(window, &paint);
        }
        WM_CTLCOLOREDIT | WM_CTLCOLORLISTBOX | WM_CTLCOLORSTATIC => {
            let dc = wp as HDC;
            let control = lp as HWND;
            return Some(UI.with_borrow(|ui| {
                let (_, surface, ink, muted) = palette(ui.dark);
                SetTextColor(dc, if control == ui.subtitle { muted } else { ink });
                SetBkColor(dc, surface);
                SetBkMode(dc, OPAQUE as i32);
                if control == ui.title || control == ui.subtitle || control == ui.heading {
                    SetBkColor(dc, palette(ui.dark).0);
                    ui.background as LRESULT
                } else {
                    ui.surface as LRESULT
                }
            }));
        }
        WM_DRAWITEM => {
            let item = &*(lp as *const DRAWITEMSTRUCT);
            UI.with_borrow(|ui| draw_button(item, ui.dark));
            return Some(1);
        }
        WM_SETTINGCHANGE => {
            UI.with_borrow_mut(|ui| {
                let dark = system_is_dark();
                if dark != ui.dark {
                    ui.dark = dark;
                    DeleteObject(ui.background as _);
                    DeleteObject(ui.surface as _);
                    ui.background = CreateSolidBrush(palette(dark).0);
                    ui.surface = CreateSolidBrush(palette(dark).1);
                    let value: i32 = dark.into();
                    let _ = DwmSetWindowAttribute(
                        window,
                        20,
                        &value as *const _ as _,
                        std::mem::size_of_val(&value) as u32,
                    );
                    RedrawWindow(
                        window,
                        null_mut(),
                        null_mut(),
                        RDW_INVALIDATE | RDW_ALLCHILDREN,
                    );
                }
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

fn palette(dark: bool) -> (u32, u32, u32, u32) {
    if dark {
        (0x201b18, 0x302a25, 0xf6f2ec, 0xbfb5aa)
    } else {
        (0xf5f2ee, 0xffffff, 0x292621, 0x77716b)
    }
}
unsafe fn system_is_dark() -> bool {
    let mut value = 1u32;
    let mut size = std::mem::size_of_val(&value) as u32;
    let status = RegGetValueW(
        HKEY_CURRENT_USER,
        w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
        w!("AppsUseLightTheme"),
        RRF_RT_REG_DWORD,
        null_mut(),
        &mut value as *mut _ as _,
        &mut size,
    );
    status == 0 && value == 0
}
unsafe fn draw_card(dc: HDC, rect: RECT, dark: bool) {
    let brush = CreateSolidBrush(palette(dark).1);
    let pen = CreatePen(PS_SOLID, 1, if dark { 0x49413a } else { 0xe7ded4 });
    let old_brush = SelectObject(dc, brush as _);
    let old_pen = SelectObject(dc, pen as _);
    RoundRect(dc, rect.left, rect.top, rect.right, rect.bottom, 24, 24);
    SelectObject(dc, old_pen);
    SelectObject(dc, old_brush);
    DeleteObject(pen as _);
    DeleteObject(brush as _);
}
unsafe fn draw_button(item: &DRAWITEMSTRUCT, dark: bool) {
    let accent = item.CtlID == 11;
    let pressed = item.itemState & ODS_SELECTED != 0;
    let fill = if accent {
        if pressed {
            0x57b8d7
        } else {
            0x68c8ef
        }
    } else if dark {
        if pressed {
            0x56493a
        } else {
            0x3a332d
        }
    } else if pressed {
        0xede4d9
    } else {
        0xffffff
    };
    let ink = if accent { 0x1d201f } else { palette(dark).2 };
    let rect = item.rcItem;
    let brush = CreateSolidBrush(fill);
    let pen = CreatePen(
        PS_SOLID,
        1,
        if accent {
            fill
        } else if dark {
            0x544940
        } else {
            0xe4dbd1
        },
    );
    let old_brush = SelectObject(item.hDC, brush as _);
    let old_pen = SelectObject(item.hDC, pen as _);
    RoundRect(
        item.hDC,
        rect.left + 1,
        rect.top + 1,
        rect.right - 1,
        rect.bottom - 1,
        16,
        16,
    );
    SelectObject(item.hDC, old_pen);
    SelectObject(item.hDC, old_brush);
    DeleteObject(pen as _);
    DeleteObject(brush as _);
    let mut label = vec![0u16; 256];
    let len = GetWindowTextW(item.hwndItem, label.as_mut_ptr(), label.len() as i32);
    let mut text_rect = rect;
    text_rect.left += 6;
    text_rect.right -= 6;
    SetBkMode(item.hDC, TRANSPARENT as i32);
    SetTextColor(
        item.hDC,
        if item.itemState & ODS_DISABLED != 0 {
            palette(dark).3
        } else {
            ink
        },
    );
    DrawTextW(
        item.hDC,
        label.as_ptr(),
        len,
        &mut text_rect,
        DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_RTLREADING | DT_END_ELLIPSIS,
    );
    if item.itemState & ODS_FOCUS != 0 {
        text_rect.left += 4;
        text_rect.right -= 4;
        text_rect.top += 4;
        text_rect.bottom -= 4;
        DrawFocusRect(item.hDC, &text_rect);
    }
}
