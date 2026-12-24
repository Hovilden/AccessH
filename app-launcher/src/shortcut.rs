//! Lectura de accesos directos (.lnk) mediante `IShellLink` (equivalente a `shell.readShortcutLink` de Electron).

#[derive(Debug, Clone, Default)]
pub struct ShortcutInfo {
    pub target: String,
    pub arguments: String,
    pub working_directory: String,
}

#[cfg(windows)]
pub fn read_shortcut(path: &str) -> Option<ShortcutInfo> {
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::Storage::FileSystem::WIN32_FIND_DATAW;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, STGM_READ,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink, SLR_NO_UI};

    fn from_wide(buf: &[u16]) -> String {
        let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        String::from_utf16_lossy(&buf[..len])
    }

    unsafe {
        // S_OK / S_FALSE => hay que llamar a CoUninitialize; RPC_E_CHANGED_MODE => el hilo ya tenía COM (no liberar).
        let hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let must_uninit = hr.is_ok();

        let result = (|| -> Option<ShortcutInfo> {
            let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
            let file: IPersistFile = link.cast().ok()?;
            let wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
            file.Load(PCWSTR(wide.as_ptr()), STGM_READ).ok()?;
            // Resolve intenta localizar el destino (incluye accesos MSI "advertised"), sin UI.
            let _ = link.Resolve(windows::Win32::Foundation::HWND::default(), SLR_NO_UI.0 as u32);

            let mut target = [0u16; 1024];
            let mut find = WIN32_FIND_DATAW::default();
            let _ = link.GetPath(&mut target, &mut find, 0);
            let mut args = [0u16; 2048];
            let _ = link.GetArguments(&mut args);
            let mut wd = [0u16; 1024];
            let _ = link.GetWorkingDirectory(&mut wd);

            Some(ShortcutInfo {
                target: from_wide(&target),
                arguments: from_wide(&args),
                working_directory: from_wide(&wd),
            })
        })();

        if must_uninit {
            CoUninitialize();
        }
        result
    }
}

#[cfg(not(windows))]
pub fn read_shortcut(_path: &str) -> Option<ShortcutInfo> {
    None
}
