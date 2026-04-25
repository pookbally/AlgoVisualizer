const el = {
  bars: document.getElementById('bars'),
  algorithm: document.getElementById('algorithm'),
  size: document.getElementById('size'),
  sizeValue: document.getElementById('size-value'),
  speed: document.getElementById('speed'),
  speedValue: document.getElementById('speed-value'),
  dataset: document.getElementById('dataset'),
  theme: document.getElementById('theme'),
  sound: document.getElementById('sound'),
  shuffle: document.getElementById('shuffle'),
  start: document.getElementById('start'),
  pause: document.getElementById('pause'),
  challenge: document.getElementById('challenge'),
  reset: document.getElementById('reset'),
  score: document.getElementById('score'),
  combo: document.getElementById('combo'),
  level: document.getElementById('level'),
  best: document.getElementById('best-score'),
  streak: document.getElementById('streak'),
  stars: document.getElementById('stars'),
  comparisons: document.getElementById('comparisons'),
  swaps: document.getElementById('swaps'),
  elapsed: document.getElementById('elapsed'),
  mission: document.getElementById('mission'),
  achievements: document.getElementById('achievements'),
  leaderboard: document.getElementById('leaderboard'),
  achievementTemplate: document.getElementById('achievement-template'),
  particleCanvas: document.getElementById('particle-canvas'),
  fxCanvas: document.getElementById('fx-canvas'),
};

const SAVE_KEYS = {
  best: 'algo-arcade-best-v2',
  board: 'algo-arcade-leaderboard-v2',
  streak: 'algo-arcade-streak-v2',
};

const state = {
  array: [],
  running: false,
  paused: false,
  comparisons: 0,
  swaps: 0,
  score: 0,
  combo: 1,
  level: 1,
  stars: 0,
  unlocked: new Set(),
  bestScore: Number(localStorage.getItem(SAVE_KEYS.best) || 0),
  streak: Number(localStorage.getItem(SAVE_KEYS.streak) || 0),
  leaderboard: JSON.parse(localStorage.getItem(SAVE_KEYS.board) || '[]'),
  mission: { name: 'Free Play', maxTime: null, maxWrites: null },
};

const themes = {
  neon: ['#0b1024', '#1c2350', '#59f0ff', '#ff4fd8'],
  sunset: ['#240b36', '#5f1f53', '#ff8f70', '#ffd166'],
  ice: ['#0f202b', '#203a43', '#2c5364', '#89f7fe'],
  forest: ['#071e13', '#0f5132', '#52b788', '#b7e4c7'],
};

let audioContext;

function setTheme(name) {
  const [bg1, bg2, accent, accent2] = themes[name] || themes.neon;
  const root = document.documentElement;
  root.style.setProperty('--bg-1', bg1);
  root.style.setProperty('--bg-2', bg2);
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-2', accent2);
}

function createDataset(size, kind = 'random') {
  if (kind === 'reversed') return Array.from({ length: size }, (_, i) => Math.max(5, 100 - Math.floor((i / size) * 95)));
  if (kind === 'nearly') {
    const sorted = Array.from({ length: size }, (_, i) => 5 + Math.floor((i / size) * 95));
    for (let i = 0; i < Math.floor(size / 6); i += 1) {
      const a = Math.floor(Math.random() * size);
      const b = Math.floor(Math.random() * size);
      [sorted[a], sorted[b]] = [sorted[b], sorted[a]];
    }
    return sorted;
  }
  if (kind === 'few-unique') return Array.from({ length: size }, () => [18, 35, 52, 72, 90][Math.floor(Math.random() * 5)]);
  return Array.from({ length: size }, () => Math.floor(Math.random() * 95) + 5);
}

function renderBars(active = [], swapping = [], sortedUntil = -1) {
  const len = state.array.length || 1;
  const frag = document.createDocumentFragment();

  state.array.forEach((val, i) => {
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.style.height = `${val}%`;
    if (active.includes(i)) bar.classList.add('active');
    if (swapping.includes(i)) bar.classList.add('swap');
    if (sortedUntil === Infinity || i <= sortedUntil) bar.classList.add('sorted');
    bar.style.filter = `hue-rotate(${(i / len) * 55}deg)`;
    frag.appendChild(bar);
  });

  el.bars.replaceChildren(frag);
}

function playTone(freq = 440, ms = 45, type = 'triangle') {
  if (!el.sound.checked) return;
  if (!audioContext) audioContext = new AudioContext();
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.value = 0.015;
  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + ms / 1000);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitIfPaused() {
  while (state.paused && state.running) {
    await sleep(40);
  }
}

async function tickDelay() {
  await waitIfPaused();
  const speed = Number(el.speed.value);
  await sleep(Math.max(5, 210 - speed * 2));
}

function updateStats() {
  el.comparisons.textContent = String(state.comparisons);
  el.swaps.textContent = String(state.swaps);
  el.score.textContent = String(Math.floor(state.score));
  el.combo.textContent = `x${state.combo.toFixed(1)}`;
  el.level.textContent = String(state.level);
  el.best.textContent = String(state.bestScore);
  el.streak.textContent = String(state.streak);
  el.stars.textContent = String(state.stars);
  el.mission.textContent = state.mission.name;
}

function pushLeaderboard(entry) {
  state.leaderboard.push(entry);
  state.leaderboard.sort((a, b) => b.score - a.score);
  state.leaderboard = state.leaderboard.slice(0, 8);
  localStorage.setItem(SAVE_KEYS.board, JSON.stringify(state.leaderboard));
  renderLeaderboard();
}

function renderLeaderboard() {
  if (state.leaderboard.length === 0) {
    const li = document.createElement('li');
    li.innerHTML = '<span>✨</span><div><strong>No runs yet</strong><p>Start sorting to set a score.</p></div>';
    el.leaderboard.replaceChildren(li);
    return;
  }

  const nodes = state.leaderboard.map((row) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>⭐</span><div><strong>${row.score}</strong><p>${row.algorithm} • ${row.time}s • ${row.date}</p></div>`;
    return li;
  });
  el.leaderboard.replaceChildren(...nodes);
}

function addScore(base, idx = 0) {
  state.score += base * state.combo;
  state.combo = Math.min(8, state.combo + 0.05);
  state.level = 1 + Math.floor(state.score / 900);
  if (base > 16) playTone(250 + (idx % 30) * 15, 40, 'sawtooth');
  updateStats();
}

function decayCombo() {
  state.combo = Math.max(1, state.combo - 0.08);
  updateStats();
}

function unlock(title, description) {
  if (state.unlocked.has(title)) return;
  state.unlocked.add(title);

  const node = el.achievementTemplate.content.cloneNode(true);
  node.querySelector('.title').textContent = title;
  node.querySelector('.description').textContent = description;
  const li = node.querySelector('li');
  li.classList.add('achievement-pop');
  el.achievements.prepend(node);
}

function resetRunStats() {
  state.comparisons = 0;
  state.swaps = 0;
  state.score = 0;
  state.combo = 1;
  state.level = 1;
  state.stars = 0;
}

async function animateStep(i, j, swapped = false) {
  await waitIfPaused();
  state.comparisons += 1;
  if (swapped) state.swaps += 1;

  addScore(swapped ? 24 : 10, i + j);
  renderBars([i, j], swapped ? [i, j] : []);
  await tickDelay();
  if (!swapped) decayCombo();
}

async function bubbleSort() {
  const n = state.array.length;
  for (let i = 0; i < n; i += 1) {
    let swapped = false;
    for (let j = 0; j < n - i - 1; j += 1) {
      if (state.array[j] > state.array[j + 1]) {
        [state.array[j], state.array[j + 1]] = [state.array[j + 1], state.array[j]];
        swapped = true;
        await animateStep(j, j + 1, true);
      } else {
        await animateStep(j, j + 1, false);
      }
    }
    renderBars([], [], n - i - 1);
    if (!swapped) break;
  }
}

async function selectionSort() {
  const n = state.array.length;
  for (let i = 0; i < n; i += 1) {
    let min = i;
    for (let j = i + 1; j < n; j += 1) {
      await animateStep(min, j, false);
      if (state.array[j] < state.array[min]) min = j;
    }
    if (min !== i) {
      [state.array[i], state.array[min]] = [state.array[min], state.array[i]];
      await animateStep(i, min, true);
    }
    renderBars([], [], i);
  }
}

async function insertionSort() {
  for (let i = 1; i < state.array.length; i += 1) {
    let j = i;
    while (j > 0) {
      await animateStep(j, j - 1, false);
      if (state.array[j] < state.array[j - 1]) {
        [state.array[j], state.array[j - 1]] = [state.array[j - 1], state.array[j]];
        await animateStep(j, j - 1, true);
      } else {
        break;
      }
      j -= 1;
    }
    renderBars([], [], i);
  }
}

async function mergeRange(start, mid, end) {
  const left = state.array.slice(start, mid + 1);
  const right = state.array.slice(mid + 1, end + 1);
  let i = 0;
  let j = 0;
  let k = start;

  while (i < left.length && j < right.length) {
    await animateStep(start + i, mid + 1 + j, false);
    state.array[k] = left[i] <= right[j] ? left[i++] : right[j++];
    state.swaps += 1;
    renderBars([k], [k]);
    playTone(280 + state.array[k] * 4, 30, 'triangle');
    await tickDelay();
    k += 1;
  }

  while (i < left.length) {
    state.array[k] = left[i++];
    state.swaps += 1;
    renderBars([k], [k]);
    await tickDelay();
    k += 1;
  }

  while (j < right.length) {
    state.array[k] = right[j++];
    state.swaps += 1;
    renderBars([k], [k]);
    await tickDelay();
    k += 1;
  }
}

async function mergeSort(start = 0, end = state.array.length - 1) {
  if (start >= end) return;
  const mid = Math.floor((start + end) / 2);
  await mergeSort(start, mid);
  await mergeSort(mid + 1, end);
  await mergeRange(start, mid, end);
}

async function quickSort(low = 0, high = state.array.length - 1) {
  if (low >= high) return;
  const pivot = state.array[high];
  let i = low - 1;

  for (let j = low; j < high; j += 1) {
    await animateStep(j, high, false);
    if (state.array[j] < pivot) {
      i += 1;
      [state.array[i], state.array[j]] = [state.array[j], state.array[i]];
      await animateStep(i, j, true);
    }
  }

  [state.array[i + 1], state.array[high]] = [state.array[high], state.array[i + 1]];
  await animateStep(i + 1, high, true);

  const p = i + 1;
  renderBars([p], [p]);
  await quickSort(low, p - 1);
  await quickSort(p + 1, high);
}

async function heapify(n, i) {
  let largest = i;
  const left = 2 * i + 1;
  const right = 2 * i + 2;

  if (left < n) {
    await animateStep(i, left, false);
    if (state.array[left] > state.array[largest]) largest = left;
  }
  if (right < n) {
    await animateStep(largest, right, false);
    if (state.array[right] > state.array[largest]) largest = right;
  }

  if (largest !== i) {
    [state.array[i], state.array[largest]] = [state.array[largest], state.array[i]];
    await animateStep(i, largest, true);
    await heapify(n, largest);
  }
}

async function heapSort() {
  const n = state.array.length;
  for (let i = Math.floor(n / 2) - 1; i >= 0; i -= 1) {
    await heapify(n, i);
  }
  for (let i = n - 1; i > 0; i -= 1) {
    [state.array[0], state.array[i]] = [state.array[i], state.array[0]];
    await animateStep(0, i, true);
    renderBars([], [], i);
    await heapify(i, 0);
  }
}

function scoreStars(elapsed) {
  const byTime = elapsed < 8 ? 3 : elapsed < 14 ? 2 : 1;
  const byWrites = state.swaps < state.array.length * 1.1 ? 3 : state.swaps < state.array.length * 1.8 ? 2 : 1;
  state.stars = Math.max(1, Math.round((byTime + byWrites) / 2));
}

function missionTargets() {
  return {
    Free: { name: 'Free Play', maxTime: null, maxWrites: null },
    Blitz: { name: 'Blitz: <12.0s', maxTime: 12, maxWrites: null },
    Careful: { name: 'Careful: low writes', maxTime: null, maxWrites: Math.floor(state.array.length * 1.4) },
  };
}

function pickMission() {
  const modes = Object.values(missionTargets());
  state.mission = modes[Math.floor(Math.random() * modes.length)];
}

function gradeMission(elapsed) {
  const meetsTime = state.mission.maxTime == null || elapsed <= state.mission.maxTime;
  const meetsWrites = state.mission.maxWrites == null || state.swaps <= state.mission.maxWrites;
  if (meetsTime && meetsWrites) {
    state.score += 320;
    state.streak += 1;
    unlock('Mission Complete', `Cleared: ${state.mission.name}.`);
  } else {
    state.streak = 0;
  }
  localStorage.setItem(SAVE_KEYS.streak, String(state.streak));
}

function confettiBurst() {
  const ctx = el.fxCanvas.getContext('2d');
  const w = (el.fxCanvas.width = innerWidth);
  const h = (el.fxCanvas.height = innerHeight);
  const bits = Array.from({ length: 70 }, () => ({
    x: w / 2,
    y: h * 0.2,
    vx: Math.random() * 8 - 4,
    vy: Math.random() * 5 + 1,
    size: Math.random() * 6 + 2,
    hue: Math.random() * 360,
    life: 60 + Math.random() * 30,
  }));

  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    bits.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.13;
      p.life -= 1;
      ctx.fillStyle = `hsla(${p.hue},95%,65%,${Math.max(0, p.life / 90)})`;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    });
    if (bits.some((p) => p.life > 0)) requestAnimationFrame(draw);
  };

  draw();
}

async function runSort() {
  if (state.running) return;
  state.running = true;
  state.paused = false;
  el.pause.textContent = 'Pause';
  resetRunStats();
  pickMission();
  updateStats();

  const started = performance.now();
  const ticker = setInterval(() => {
    el.elapsed.textContent = `${((performance.now() - started) / 1000).toFixed(1)}s`;
  }, 100);

  const algorithm = el.algorithm.value;
  if (algorithm === 'bubble') await bubbleSort();
  if (algorithm === 'selection') await selectionSort();
  if (algorithm === 'insertion') await insertionSort();
  if (algorithm === 'merge') await mergeSort();
  if (algorithm === 'quick') await quickSort();
  if (algorithm === 'heap') await heapSort();

  clearInterval(ticker);
  const elapsed = (performance.now() - started) / 1000;
  el.elapsed.textContent = `${elapsed.toFixed(1)}s`;
  renderBars([], [], Infinity);

  state.score += Math.max(0, 430 - elapsed * 14);
  scoreStars(elapsed);
  gradeMission(elapsed);

  if (elapsed < 10) unlock('Speedrunner', 'Finish any run under 10s.');
  if (state.combo >= 4.5) unlock('Combo Engine', 'Reach x4.5 combo in a run.');
  if (state.stars >= 3) unlock('Triple Star', 'Earn 3 stars on a run.');

  if (state.score > state.bestScore) {
    state.bestScore = Math.floor(state.score);
    localStorage.setItem(SAVE_KEYS.best, String(state.bestScore));
    unlock('New High Score', `New best: ${state.bestScore}.`);
  }

  pushLeaderboard({
    score: Math.floor(state.score),
    algorithm: el.algorithm.options[el.algorithm.selectedIndex].text,
    time: elapsed.toFixed(1),
    date: new Date().toISOString().slice(0, 10),
  });

  confettiBurst();
  playTone(620, 120, 'square');
  updateStats();
  state.running = false;
}

function reshuffle() {
  if (state.running) return;
  state.array = createDataset(Number(el.size.value), el.dataset.value);
  renderBars();
  el.elapsed.textContent = '0.0s';
  pickMission();
  updateStats();
}

function resetSession() {
  if (state.running) return;
  state.unlocked.clear();
  el.achievements.innerHTML = '';
  state.streak = 0;
  localStorage.setItem(SAVE_KEYS.streak, '0');
  unlock('Session Reset', 'Fresh run! Time to rebuild your streak.');
  reshuffle();
}

function dailyChallenge() {
  if (state.running) return;
  const seedString = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  let seed = Number(seedString) % 2147483647;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  state.array = Array.from({ length: 88 }, () => Math.floor(random() * 95) + 5);
  el.algorithm.value = ['bubble', 'selection', 'insertion', 'merge', 'quick', 'heap'][Number(seedString) % 6];
  el.speed.value = '62';
  el.speedValue.textContent = '62';
  state.mission = { name: `Daily ${seedString}`, maxTime: 14, maxWrites: 210 };
  renderBars();
  unlock('Daily Challenger', `Loaded seeded challenge ${seedString}.`);
  updateStats();
}

function setupBackgroundParticles() {
  const ctx = el.particleCanvas.getContext('2d');
  const particles = Array.from({ length: 55 }, () => ({
    x: Math.random() * innerWidth,
    y: Math.random() * innerHeight,
    r: Math.random() * 2.2 + 0.8,
    vx: Math.random() * 0.6 - 0.3,
    vy: Math.random() * 0.6 - 0.3,
  }));

  function resize() {
    el.particleCanvas.width = innerWidth;
    el.particleCanvas.height = innerHeight;
    el.fxCanvas.width = innerWidth;
    el.fxCanvas.height = innerHeight;
  }

  function draw() {
    ctx.clearRect(0, 0, el.particleCanvas.width, el.particleCanvas.height);
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > innerWidth) p.vx *= -1;
      if (p.y < 0 || p.y > innerHeight) p.vy *= -1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120, 225, 255, 0.3)';
      ctx.fill();
    });
    requestAnimationFrame(draw);
  }

  addEventListener('resize', resize);
  resize();
  draw();
}

el.size.addEventListener('input', () => {
  el.sizeValue.textContent = el.size.value;
  reshuffle();
});

el.speed.addEventListener('input', () => {
  el.speedValue.textContent = el.speed.value;
});

el.theme.addEventListener('change', (e) => setTheme(e.target.value));
el.dataset.addEventListener('change', reshuffle);
el.shuffle.addEventListener('click', reshuffle);
el.start.addEventListener('click', runSort);
el.pause.addEventListener('click', () => {
  if (!state.running) return;
  state.paused = !state.paused;
  el.pause.textContent = state.paused ? 'Resume' : 'Pause';
});
el.challenge.addEventListener('click', dailyChallenge);
el.reset.addEventListener('click', resetSession);

function init() {
  setTheme('neon');
  renderLeaderboard();
  reshuffle();
  setupBackgroundParticles();
  updateStats();
  unlock('Welcome to Arcade+', 'Try all datasets and chase 3-star runs.');
}

init();
