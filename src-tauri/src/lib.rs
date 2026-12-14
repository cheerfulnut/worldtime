//! Desktop shell: two windows (the expanded board and the floating strip), a tray icon,
//! the Ctrl+Alt+T shortcut, and remembering which view was open and where.

use std::io::Read;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

const MAIN: &str = "main";
const STRIP: &str = "strip";

struct ModeState(Mutex<String>);

fn window_flags() -> StateFlags {
    StateFlags::POSITION | StateFlags::SIZE
}

fn toggle_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyT)
}

fn mode_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("mode.txt"))
}

fn saved_mode(app: &AppHandle) -> String {
    mode_file(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .filter(|s| s.trim() == "strip")
        .map(|_| "strip".to_string())
        .unwrap_or_else(|| "expanded".to_string())
}

fn current_mode(app: &AppHandle) -> String {
    app.state::<ModeState>()
        .0
        .lock()
        .map(|m| m.clone())
        .unwrap_or_else(|_| "expanded".to_string())
}

/// If a window was last left on a monitor that is no longer connected, bring it back.
fn keep_on_screen(win: &WebviewWindow) {
    let (Ok(pos), Ok(size)) = (win.outer_position(), win.outer_size()) else {
        return;
    };
    let Ok(monitors) = win.available_monitors() else {
        return;
    };
    let cx = pos.x + size.width as i32 / 2;
    let cy = pos.y + (size.height as i32).min(48) / 2;
    let visible = monitors.iter().any(|m| {
        let (p, s) = (m.position(), m.size());
        cx >= p.x && cx < p.x + s.width as i32 && cy >= p.y && cy < p.y + s.height as i32
    });
    if visible {
        return;
    }
    if let Ok(Some(m)) = win.primary_monitor() {
        let (p, s) = (m.position(), m.size());
        let x = p.x + (s.width as i32 - size.width as i32).max(0) / 2;
        let y = p.y + s.height as i32 / 12;
        let _ = win.set_position(PhysicalPosition::new(x, y));
    }
}

fn apply_mode(app: &AppHandle, mode: &str, save_windows: bool) {
    let mode = if mode == "strip" { "strip" } else { "expanded" };
    let (show, hide) = if mode == "strip" { (STRIP, MAIN) } else { (MAIN, STRIP) };
    if let Some(w) = app.get_webview_window(show) {
        // Restore a minimized window first: until then Windows reports it far off-screen.
        if w.is_minimized().unwrap_or(false) {
            let _ = w.unminimize();
        }
        keep_on_screen(&w);
        let _ = w.show();
        let _ = w.set_focus();
    }
    if let Some(w) = app.get_webview_window(hide) {
        let _ = w.hide();
    }
    if let Ok(mut m) = app.state::<ModeState>().0.lock() {
        *m = mode.to_string();
    }
    if let Some(p) = mode_file(app) {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, mode);
    }
    let _ = app.emit("mode-changed", mode);
    if save_windows {
        let _ = app.save_window_state(window_flags());
    }
}

// --- Start with Windows ----------------------------------------------------------------------------
//
// On by default. If someone switches it off in WorldTime's Settings, a marker file remembers
// that and WorldTime leaves it off. Otherwise, whenever Windows has no startup entry at all
// (first run, or after the uninstaller removed it during a reinstall) it is added again.
// An entry that exists but was switched off in Task Manager is left exactly as it is.

fn autostart_off_marker(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("autostart-off"))
}

/// Whether Windows has a startup entry for WorldTime, enabled or not.
#[cfg(windows)]
fn has_startup_entry(app: &AppHandle) -> bool {
    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    let name = &app.package_info().name;
    [windows_registry::CURRENT_USER, windows_registry::LOCAL_MACHINE]
        .iter()
        .any(|root| root.open(RUN).and_then(|k| k.get_string(name)).is_ok())
}

#[cfg(not(windows))]
fn has_startup_entry(app: &AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

fn apply_default_autostart(app: &AppHandle) {
    // Development builds would register a throwaway exe.
    if cfg!(debug_assertions) {
        return;
    }
    let switched_off = autostart_off_marker(app).is_some_and(|p| p.exists());
    if !switched_off && !has_startup_entry(app) {
        let _ = app.autolaunch().enable();
    }
}

#[tauri::command]
fn get_autostart(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<(), String> {
    // Note a deliberate "off" first, so it is kept even if removing the startup entry fails.
    if let Some(marker) = autostart_off_marker(&app) {
        if enabled {
            let _ = std::fs::remove_file(&marker);
        } else {
            if let Some(dir) = marker.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let _ = std::fs::write(&marker, "Start with Windows was switched off in WorldTime's Settings.\n");
        }
    }
    let manager = app.autolaunch();
    match if enabled { manager.enable() } else { manager.disable() } {
        Ok(()) => Ok(()),
        // Already as asked (say, the entry was deleted by hand before switching it off).
        Err(_) if manager.is_enabled().ok() == Some(enabled) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

fn toggle_mode(app: &AppHandle) {
    let next = if current_mode(app) == "strip" { "expanded" } else { "strip" };
    apply_mode(app, next, true);
}

#[tauri::command]
fn set_mode(app: AppHandle, mode: String) {
    apply_mode(&app, &mode, true);
}

#[tauri::command]
fn set_hotkey(app: AppHandle, enabled: bool) -> Result<(), String> {
    let shortcuts = app.global_shortcut();
    let shortcut = toggle_shortcut();
    let registered = shortcuts.is_registered(shortcut);
    if enabled && !registered {
        shortcuts.register(shortcut).map_err(|e| e.to_string())?;
    } else if !enabled && registered {
        shortcuts.unregister(shortcut).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

// --- Saving and loading place lists ------------------------------------------------------------------
//
// The file is always chosen in the system dialog, opened from here: the page never names a path, so
// it can't read or write any file the person didn't pick.

/// Far larger than any real place list.
const MAX_LIST_BYTES: u64 = 2_000_000;

fn places_dialog(window: &WebviewWindow) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
    window
        .dialog()
        .file()
        .add_filter("WorldTime places", &["json"])
        .set_parent(window)
}

/// "Save list…": asks where to save, then writes. False if the dialog was cancelled.
#[tauri::command]
async fn save_places(window: WebviewWindow, contents: String) -> Result<bool, String> {
    if contents.len() as u64 > MAX_LIST_BYTES {
        return Err("The place list is too large to save.".into());
    }
    let picked = places_dialog(&window).set_file_name("worldtime-places.json").blocking_save_file();
    let Some(path) = picked else { return Ok(false) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, contents).map_err(|e| e.to_string())?;
    Ok(true)
}

/// "Load list…": asks for a file and returns its text. None if the dialog was cancelled.
#[tauri::command]
async fn load_places(window: WebviewWindow) -> Result<Option<String>, String> {
    let Some(path) = places_dialog(&window).blocking_pick_file() else { return Ok(None) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    let file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut text = String::new();
    file.take(MAX_LIST_BYTES + 1)
        .read_to_string(&mut text)
        .map_err(|_| "That file isn't a WorldTime place list.".to_string())?;
    if text.len() as u64 > MAX_LIST_BYTES {
        return Err("That file is too large to be a WorldTime place list.".into());
    }
    Ok(Some(text))
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let expanded = MenuItem::with_id(app, "expanded", "Expanded view", true, None::<&str>)?;
    let strip = MenuItem::with_id(app, "strip", "Strip view", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit WorldTime", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&expanded, &strip, &separator, &quit])?;

    let mut tray = TrayIconBuilder::with_id("worldtime")
        .tooltip("WorldTime")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "expanded" => apply_mode(app, "expanded", true),
            "strip" => apply_mode(app, "strip", true),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                apply_mode(app, &current_mode(app), true);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        // A second launch just brings the running copy forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            apply_mode(app, &current_mode(app), false);
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(window_flags())
                .build(),
        )
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_mode(app);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(ModeState(Mutex::new("expanded".to_string())))
        .invoke_handler(tauri::generate_handler![
            set_mode,
            set_hotkey,
            quit,
            get_autostart,
            set_autostart,
            save_places,
            load_places
        ])
        .on_window_event(|window, event| {
            // Closing either view quits the app (the window positions are saved on exit).
            if let WindowEvent::CloseRequested { .. } = event {
                window.app_handle().exit(0);
            }
        })
        .setup(|app| {
            let handle = app.handle();
            build_tray(handle)?;
            apply_default_autostart(handle);
            let mode = saved_mode(handle);
            apply_mode(handle, &mode, false);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running WorldTime");
}
