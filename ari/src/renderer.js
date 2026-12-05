const stage = document.getElementById('stage');
const pet = document.getElementById('pet');
const eyes = document.getElementById('eyes');
const pupils = document.querySelectorAll('.pupil');
const mouth = document.getElementById('mouth');
const bubble = document.getElementById('bubble');
const LINES = window.ARI_LINES;

const MOUTH_SMILE = 'M45 63 Q50 68 55 63';
const MOUTH_OPEN = 'M44 62 Q50 72 56 62 Z';

// ---- 눈동자: 마우스가 가까우면 마우스를, 아니면 걷는 방향을 봄 ----
window.ari.onTick(({ dx, dy, watching, walking, dir }) => {
  let lx, ly;
  if (watching) {
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(len / 40, 1) * 3.6;
    lx = (dx / len) * k;
    ly = (dy / len) * k;
  } else {
    lx = walking ? dir * 2.5 : 0;
    ly = 0.5;
  }
  const t = `translate(${lx.toFixed(2)}px, ${ly.toFixed(2)}px)`;
  pupils.forEach((p) => { p.style.transform = t; });
  stage.classList.toggle('walking', walking);
});

// ---- 깜빡임 ----
function scheduleBlink() {
  setTimeout(() => {
    eyes.classList.add('blink');
    setTimeout(() => eyes.classList.remove('blink'), 130);
    scheduleBlink();
  }, 2500 + Math.random() * 3500);
}
scheduleBlink();

// ---- 말하기 ----
const lastPick = {};
function pick(key, list) {
  if (list.length === 1) return list[0];
  let i;
  do { i = Math.floor(Math.random() * list.length); } while (i === lastPick[key]);
  lastPick[key] = i;
  return list[i];
}

function greetLine() {
  const h = new Date().getHours();
  const slot = h >= 5 && h < 11 ? 'morning' : h < 17 && h >= 11 ? 'afternoon' : h < 22 && h >= 17 ? 'evening' : 'night';
  // 절반은 시간대에 맞는 인사, 절반은 일반 안부
  return Math.random() < 0.5 ? pick('greet-' + slot, LINES.greet[slot]) : pick('greet-any', LINES.greet.any);
}

let hideTimer = null;
let mouthTimer = null;
function say(text) {
  const ms = Math.min(6000, 2200 + text.length * 90);
  bubble.textContent = text;
  bubble.classList.add('show');
  window.ari.busy(ms);

  mouth.setAttribute('d', MOUTH_OPEN);
  mouth.setAttribute('fill', '#7a3410');
  clearTimeout(mouthTimer);
  mouthTimer = setTimeout(() => {
    mouth.setAttribute('d', MOUTH_SMILE);
    mouth.setAttribute('fill', 'none');
  }, 700);

  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => bubble.classList.remove('show'), ms);
}

function playAnim(name) {
  stage.classList.remove('jump', 'wiggle');
  void stage.offsetWidth; // 애니메이션을 처음부터 다시 재생하기 위한 리플로우
  stage.classList.add(name);
}
stage.addEventListener('animationend', (e) => {
  if (e.animationName === 'jump' || e.animationName === 'wiggle') stage.classList.remove('jump', 'wiggle');
});

window.ari.onSay((kind) => {
  playAnim('wiggle');
  if (kind === 'cheer') say(pick('cheer', LINES.cheer));
  else if (kind === 'funny') say(pick('funny', LINES.funny));
  else if (kind === 'greet') say(greetLine());
});

// ---- 마우스: 아리 몸 위에서만 클릭을 받음 ----
pet.addEventListener('mouseenter', () => window.ari.setIgnoreMouse(false));
pet.addEventListener('mouseleave', () => window.ari.setIgnoreMouse(true));

pet.addEventListener('click', () => {
  playAnim('jump');
  say(pick('cheer', LINES.cheer));
});

pet.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.ari.showMenu();
});

setTimeout(() => say(LINES.hello), 800);
