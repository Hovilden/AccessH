//! Ejecución oculta de PowerShell y de procesos auxiliares (sin parpadeo de consola).

use std::io::Read;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

#[cfg(windows)]
pub(crate) const CREATE_NO_WINDOW: u32 = 0x0800_0000;

static COUNTER: AtomicU64 = AtomicU64::new(0);

/// Ruta temporal única (pid + contador + nanos) para scripts/PNG intermedios.
pub(crate) fn temp_path(prefix: &str, ext: &str) -> PathBuf {
    let n = COUNTER.fetch_add(1, Ordering::Relaxed);
    let t = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(0);
    std::env::temp_dir().join(format!("{prefix}_{}_{n}_{t}.{ext}", std::process::id()))
}

/// Crea un `Command` que no abre ventana de consola en Windows.
#[allow(unused_mut)]
pub(crate) fn hidden_command(program: &str) -> Command {
    let mut c = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(CREATE_NO_WINDOW);
    }
    c
}

pub(crate) struct Output {
    pub stdout: String,
    pub success: bool,
}

/// Ejecuta un comando con timeout. Devuelve `None` si no se pudo lanzar.
/// Si expira el tiempo el proceso se mata y se devuelve lo leído hasta entonces con `success = false`.
pub(crate) fn run_with_timeout(mut cmd: Command, timeout: Duration) -> Option<Output> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null());
    let mut child = cmd.spawn().ok()?;
    let mut stdout = child.stdout.take()?;
    let reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = stdout.read_to_end(&mut buf);
        buf
    });
    let start = Instant::now();
    let mut success = false;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                success = status.success();
                break;
            }
            Ok(None) => {
                if start.elapsed() >= timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    break;
                }
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(_) => break,
        }
    }
    let bytes = reader.join().unwrap_or_default();
    Some(Output {
        stdout: String::from_utf8_lossy(&bytes).into_owned(),
        success,
    })
}

/// Escribe `script` en un .ps1 temporal y lo ejecuta con `-File`, pasando `args` como
/// parámetros con nombre (`-Nombre valor`). El script debe declarar `param(...)`.
pub(crate) fn run_script(script: &str, args: &[(&str, &str)], timeout: Duration) -> Option<Output> {
    let ps1 = temp_path("accessh_ps", "ps1");
    // BOM UTF-8 para que Windows PowerShell 5.1 lea bien cualquier carácter no ASCII.
    let mut bytes = vec![0xEF, 0xBB, 0xBF];
    bytes.extend_from_slice(script.as_bytes());
    std::fs::write(&ps1, bytes).ok()?;

    let mut cmd = hidden_command("powershell.exe");
    cmd.args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&ps1);
    for (k, v) in args {
        cmd.arg(format!("-{k}")).arg(v);
    }
    let out = run_with_timeout(cmd, timeout);
    let _ = std::fs::remove_file(&ps1);
    out
}

/// Ejecuta un comando corto de PowerShell (`-Command`).
#[allow(dead_code)]
pub(crate) fn run_command(command: &str, timeout: Duration) -> Option<Output> {
    let mut cmd = hidden_command("powershell.exe");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        command,
    ]);
    run_with_timeout(cmd, timeout)
}
