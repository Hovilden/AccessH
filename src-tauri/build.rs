// En release la app exige privilegios de administrador (igual que la versión Electron:
// requestedExecutionLevel = requireAdministrator). En debug se usa el manifiesto por defecto
// para que `tauri dev` funcione desde una terminal normal.
const ADMIN_MANIFEST: &str = r#"<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <dependency>
    <dependentAssembly>
      <assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*" />
    </dependentAssembly>
  </dependency>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="requireAdministrator" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
</assembly>"#;

fn main() {
    let mut attrs = tauri_build::Attributes::new();
    let is_release = std::env::var("PROFILE").map(|p| p == "release").unwrap_or(false);
    if is_release {
        attrs = attrs.windows_attributes(tauri_build::WindowsAttributes::new().app_manifest(ADMIN_MANIFEST));
    }
    tauri_build::try_build(attrs).expect("error al ejecutar tauri-build");
}
