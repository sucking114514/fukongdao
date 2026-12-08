import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const targetIdx = args.indexOf('--target');
const targetDir = targetIdx >= 0 && args[targetIdx + 1] ? args[targetIdx + 1] : path.join(projectRoot, 'release', 'FuKongDao');
const appOnly = args.includes('--app-only');
const createShortcut = args.includes('--shortcut');

const electronDist = path.join(projectRoot, 'node_modules', 'electron', 'dist');
const distDir = path.join(projectRoot, 'dist');
const distElectronDir = path.join(projectRoot, 'dist-electron');
const pkgPath = path.join(projectRoot, 'package.json');

if (!fs.existsSync(distDir) || !fs.existsSync(distElectronDir)) {
  console.error('Missing dist or dist-electron. Run npm run build first.');
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });
const exeTarget = path.join(targetDir, 'FuKongDao.exe');

if (!appOnly || !fs.existsSync(exeTarget)) {
  const srcExe = path.join(electronDist, 'electron.exe');
  if (!fs.existsSync(srcExe)) {
    console.error('Missing electron.exe in node_modules/electron/dist.');
    process.exit(1);
  }
  console.log(`[1/3] Copying Electron runtime to ${targetDir} ...`);
  for (const entry of fs.readdirSync(electronDist, { withFileTypes: true })) {
    if (entry.name === 'resources' || entry.name === 'electron.exe') continue;
    const src = path.join(electronDist, entry.name);
    const dst = path.join(targetDir, entry.name);
    fs.cpSync(src, dst, { recursive: true, force: true });
  }
  fs.copyFileSync(srcExe, exeTarget);
  console.log('      Runtime copied.');
}

console.log(`[2/3] Syncing app bundle to ${path.join(targetDir, 'resources', 'app')} ...`);
const appDir = path.join(targetDir, 'resources', 'app');
const appDist = path.join(appDir, 'dist');
const appElectron = path.join(appDir, 'dist-electron');
fs.mkdirSync(appDist, { recursive: true });
fs.mkdirSync(appElectron, { recursive: true });

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const runtimePkg = {
  name: pkg.name,
  productName: pkg.productName,
  version: pkg.version,
  description: pkg.description,
  main: pkg.main,
};
fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify(runtimePkg, null, 2), 'utf8');
fs.cpSync(distDir, appDist, { recursive: true, force: true });
fs.cpSync(distElectronDir, appElectron, { recursive: true, force: true });

const assetsSrcDir = path.join(projectRoot, 'assets');
const icoTarget = path.join(targetDir, 'icon.ico');
if (fs.existsSync(assetsSrcDir)) {
  const appAssets = path.join(appDir, 'assets');
  fs.mkdirSync(appAssets, { recursive: true });
  fs.cpSync(assetsSrcDir, appAssets, { recursive: true, force: true });
  const icoSrc = path.join(assetsSrcDir, 'icon.ico');
  if (fs.existsSync(icoSrc)) {
    fs.copyFileSync(icoSrc, icoTarget);
  }
}

const defaultAsar = path.join(targetDir, 'resources', 'default_app.asar');
if (fs.existsSync(defaultAsar)) {
  fs.renameSync(defaultAsar, path.join(targetDir, 'resources', 'default_app.asar.bak'));
}
console.log('      App bundle synced.');

if (createShortcut) {
  console.log('[3/3] Creating desktop shortcut ...');
  const psScript = [
    '$desktop = [Environment]::GetFolderPath("Desktop")',
    '$name = [string]([char]0x6D6E) + [char]0x7A7A + [char]0x5C9B + ".lnk"',
    '$lnkPath = Join-Path $desktop $name',
    '$ws = New-Object -ComObject WScript.Shell',
    '$sc = $ws.CreateShortcut($lnkPath)',
    `$sc.TargetPath = '${exeTarget.replace(/'/g, "''")}'`,
    `$sc.WorkingDirectory = '${targetDir.replace(/'/g, "''")}'`,
    ...(fs.existsSync(icoTarget) ? [`$sc.IconLocation = '${icoTarget.replace(/'/g, "''")},0'`] : []),
    '$sc.Description = "FuKongDao - NMBXD Desktop Client"',
    '$sc.Save()',
    'Write-Output $lnkPath',
  ].join('; ');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' }).trim();
  console.log(`      Shortcut created: ${out}`);
}

console.log(`DEPLOY_OK: ${exeTarget}`);
