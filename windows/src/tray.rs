use std::ptr::{null, null_mut};
use windows_sys::{
    core::w,
    Win32::{
        Foundation::*,
        System::LibraryLoader::GetModuleHandleW,
        UI::{Shell::*, WindowsAndMessaging::*},
    },
};
const CALLBACK: u32 = WM_APP + 10;
unsafe extern "system" fn events(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == CALLBACK {
        match lp as u32 {
            WM_LBUTTONUP => super::open(),
            WM_RBUTTONUP => {
                let menu = CreatePopupMenu();
                AppendMenuW(menu, MF_STRING, 1, w!("باز کردن تخفیف‌سنج"));
                AppendMenuW(menu, MF_STRING, 2, w!("خروج"));
                let mut point = POINT::default();
                GetCursorPos(&mut point);
                SetForegroundWindow(hwnd);
                let choice = TrackPopupMenu(
                    menu,
                    TPM_RETURNCMD | TPM_RIGHTBUTTON,
                    point.x,
                    point.y,
                    0,
                    hwnd,
                    null(),
                );
                DestroyMenu(menu);
                if choice == 1 {
                    super::open()
                } else if choice == 2 {
                    PostQuitMessage(0)
                }
            }
            _ => (),
        }
        return 0;
    }
    if let Some(result) = super::native::event(hwnd, msg, wp, lp) {
        return result;
    }
    DefWindowProcW(hwnd, msg, wp, lp)
}
pub fn run(show: bool) {
    unsafe {
        let instance = GetModuleHandleW(null());
        let class = WNDCLASSW {
            lpfnWndProc: Some(events),
            hInstance: instance,
            hbrBackground: (windows_sys::Win32::Graphics::Gdi::COLOR_WINDOW + 1) as _,
            lpszClassName: w!("TakhfifsanjTray"),
            ..Default::default()
        };
        if RegisterClassW(&class) == 0 {
            return;
        }
        let window = CreateWindowExW(
            0,
            class.lpszClassName,
            w!("تخفیف‌سنج"),
            WS_OVERLAPPEDWINDOW,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            980,
            740,
            null_mut(),
            null_mut(),
            instance,
            null(),
        );
        if window.is_null() {
            return;
        }
        let bytes = include_bytes!("../../extension/icons/icon32.png");
        let icon =
            CreateIconFromResourceEx(bytes.as_ptr(), bytes.len() as u32, 1, 0x30000, 32, 32, 0);
        let mut tray = NOTIFYICONDATAW {
            cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,
            hWnd: window,
            uID: 1,
            uFlags: NIF_ICON | NIF_TIP | NIF_MESSAGE,
            uCallbackMessage: CALLBACK,
            hIcon: if icon.is_null() {
                LoadIconW(null_mut(), IDI_APPLICATION)
            } else {
                icon
            },
            ..Default::default()
        };
        for (dest, ch) in tray.szTip.iter_mut().zip("تخفیف‌سنج".encode_utf16()) {
            *dest = ch
        }
        Shell_NotifyIconW(NIM_ADD, &tray);
        SendMessageW(window, WM_SETICON, ICON_SMALL as usize, tray.hIcon as isize);
        if show {
            super::open();
        }
        let restart = RegisterWindowMessageW(w!("TaskbarCreated"));
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            if msg.message == restart {
                Shell_NotifyIconW(NIM_ADD, &tray);
            }
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        Shell_NotifyIconW(NIM_DELETE, &tray);
        std::process::exit(0)
    }
}
