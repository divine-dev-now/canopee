const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

const cssFiles = ['media/theme.css', 'media/sidebar.css', 'media/panel.css'];

// Petite pause synchrone entre deux tentatives de copie (voir copyCss).
function sleepSync(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* attente active volontaire — quelques dizaines de ms seulement */
  }
}

/**
 * Copie les CSS des webviews vers dist/media.
 *
 * Sur Windows, fs.copyFileSync échoue régulièrement avec EPERM/EBUSY quand
 * le fichier de destination est momentanément verrouillé par un autre
 * processus (scan antivirus type Windows Defender — fréquent dans le
 * dossier Téléchargements —, indexation, ou VS Code qui lit le fichier).
 * Trois protections ici :
 *   1. on ne copie pas si le contenu n'a pas changé (la grande majorité des
 *      rebuilds watch ne touchent pas au CSS, donc plus de copie du tout) ;
 *   2. écriture via writeFileSync (recrée le fichier) plutôt que
 *      copyFileSync, moins sensible aux verrous partiels ;
 *   3. jusqu'à 5 tentatives espacées de 60 ms si le verrou persiste.
 * En mode watch, un échec après tous les réessais est signalé mais ne casse
 * pas le build : le CSS sera recopié au prochain rebuild.
 */
function copyCss() {
  fs.mkdirSync('dist/media', { recursive: true });
  for (const file of cssFiles) {
    const dest = path.join('dist', file);
    let content;
    try {
      content = fs.readFileSync(file);
    } catch (err) {
      // Fichier source lui-même verrouillé (scan antivirus en cours) — on
      // laissera le prochain rebuild s'en charger plutôt que de tout casser.
      console.warn(`[copy-css] lecture impossible pour ${file} (${err.code}), nouvelle tentative au prochain build`);
      continue;
    }

    // Rien à faire si la destination est déjà identique — évite la quasi
    // totalité des écritures (et donc des conflits de verrou) en mode watch.
    try {
      if (fs.existsSync(dest) && fs.readFileSync(dest).equals(content)) {
        continue;
      }
    } catch {
      // Impossible de lire la destination (verrouillée ?) — on tente l'écriture quand même.
    }

    let lastError;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        fs.writeFileSync(dest, content);
        lastError = undefined;
        break;
      } catch (err) {
        lastError = err;
        if (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES') {
          sleepSync(60); // laisse le temps au verrou (antivirus/indexeur) de se libérer
          continue;
        }
        throw err; // erreur inattendue (disque plein, chemin invalide...) — celle-là doit remonter
      }
    }
    if (lastError) {
      if (watch) {
        // En watch : ne pas faire échouer tout le build pour un CSS — il
        // sera recopié à la prochaine sauvegarde d'un fichier.
        console.warn(`[copy-css] ${dest} toujours verrouillé après 5 tentatives (${lastError.code}) — sera réessayé au prochain build`);
      } else {
        throw lastError; // en build unique (production), l'échec doit être visible
      }
    }
  }
}

const copyCssPlugin = {
  name: 'copy-css',
  setup(build) {
    build.onEnd(() => copyCss());
  }
};

// Emits the begin/end markers VS Code's tasks.json watch problem matcher
// looks for (see .vscode/tasks.json) so "Run Extension" (F5) knows when
// the initial compile has finished instead of warning that the task
// "hasn't exited". Two esbuild contexts rebuild together on every change,
// so a shared counter collapses their start/end events into a single
// begin/end pair per rebuild cycle.
let activeBuilds = 0;
function watchMarkersPlugin() {
  return {
    name: 'watch-markers',
    setup(build) {
      build.onStart(() => {
        if (activeBuilds === 0) console.log('[watch] build started');
        activeBuilds++;
      });
      build.onEnd(() => {
        activeBuilds--;
        if (activeBuilds === 0) console.log('[watch] build finished');
      });
    }
  };
}

async function main() {
  const extensionCtx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    format: 'cjs',
    minify: production,
    sourcemap: !production,
    platform: 'node',
    target: 'node18',
    outfile: 'dist/extension.js',
    external: ['vscode'],
    plugins: watch ? [watchMarkersPlugin()] : [],
    logLevel: 'info'
  });

  const webviewCtx = await esbuild.context({
    entryPoints: ['media/sidebar.ts', 'media/panel.ts'],
    bundle: true,
    format: 'iife',
    minify: production,
    sourcemap: !production,
    platform: 'browser',
    target: 'es2020',
    outdir: 'dist/media',
    plugins: watch ? [copyCssPlugin, watchMarkersPlugin()] : [copyCssPlugin],
    logLevel: 'info'
  });

  if (watch) {
    await extensionCtx.watch();
    await webviewCtx.watch();
  } else {
    await extensionCtx.rebuild();
    await webviewCtx.rebuild();
    await extensionCtx.dispose();
    await webviewCtx.dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
