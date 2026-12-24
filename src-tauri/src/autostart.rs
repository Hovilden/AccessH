//! Inicio con Windows mediante el Programador de tareas (con retraso configurable).
//!
//! Crea la tarea `AccessH_Autostart` (disparador "al iniciar sesión" con retraso, nivel de ejecución
//! más alto) y, si falla, usa la clave `Run` del registro como alternativa.

#[cfg_attr(not(windows), allow(dead_code))]
const TASK_NAME: &str = "AccessH_Autostart";

#[cfg_attr(not(windows), allow(dead_code))]
fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// XML de la tarea programada.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn task_xml(exe_path: &str, delay_secs: u32) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>Inicia AccessH al iniciar sesion</Description>
  </RegistrationInfo>
  <Triggers>
    <LogonTrigger>
      <Enabled>true</Enabled>
      <Delay>PT{delay_secs}S</Delay>
    </LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>HighestAvailable</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions>
    <Exec>
      <Command>{}</Command>
      <Arguments>--hidden --autostart</Arguments>
    </Exec>
  </Actions>
</Task>"#,
        xml_escape(exe_path)
    )
}

/// `schtasks /create /xml` exige UTF-16 LE con BOM (bytes FF FE al inicio).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn utf16le_with_bom(s: &str) -> Vec<u8> {
    let mut out = vec![0xFF, 0xFE];
    for u in s.encode_utf16() {
        out.extend_from_slice(&u.to_le_bytes());
    }
    out
}

#[cfg(windows)]
fn run(program: &str, args: &[&str]) -> bool {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    Command::new(program)
        .args(args)
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(windows)]
const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

/// Activa o desactiva el inicio automático. Devuelve `true` si quedó aplicado.
#[cfg(windows)]
pub fn set_autostart(enable: bool, delay_secs: u32) -> bool {
    // Limpiar tarea previa y la entrada de registro de versiones anteriores.
    let _ = run("schtasks", &["/delete", "/tn", TASK_NAME, "/f"]);
    let _ = run("reg", &["delete", RUN_KEY, "/v", "AccessH", "/f"]);
    if !enable {
        return true;
    }
    let Ok(exe) = std::env::current_exe() else { return false };
    let exe = exe.to_string_lossy().to_string();

    let tmp = std::env::temp_dir().join(format!("accessh_task_{}.xml", std::process::id()));
    let created = std::fs::write(&tmp, utf16le_with_bom(&task_xml(&exe, delay_secs))).is_ok()
        && run("schtasks", &["/create", "/tn", TASK_NAME, "/xml", &tmp.to_string_lossy(), "/f"]);
    let _ = std::fs::remove_file(&tmp);
    if created {
        return true;
    }
    // Alternativa: clave Run del registro (funciona sin el Programador de tareas).
    let value = format!("\"{exe}\" --hidden --autostart");
    run("reg", &["add", RUN_KEY, "/v", "AccessH", "/t", "REG_SZ", "/d", &value, "/f"])
}

#[cfg(not(windows))]
pub fn set_autostart(_enable: bool, _delay_secs: u32) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn xml_contains_delay_and_escaped_path() {
        let x = task_xml(r"C:\Program Files\A&B\accessh.exe", 120);
        assert!(x.contains("<Delay>PT120S</Delay>"));
        assert!(x.contains(r"C:\Program Files\A&amp;B\accessh.exe"));
        assert!(x.contains("--hidden --autostart"));
    }

    #[test]
    fn utf16_has_bom() {
        let b = utf16le_with_bom("A");
        assert_eq!(b, vec![0xFF, 0xFE, b'A', 0x00]);
    }
}
