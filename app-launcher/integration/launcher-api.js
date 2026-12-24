// Cliente JS para los comandos de `tauri_commands.rs` (requiere `app.withGlobalTauri: true`).
// Uso:  const apps = await Launcher.detectApps();  await Launcher.launch(apps[0].exePath);
(function (root) {
  const inv = (cmd, args) => root.__TAURI__.core.invoke(cmd, args || {});

  // Extrae íconos con un máximo de `limit` procesos PowerShell en paralelo.
  function makeIconQueue(limit = 6) {
    let active = 0;
    const waiting = [];
    const next = () => {
      if (active >= limit || !waiting.length) return;
      active++;
      const { run, resolve } = waiting.shift();
      run().then(resolve, () => resolve(null)).finally(() => { active--; next(); });
    };
    return (run) => new Promise((resolve) => { waiting.push({ run, resolve }); next(); });
  }
  const queue = makeIconQueue(6);

  root.Launcher = {
    /** @returns {Promise<Array<{name,exePath,source,iconPath?,steamAppId?}>>} */
    detectApps: () => inv('detect_apps'),
    launch: (exePath, asAdmin = false, extraArgs = '') => inv('launch_app', { exePath, asAdmin, extraArgs }),
    launchMany: (items) => inv('launch_multiple', { items }), // [{exePath, asAdmin, extraArgs}]
    icon: (exePath, iconPath = null) => queue(() => inv('extract_icon', { exePath, iconPath })),
    exists: (exePath) => inv('check_app_exists', { exePath }),
    validateSaved: (saved) => inv('validate_saved_apps', { saved }), // → {apps, removed, changed}
    syncSaved: (saved, fresh) => inv('sync_saved_apps', { saved, fresh }), // → {apps, changed}
    bloatware: (names) => inv('bloatware_names', { names }),
  };
})(window);
