// Runs one program, away from the page, and passes text in both directions.
const say = (kind, a, b) => postMessage([kind, a, b]);

onmessage = async first => {
  const { base, args, cols, rows, pads, saves, zone } = first.data;
  try {
    const { dotnet } = await import(new URL('_framework/dotnet.js', base).href);
    const run = await dotnet
      .withModuleConfig({ onDownloadResourceProgress: (done, all) => say('progress', done, all), print: s => say('print', s), printErr: s => say('print', s) })
      .withEnvironmentVariable('HOME', '/home/you').withEnvironmentVariable('COLORTERM', 'truecolor').withEnvironmentVariable('TZ', zone)
      .create();
    run.setModuleImports('terminal', { write: s => say('write', s), copy: s => say('copy', s), keep: (path, text) => say('keep', path, text), scene: (name, more) => say('scene', name, more) });
    const { Web } = await run.getAssemblyExports(run.getConfig().mainAssemblyName);
    for (const [path, text] of saves) Web.Restore(path, text);
    Web.Resize(cols, rows, pads);
    onmessage = e => e.data.length === 1 ? Web.Feed(e.data[0]) : Web.Resize(...e.data);
    say('started');
    say('ended', await run.runMain(run.getConfig().mainAssemblyName, args));
  } catch (e) { say('failed', String(e?.stack || e)); }
};
