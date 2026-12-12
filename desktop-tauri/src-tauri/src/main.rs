#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::NewWindowResponse,
    Manager, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

#[cfg(target_os = "windows")]
use tauri_plugin_autostart::ManagerExt;
#[cfg(target_os = "windows")]
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const VISIBILITY_EVENT: &str = "discordia-native-visibility";

#[derive(serde::Deserialize, serde::Serialize)]
#[serde(default)]
struct DesktopPreferences {
    close_to_tray: bool,
    minimize_to_tray: bool,
}

impl Default for DesktopPreferences {
    fn default() -> Self {
        Self { close_to_tray: true, minimize_to_tray: false }
    }
}

struct DesktopState {
    path: PathBuf,
    preferences: Mutex<DesktopPreferences>,
}

impl DesktopState {
    fn load(path: PathBuf) -> Self {
        let preferences = fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Self { path, preferences: Mutex::new(preferences) }
    }

    fn save(&self, preferences: &DesktopPreferences) -> std::io::Result<()> {
        fs::create_dir_all(self.path.parent().unwrap_or_else(|| Path::new(".")))?;
        fs::write(&self.path, serde_json::to_vec(preferences)?)
    }
}

fn update_visibility(window: &WebviewWindow, hidden: bool) {
    let _ = window.eval(format!(
        "window.dispatchEvent(new CustomEvent('{VISIBILITY_EVENT}', {{ detail: {hidden} }}))"
    ));
}

fn restore(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
    update_visibility(window, false);
}

fn hide(window: &WebviewWindow) {
    let _ = window.hide();
    update_visibility(window, true);
}

#[cfg(target_os = "windows")]
fn set_caption(window: &WebviewWindow) {
    use windows_sys::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
    };
    let Ok(hwnd) = window.hwnd() else { return };
    let caption: u32 = 0x001B1818;
    let text: u32 = 0x00F5F5F5;
    for (attribute, value) in [(DWMWA_CAPTION_COLOR, caption), (DWMWA_TEXT_COLOR, text)] {
        // DWM reads a COLORREF from this stack value during the call.
        unsafe {
            DwmSetWindowAttribute(hwnd.0.cast(), attribute as u32, (&value as *const u32).cast(), 4);
        }
    }
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "windows")]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") { restore(&window); }
        }))
        .plugin(tauri_plugin_autostart::Builder::new().arg("--hidden").build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build());

    builder
        .setup(|app| {
            let path = app.path().app_config_dir()?.join("desktop.json");
            let state = DesktopState::load(path);
            let (close_default, minimize_default) = {
                let preferences = state.preferences.lock().expect("desktop preferences");
                (preferences.close_to_tray, preferences.minimize_to_tray)
            };
            app.manage(state);
            let start_hidden = std::env::args_os().any(|arg| arg == "--hidden");
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("DISCÓRDIA Experimental")
                .theme(Some(Theme::Dark))
                .inner_size(1280.0, 800.0)
                .min_inner_size(620.0, 480.0)
                .visible(!start_hidden)
                .initialization_script("window.discordiaTauri = true;")
                .on_navigation(|url| matches!((url.scheme(), url.host_str()),
                    ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))))
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .build()?;
            #[cfg(target_os = "windows")]
            set_caption(&window);

            let show = MenuItem::with_id(app, "show", "Abrir DISCÓRDIA", true, None::<&str>)?;
            let mute = MenuItem::with_id(app, "mute", "Silenciar microfone da chamada", true, None::<&str>)?;
            let close = CheckMenuItem::with_id(app, "close", "Fechar na bandeja", true, close_default, None::<&str>)?;
            let minimize = CheckMenuItem::with_id(app, "minimize", "Minimizar na bandeja", true, minimize_default, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Sair da versão experimental", true, None::<&str>)?;
            #[cfg(target_os = "windows")]
            let autostart = CheckMenuItem::with_id(app, "autostart", "Abrir minimizado com o Windows", true,
                app.autolaunch().is_enabled().unwrap_or(false), None::<&str>)?;
            #[cfg(target_os = "windows")]
            let talk_v = CheckMenuItem::with_id(app, "ptt-v", "Aperte para falar global (Ctrl+Alt+V)", true, false, None::<&str>)?;
            #[cfg(target_os = "windows")]
            let talk_b = CheckMenuItem::with_id(app, "ptt-b", "Aperte para falar global (Ctrl+Alt+B)", true, false, None::<&str>)?;
            #[cfg(target_os = "windows")]
            let menu = Menu::with_items(app, &[&show, &mute, &close, &minimize, &autostart, &talk_v, &talk_b, &quit])?;
            #[cfg(not(target_os = "windows"))]
            let menu = Menu::with_items(app, &[&show, &mute, &close, &minimize, &quit])?;

            #[cfg(target_os = "windows")]
            let _ = app.global_shortcut().on_shortcut("Ctrl+Shift+F9", |app, _, event| {
                if event.state() == ShortcutState::Pressed {
                    if let Some(window) = app.get_webview_window("main") { restore(&window); }
                }
            });

            let icon = app.default_window_icon().ok_or("ícone do aplicativo ausente")?.clone();
            TrayIconBuilder::new().icon(icon).tooltip("DISCÓRDIA Experimental").menu(&menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if matches!(event, TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }) {
                        if let Some(window) = tray.app_handle().get_webview_window("main") { restore(&window); }
                    }
                })
                .on_menu_event(move |app, event| {
                    let Some(window) = app.get_webview_window("main") else { return };
                    match event.id().as_ref() {
                        "show" => restore(&window),
                        "mute" => { let _ = window.eval("window.dispatchEvent(new Event('discordia-native-mute'))"); }
                        "quit" => app.exit(0),
                        "close" | "minimize" => {
                            let state = app.state::<DesktopState>();
                            let Ok(mut preferences) = state.preferences.lock() else { return };
                            let previous = (preferences.close_to_tray, preferences.minimize_to_tray);
                            preferences.close_to_tray = close.is_checked().unwrap_or(previous.0);
                            preferences.minimize_to_tray = minimize.is_checked().unwrap_or(previous.1);
                            if state.save(&preferences).is_err() {
                                preferences.close_to_tray = previous.0;
                                preferences.minimize_to_tray = previous.1;
                                let _ = close.set_checked(previous.0);
                                let _ = minimize.set_checked(previous.1);
                            }
                        }
                        #[cfg(target_os = "windows")]
                        "autostart" => {
                            let service = app.autolaunch();
                            let result = if autostart.is_checked().unwrap_or(false) { service.enable() } else { service.disable() };
                            if result.is_err() { let _ = autostart.set_checked(service.is_enabled().unwrap_or(false)); }
                        }
                        #[cfg(target_os = "windows")]
                        "ptt-v" | "ptt-b" => {
                            let use_v = event.id().as_ref() == "ptt-v";
                            let (selected, other, binding, previous) = if use_v {
                                (&talk_v, &talk_b, "Ctrl+Alt+V", "Ctrl+Alt+B")
                            } else {
                                (&talk_b, &talk_v, "Ctrl+Alt+B", "Ctrl+Alt+V")
                            };
                            let desired = selected.is_checked().unwrap_or(false);
                            let shortcut = app.global_shortcut();
                            let result = if desired {
                                shortcut.on_shortcut(binding, |app, _, event| {
                                    if let Some(window) = app.get_webview_window("main") {
                                        let pressed = event.state() == ShortcutState::Pressed;
                                        let _ = window.eval(format!(
                                            "window.dispatchEvent(new CustomEvent('discordia-global-talk', {{ detail: {pressed} }}))"
                                        ));
                                    }
                                })
                            } else {
                                let _ = window.eval("window.dispatchEvent(new CustomEvent('discordia-global-talk', {detail:false}))");
                                shortcut.unregister(binding)
                            };
                            if result.is_err() {
                                let _ = selected.set_checked(!desired);
                            } else if desired && other.is_checked().unwrap_or(false) {
                                let _ = window.eval("window.dispatchEvent(new CustomEvent('discordia-global-talk', {detail:false}))");
                                if shortcut.unregister(previous).is_ok() {
                                    let _ = other.set_checked(false);
                                } else {
                                    let _ = shortcut.unregister(binding);
                                    let _ = selected.set_checked(false);
                                }
                            }
                        }
                        _ => {}
                    }
                }).build(app)?;

            let tracked = window.clone();
            window.on_window_event(move |event| {
                let state = tracked.state::<DesktopState>();
                let Ok(preferences) = state.preferences.lock() else { return };
                match event {
                    WindowEvent::CloseRequested { api, .. } if preferences.close_to_tray => {
                        api.prevent_close();
                        hide(&tracked);
                    }
                    WindowEvent::Resized(_) if tracked.is_minimized().unwrap_or(false) => {
                        if preferences.minimize_to_tray { hide(&tracked); }
                        else { update_visibility(&tracked, true); }
                    }
                    WindowEvent::Focused(true) => update_visibility(&tracked, false),
                    _ => {}
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Falha ao iniciar DISCÓRDIA Experimental");
}
