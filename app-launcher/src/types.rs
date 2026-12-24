use serde::{Deserialize, Serialize};

/// Origen de una app detectada. Se serializa en minúsculas igual que en AccessH
/// (`"steam"`, `"epic"`, `"msstore"`, `"xbox"`, `"installed"`, `"system"`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Source {
    Steam,
    Epic,
    MsStore,
    Xbox,
    Installed,
    System,
}

impl Source {
    pub fn as_str(self) -> &'static str {
        match self {
            Source::Steam => "steam",
            Source::Epic => "epic",
            Source::MsStore => "msstore",
            Source::Xbox => "xbox",
            Source::Installed => "installed",
            Source::System => "system",
        }
    }

    /// Prioridad usada para resolver duplicados por nombre (mayor gana).
    pub(crate) fn priority(s: &str) -> u8 {
        match s {
            "steam" => 5,
            "epic" | "msstore" | "xbox" => 4,
            "installed" | "manual" => 3,
            "shortcut" => 2,
            "system" => 1,
            _ => 0,
        }
    }
}

/// App detectada en el sistema. Los nombres JSON son camelCase (`exePath`, `iconPath`,
/// `steamAppId`) para ser compatibles con el formato de datos de AccessH.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DetectedApp {
    pub name: String,
    /// Ruta al .exe / .lnk, o URI de lanzamiento (`steam://rungameid/…`, `shell:AppsFolder\…`).
    pub exe_path: String,
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub steam_app_id: Option<String>,
}
