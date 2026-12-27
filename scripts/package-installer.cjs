const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {build} = require('./package-portable.cjs');

const root = path.resolve(__dirname, '..');
const makensis = process.env.MAKENSIS || path.join(root, 'out/package-tools/nsis-3.13/nsis-3.13/makensis.exe');

async function packageInstaller() {
  if (!fs.existsSync(makensis)) throw Error('请准备 NSIS 3.13 并用 MAKENSIS 指定 makensis.exe。');
  const license = path.join(path.dirname(makensis), 'COPYING');
  if (!fs.existsSync(license)) throw Error('缺少 NSIS COPYING 授权文件。');
  const {appDir, work, version} = await build();
  const setup = path.join(work, `QingXuanMu-${version}-Setup-x64.exe`);
  const manifest = JSON.parse(fs.readFileSync(path.join(work, 'manifest.json'), 'utf8'));
  const directories = fs.readdirSync(appDir, {recursive: true, withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => path.relative(appDir, path.join(entry.parentPath, entry.name)))
    .sort((a, b) => b.length - a.length);
  const entry = (command, relative) => {
    if (/["$\r\n]/.test(relative)) throw Error('安装路径包含 NSIS 保留字符：' + relative);
    return `  ${command} "$INSTDIR\\${relative.replaceAll('/', '\\')}"`;
  };
  const lines = [...manifest.map(({file}) => entry('Delete', file)), ...directories.map(dir => entry('RMDir', dir))];
  const fileList = path.join(work, 'uninstall-files.nsh');
  fs.writeFileSync(fileList, '\uFEFF' + lines.join('\r\n') + '\r\n');
  const defines = {APP_DIR: appDir, SETUP_EXE: setup, APP_VERSION: version, UNINSTALL_FILES: fileList, NSIS_LICENSE: license};
  execFileSync(makensis, ['/WX', '/INPUTCHARSET', 'UTF8', ...Object.entries(defines).map(([key, value]) => `/D${key}=${value}`),
    path.join(__dirname, 'windows-installer.nsi')], {stdio: 'inherit', windowsHide: true});
  if (!fs.statSync(setup).size) throw Error('安装程序为空。');
  const release = {setup, appDir, work, version};
  fs.writeFileSync(path.join(root, 'out/latest-installer.json'), JSON.stringify(release, null, 2));
  console.log(JSON.stringify(release, null, 2));
}

packageInstaller().catch(error => { console.error(error); process.exitCode = 1; });
