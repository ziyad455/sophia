use anyhow::{ensure, Context, Result};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::UpdaterExt;

#[tauri::command]
pub async fn update(app: AppHandle, install: Option<String>) -> Result<Option<String>, String> {
    check(app, install).await.map_err(|e| e.to_string())
}
async fn check(app: AppHandle, install: Option<String>) -> Result<Option<String>> {
    let key = option_env!("SOPHIA_UPDATER_PUBLIC_KEY")
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .context("Update signing is not configured in this build.")?;
    let updater = app
        .updater_builder()
        .pubkey(key)
        .endpoints(vec![
            "https://github.com/ziyad455/sophia/releases/latest/download/latest.json".parse()?,
        ])?
        .timeout(std::time::Duration::from_secs(30))
        .build()?;
    let Some(update) = updater.check().await? else {
        return Ok(None);
    };
    ensure!(
        !update.version.contains('-'),
        "Only stable versions are supported"
    );
    #[cfg(target_os = "linux")]
    let managed = app.env().appimage.is_none();
    #[cfg(not(target_os = "linux"))]
    let managed = false;
    if managed {
        return Ok(Some(format!(
            "{} · Update with your package manager.",
            update.version
        )));
    }
    if let Some(version) = install {
        ensure!(
            version == update.version,
            "The available version has changed. Check again."
        );
        let bytes = update.download(|_, _| {}, || {}).await?;
        let window = app
            .get_webview_window("main")
            .context("Missing library window")?;
        ensure!(
            matches!(window.url()?.path(), "/" | "/library"),
            "Return to the library to install."
        );
        update.install(bytes)?;
        app.restart();
    }
    Ok(Some(update.version))
}
