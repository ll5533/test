const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage } = require('electron');
const path = require('path');

// 창 크기: 아리(가운데 아래) + 말풍선이 들어갈 여백
const WIN_W = 260;
const WIN_H = 230;
const PET_EYE_FROM_BOTTOM = 42; // 창 아래에서 눈까지 거리(px)
const WALK_SPEED = 1.3;         // 한 프레임당 이동 거리(px)
const TICK_MS = 33;             // 약 30fps
const NEAR_IN = 200;            // 이 거리 안으로 마우스가 오면 멈추고 쳐다봄
const NEAR_OUT = 240;           // 이 거리 밖으로 나가면 다시 걸음

let win = null;
let tray = null;
let timer = null;

const pet = {
  x: 0,
  dir: 1,
  mode: 'idle',     // walk | idle
  modeUntil: 0,
  busyUntil: 0,     // 말하거나 점프하는 동안은 멈춤
  watching: false,
};

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function workArea() {
  return screen.getPrimaryDisplay().workArea;
}

function bounds() {
  const wa = workArea();
  return { min: wa.x, max: wa.x + wa.width - WIN_W, y: wa.y + wa.height - WIN_H };
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function pickNextMode(now) {
  if (Math.random() < 0.6) {
    pet.mode = 'walk';
    if (Math.random() < 0.4) pet.dir *= -1;
    pet.modeUntil = now + rand(3000, 8000);
  } else {
    pet.mode = 'idle';
    pet.modeUntil = now + rand(1500, 4000);
  }
}

function tick() {
  if (!win || !win.isVisible()) return;
  const now = Date.now();
  const b = bounds();

  const cursor = screen.getCursorScreenPoint();
  const eyeX = pet.x + WIN_W / 2;
  const eyeY = b.y + WIN_H - PET_EYE_FROM_BOTTOM;
  const dx = cursor.x - eyeX;
  const dy = cursor.y - eyeY;
  const dist = Math.hypot(dx, dy);

  if (!pet.watching && dist < NEAR_IN) pet.watching = true;
  else if (pet.watching && dist > NEAR_OUT) pet.watching = false;

  if (now > pet.modeUntil) pickNextMode(now);

  const busy = now < pet.busyUntil;
  const walking = pet.mode === 'walk' && !pet.watching && !busy;

  if (walking) {
    pet.x += pet.dir * WALK_SPEED;
    if (pet.x <= b.min) { pet.x = b.min; pet.dir = 1; }
    if (pet.x >= b.max) { pet.x = b.max; pet.dir = -1; }
  }
  pet.x = Math.min(Math.max(pet.x, b.min), b.max);

  const [cx, cy] = win.getPosition();
  const nx = Math.round(pet.x);
  if (cx !== nx || cy !== b.y) win.setPosition(nx, b.y);

  win.webContents.send('tick', { dx, dy, watching: pet.watching, walking, dir: pet.dir });
}

function createWindow() {
  const b = bounds();
  pet.x = b.min + (b.max - b.min) * Math.random();

  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x: Math.round(pet.x),
    y: b.y,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // 'screen-saver' 단계로 올려야 다른 항상-위 창들보다도 위에 뜸
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true);
  // 투명한 부분은 클릭이 뒤쪽 창으로 통과. 아리 몸 위에서만 렌더러가 해제함
  win.setIgnoreMouseEvents(true, { forward: true });

  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  timer = setInterval(tick, TICK_MS);
}

function setVisible(visible) {
  if (!win) return;
  if (visible) win.showInactive();
  else win.hide();
  updateTrayMenu();
}

function updateTrayMenu() {
  const visible = win && win.isVisible();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: visible ? '아리 숨기기' : '아리 보이기', click: () => setVisible(!visible) },
    { type: 'separator' },
    { label: '종료', click: () => app.quit() },
  ]));
}

function createTray() {
  const icon = nativeImage
    .createFromPath(path.join(__dirname, '..', 'assets', 'icon.png'))
    .resize({ width: 16, height: 16, quality: 'best' });
  tray = new Tray(icon);
  tray.setToolTip('아리');
  tray.on('double-click', () => setVisible(!win.isVisible()));
  updateTrayMenu();
}

ipcMain.on('set-ignore-mouse', (_e, ignore) => {
  if (win) win.setIgnoreMouseEvents(ignore, { forward: true });
});

ipcMain.on('busy', (_e, ms) => {
  pet.busyUntil = Math.max(pet.busyUntil, Date.now() + ms);
});

ipcMain.on('show-menu', () => {
  const say = (kind) => () => win.webContents.send('say', kind);
  Menu.buildFromTemplate([
    { label: '응원해 줘', click: say('cheer') },
    { label: '웃긴 말 해 줘', click: say('funny') },
    { label: '안부 물어봐', click: say('greet') },
  ]).popup({ window: win });
});

app.on('second-instance', () => setVisible(true));

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('com.ari.desktoppet');
  createWindow();
  createTray();
  screen.on('display-metrics-changed', () => tick());
});

app.on('before-quit', () => clearInterval(timer));
// 창을 닫아도 트레이에 남도록 기본 종료 동작을 막음
app.on('window-all-closed', (e) => e.preventDefault());
