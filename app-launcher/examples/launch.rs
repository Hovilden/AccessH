//! Lanza una app:  cargo run --example launch -- "C:\Windows\notepad.exe" [--admin] [args...]
fn main() {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    if args.is_empty() {
        eprintln!("uso: launch <ruta|uri> [--admin] [argumentos...]");
        return;
    }
    let path = args.remove(0);
    let admin = args.iter().any(|a| a == "--admin");
    args.retain(|a| a != "--admin");
    println!("{}", app_launcher::launch::launch_app(&path, admin, &args.join(" ")));
}
