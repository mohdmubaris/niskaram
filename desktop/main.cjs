const { app, BrowserWindow, Menu, Tray, nativeImage, screen, shell, session } = require('electron')
const path = require('path')
const fs = require('fs')

app.setAppUserModelId('app.niskaram.desktop')

const WEB = path.join(__dirname, 'web', 'index.html')
const ICON = path.join(__dirname, 'icon.png')
const SETTINGS = path.join(app.getPath('userData'), 'desktop.json')
let mainWin = null
let widgetWin = null
let tray = null
let quitting = false
app.on('before-quit', () => { quitting = true })

const readSettings = () => { try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) } catch { return {} } }
const saveSettings = (s) => { try { fs.writeFileSync(SETTINGS, JSON.stringify({ ...readSettings(), ...s })) } catch { /* ignore */ } }

function guardLinks(win) {
  // Links open in the normal browser (donation page, references).
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url) }
  })
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1120,
    height: 820,
    minWidth: 380,
    minHeight: 640,
    backgroundColor: '#063d27',
    title: 'SalahMate',
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required' },
  })
  guardLinks(mainWin)
  mainWin.on('closed', () => { mainWin = null })
  mainWin.loadFile(WEB)
}

function showMain() {
  if (!mainWin) createWindow()
  else { if (mainWin.isMinimized()) mainWin.restore(); mainWin.show(); mainWin.focus() }
}

/** Desktop widget: a small always-on-top countdown card you can drag anywhere. */
function toggleWidget(force) {
  const on = force ?? !widgetWin
  if (!on) { if (widgetWin) widgetWin.close(); return }
  if (widgetWin) { widgetWin.show(); return }
  const s = readSettings()
  const area = screen.getPrimaryDisplay().workArea
  const W = 300, H = 170
  widgetWin = new BrowserWindow({
    width: W, height: H,
    x: s.widgetX ?? area.x + area.width - W - 20,
    y: s.widgetY ?? area.y + 20,
    frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true,
    maximizable: false, minimizable: false, fullscreenable: false, hasShadow: true,
    title: 'SalahMate widget', icon: ICON,
    webPreferences: { contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required' }, // plays the adhan
  })
  widgetWin.setAlwaysOnTop(true, 'floating')
  guardLinks(widgetWin)
  widgetWin.loadFile(WEB, { hash: '/mini' })
  widgetWin.on('moved', () => { const [x, y] = widgetWin.getPosition(); saveSettings({ widgetX: x, widgetY: y }) })
  widgetWin.on('closed', () => { widgetWin = null; if (!quitting && mainWin) saveSettings({ widget: false }); updateTray() })
  saveSettings({ widget: true })
  updateTray()
}

function updateTray() {
  if (!tray) return
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open SalahMate', click: showMain },
    { label: 'Prayer widget', type: 'checkbox', checked: !!widgetWin, click: () => toggleWidget() },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]))
}

function createTray() {
  try {
    const img = nativeImage.createFromPath(ICON).resize({ width: 18, height: 18 })
    tray = new Tray(img)
    tray.setToolTip('SalahMate')
    tray.on('click', showMain)
    updateTray()
  } catch { tray = null }
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(['geolocation', 'notifications'].includes(permission))
  })
  createWindow()
  createTray()
  if (readSettings().widget !== false) toggleWidget(true) // on by default; remembers if you turn it off
  app.on('activate', () => { if (!mainWin) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
