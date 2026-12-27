require('./smoke-timeout.cjs').install();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {app, BrowserWindow, dialog, nativeImage} = require('electron');

const output = process.env.ACHE_TEST_OUTPUT;
if (!output) throw Error('Isolated smoke-test output is required');
const data = fs.mkdtempSync(path.join(output, 'autostart-'));
process.env.CANVAS_DATA_DIR = data;
process.env.CANVAS_DISABLE_STARTUP = '1';
process.env.CANVAS_DISABLE_DESKTOP_WAKE = '1';
process.argv.push('--autostart');

const settings = require('../src/shortcut-model').defaults();
for (const key of Object.keys(settings.global)) settings.global[key] = '';
fs.writeFileSync(path.join(data, 'shortcuts.json'), JSON.stringify(settings));

const fallback = process.env.AUTOSTART_PHASE === 'fallback';
const errors = [];
dialog.showErrorBox = (title, message) => errors.push({title, message});
let emptyCaptures = 0;
if (fallback) {
  app.on('browser-window-created', (_event, win) => {
    const capture = win.webContents.capturePage.bind(win.webContents);
    win.webContents.capturePage = (...args) => {
      if (!win.webContents.getURL().endsWith('/note.html')) return capture(...args);
      emptyCaptures++;
      return Promise.resolve(nativeImage.createEmpty());
    };
  });
}

require('../src/main');

async function verify() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    assert.deepEqual(errors, []);
    const win = BrowserWindow.getAllWindows().find(item => item.webContents.getURL().endsWith('/note.html'));
    if (win?.isVisible()) {
      const state = await win.webContents.executeJavaScript('({ready, compact: NoteBookmark.compact})');
      if (state.ready) {
        assert.equal(win.isFocused(), false);
        assert.equal(state.compact, !fallback);
        assert.equal(win.getBounds().width < 360, !fallback);
        assert.equal(emptyCaptures, fallback ? 1 : 0);
        console.log(JSON.stringify({visible: true, focused: false, ...state, emptyCaptures}));
        app.quit();
        return;
      }
    }
    await delay(50);
  }
  throw Error('Login launch did not show its window');
}

app.whenReady().then(verify).catch(error => {
  console.error(error);
  app.exit(1);
});
