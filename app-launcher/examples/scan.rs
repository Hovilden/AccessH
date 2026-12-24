//! Lista las apps detectadas:  cargo run --example scan
fn main() {
    let apps = app_launcher::detect::detect_apps();
    println!("{} apps detectadas", apps.len());
    for a in apps.iter().take(50) {
        println!("[{:9}] {}  →  {}", a.source, a.name, a.exe_path);
    }
}
