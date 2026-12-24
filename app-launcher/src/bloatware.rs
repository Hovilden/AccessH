//! Lista de apps consideradas "bloatware" (Microsoft preinstalado, OEM, adware conocido).
//!
//! Se cruza con la lista detectada para no ocultar programas que el usuario instaló manualmente.

use std::collections::HashSet;
use std::sync::OnceLock;

const BLOAT: &[&str] = &[
    "microsoft solitaire collection",
    "microsoft mahjong",
    "microsoft minesweeper",
    "microsoft sudoku",
    "microsoft jigsaw",
    "microsoft treasure hunt",
    "microsoft bingo",
    "microsoft jackpot",
    "microsoft casual games",
    "candy crush saga",
    "candy crush friends saga",
    "candy crush soda saga",
    "candy crush jelly saga",
    "bubble witch 3 saga",
    "farm heroes saga",
    "disney magic kingdoms",
    "march of empires",
    "asphalt 8 airborne",
    "asphalt 9 legends",
    "roblox",
    "minecraft for windows",
    "get help",
    "cortana",
    "mixed reality portal",
    "3d viewer",
    "mail and calendar",
    "maps",
    "movies & tv",
    "groove music",
    "xbox",
    "xbox game bar",
    "xbox identity provider",
    "xbox speech to text plugin",
    "xbox game overlay",
    "xbox live in-game experience",
    "microsoft tips",
    "microsoft news",
    "microsoft weather",
    "microsoft todos",
    "microsoft people",
    "microsoft sticky notes",
    "skype",
    "one note",
    "onenote for windows 10",
    "your phone",
    "phone link",
    "windows web experience pack",
    "windows terminal",
    "windows clock",
    "windows camera",
    "windows alarms & clock",
    "windows calculator",
    "windows media player",
    "paint 3d",
    "3d builder",
    "feedback hub",
    "windows feedback hub",
    "windows map",
    "bing weather",
    "bing news",
    "bing finance",
    "bing sports",
    "bing travel",
    "bing health & fitness",
    "mcafee livesafe",
    "mcafee total protection",
    "mcafee security",
    "mcafee webadvisor",
    "norton 360",
    "norton security",
    "norton antivirus plus",
    "avast antivirus",
    "avg antivirus",
    "avira antivirus",
    "hp support assistant",
    "hp jumpstart",
    "hp audio switch",
    "lenovo vantage",
    "lenovo utility",
    "lenovo now",
    "lenovo service bridge",
    "dell supportassist",
    "dell update",
    "dell digital delivery",
    "asus armory crate",
    "asus giftbox",
    "asus splendid",
    "acer care center",
    "acer quick access",
    "acer product registration",
    "samsung settings",
    "samsung notes",
    "samsung flow",
    "myasus",
    "mytoshiba",
    "myacer",
    "ask toolbar",
    "babylon toolbar",
    "delta toolbar",
    "conduit",
    "searchprotect",
    "wajam",
    "yontoo",
    "shopperz",
    "browser manager",
    "bonjour",
    "itunes helper",
    "apple push",
    "apple mobile device",
];

fn bloat_set() -> &'static HashSet<&'static str> {
    static S: OnceLock<HashSet<&'static str>> = OnceLock::new();
    S.get_or_init(|| BLOAT.iter().copied().collect())
}

/// `true` si el nombre (sin distinguir mayúsculas ni espacios extremos) está en la lista.
pub fn is_bloatware(name: &str) -> bool {
    bloat_set().contains(name.to_lowercase().trim())
}

/// De los nombres detectados, devuelve (en minúsculas) los que son bloatware.
pub fn bloatware_names<'a>(detected_names: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    detected_names
        .into_iter()
        .map(|n| n.to_lowercase().trim().to_string())
        .filter(|n| !n.is_empty() && bloat_set().contains(n.as_str()))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_known_names() {
        assert!(is_bloatware("  Candy Crush Saga "));
        assert!(!is_bloatware("Affinity Photo"));
        assert_eq!(bloatware_names(["Xbox", "Steam", "Skype"]), vec!["xbox", "skype"]);
    }
}
