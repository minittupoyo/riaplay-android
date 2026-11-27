//! 秘密情報（サーバーのパスワード）の保存先。
//! Android にはデスクトップ向けのキーチェーン API がないため、アプリ専用の内部ストレージ
//! （他のアプリからは読めない領域）の JSON ファイルに保存する。

use std::{collections::HashMap, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager};

/// 読み書きを直列化する（同時に書いて壊さないように）
static LOCK: Mutex<()> = Mutex::new(());

fn file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("secrets.json"))
}

fn load(path: &PathBuf) -> HashMap<String, String> {
    std::fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

fn save(path: &PathBuf, map: &HashMap<String, String>) -> Result<(), String> {
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, serde_json::to_vec(map).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn secret_set(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let _g = LOCK.lock().unwrap();
    let path = file(&app)?;
    let mut m = load(&path);
    m.insert(key, value);
    save(&path, &m)
}

#[tauri::command]
pub async fn secret_get(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let _g = LOCK.lock().unwrap();
    Ok(load(&file(&app)?).get(&key).cloned())
}

#[tauri::command]
pub async fn secret_delete(app: AppHandle, key: String) -> Result<(), String> {
    let _g = LOCK.lock().unwrap();
    let path = file(&app)?;
    let mut m = load(&path);
    if m.remove(&key).is_some() {
        save(&path, &m)?;
    }
    Ok(())
}
