const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");

const ui = {
  score: document.querySelector("#score"),
  level: document.querySelector("#level"),
  lives: document.querySelector("#lives"),
  target: document.querySelector("#target"),
  startPanel: document.querySelector("#startPanel"),
  pausePanel: document.querySelector("#pausePanel"),
  startButton: document.querySelector("#startButton"),
  resumeButton: document.querySelector("#resumeButton"),
  pauseButton: document.querySelector("#pauseButton"),
  restartButton: document.querySelector("#restartButton"),
  soundToggle: document.querySelector("#soundToggle"),
  progressLabel: document.querySelector("#progressLabel"),
  progressBar: document.querySelector("#progressBar"),
  toast: document.querySelector("#toast")
};

const colors = [
  ["#ff4f8f", "#ff8fbc"],
  ["#33d6ff", "#8feaff"],
  ["#a8ff5d", "#d7ff9c"],
  ["#b76cff", "#e1bdff"],
  ["#ff7a45", "#ffc062"]
];

let state;
let audioContext;
let lastFrame = 0;
let toastTimer = 0;
let lastPointerHit = 0;

function baseState() {
  return {
    mode: "ready",
    score: 0,
    level: 1,
    lives: 5,
    poppedInLevel: 0,
    combo: 0,
    comboTimer: 0,
    spawnTimer: 0,
    slowTimer: 0,
    balloons: [],
    particles: [],
    misses: []
  };
}

function levelGoal(level) {
  return 10 + level * 2;
}

function levelSpeed(level) {
  return 72 + level * 18;
}

function spawnDelay(level) {
  return Math.max(310, 930 - level * 58);
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.max(320, Math.floor(rect.width * scale));
  canvas.height = Math.max(420, Math.floor(rect.height * scale));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

function width() {
  return canvas.width / (window.devicePixelRatio || 1);
}

function height() {
  return canvas.height / (window.devicePixelRatio || 1);
}

function startGame() {
  state = baseState();
  state.mode = "playing";
  ui.startPanel.classList.remove("show");
  ui.pausePanel.classList.remove("show");
  ui.pauseButton.textContent = "Duraklat";
  showToast("Level 1");
  updateUi();
  lastFrame = performance.now();
  requestAnimationFrame(loop);
}

function pauseGame() {
  if (state.mode === "playing") {
    state.mode = "paused";
    ui.pausePanel.classList.add("show");
    ui.pauseButton.textContent = "Devam";
    return;
  }

  if (state.mode === "paused") {
    state.mode = "playing";
    ui.pausePanel.classList.remove("show");
    ui.pauseButton.textContent = "Duraklat";
    lastFrame = performance.now();
    requestAnimationFrame(loop);
  }
}

function endGame() {
  state.mode = "ended";
  ui.startPanel.querySelector("h2").textContent = "Oyun bitti";
  ui.startPanel.querySelector("p").textContent = `Skorun ${state.score}. Yeniden baslatip daha yukari level dene.`;
  ui.startButton.textContent = "Yeniden Baslat";
  ui.startPanel.classList.add("show");
  playTone(130, 0.22, "sawtooth", 0.06);
}

function nextLevel() {
  state.level += 1;
  state.poppedInLevel = 0;
  state.lives = Math.min(7, state.lives + 1);
  state.balloons = state.balloons.filter((balloon) => balloon.special);
  state.spawnTimer = 0;
  showToast(`Level ${state.level}`);
  playTone(720, 0.16, "triangle", 0.08);
}

function spawnBalloon() {
  const roll = Math.random();
  const special = roll > 0.9 ? "clock" : roll > 0.78 ? "gold" : "";
  const radius = special ? random(24, 32) : random(24, 42);
  const color = special === "gold" ? ["#ffd166", "#fff0a6"] : special === "clock" ? ["#73fbd3", "#c6fff0"] : colors[Math.floor(Math.random() * colors.length)];
  const drift = random(-18, 18);
  const speedBoost = special ? 0.85 : 1;

  state.balloons.push({
    x: random(radius + 14, width() - radius - 14),
    y: height() + radius + random(0, 70),
    radius,
    speed: random(levelSpeed(state.level) * 0.78, levelSpeed(state.level) * 1.22) * speedBoost,
    drift,
    sway: random(0, Math.PI * 2),
    color,
    special,
    pulse: random(0, Math.PI * 2)
  });
}

function popBalloon(balloon, x, y) {
  const bonus = balloon.special === "gold" ? 45 : balloon.special === "clock" ? 18 : 10;
  state.combo = state.comboTimer > 0 ? state.combo + 1 : 1;
  state.comboTimer = 950;
  state.score += bonus + Math.min(60, state.combo * 3) + state.level * 2;
  state.poppedInLevel += balloon.special === "gold" ? 2 : 1;

  if (balloon.special === "clock") {
    state.slowTimer = 3100;
    showToast("Yavaslatma!");
  }

  burst(x, y, balloon.color, balloon.radius);
  playPop(balloon.special);
  state.balloons = state.balloons.filter((item) => item !== balloon);

  if (state.poppedInLevel >= levelGoal(state.level)) {
    nextLevel();
  }
  updateUi();
}

function missBalloon(balloon) {
  if (balloon.special === "gold" || balloon.special === "clock") {
    return;
  }

  state.lives -= 1;
  state.combo = 0;
  state.comboTimer = 0;
  state.misses.push({ x: balloon.x, y: height() - 28, life: 520 });
  playTone(180, 0.08, "square", 0.04);

  if (state.lives <= 0) {
    updateUi();
    endGame();
  }
}

function burst(x, y, color, radius) {
  for (let i = 0; i < 18; i += 1) {
    const angle = (Math.PI * 2 * i) / 18 + random(-0.2, 0.2);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * random(80, 230),
      vy: Math.sin(angle) * random(80, 230),
      life: random(280, 560),
      maxLife: 560,
      size: random(2, Math.max(4, radius / 5)),
      color: color[i % 2]
    });
  }
}

function loop(now) {
  if (state.mode !== "playing") {
    return;
  }

  const dt = Math.min(32, now - lastFrame);
  lastFrame = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function update(dt) {
  const slow = state.slowTimer > 0 ? 0.48 : 1;
  state.spawnTimer -= dt;
  state.comboTimer = Math.max(0, state.comboTimer - dt);
  state.slowTimer = Math.max(0, state.slowTimer - dt);

  if (state.spawnTimer <= 0) {
    spawnBalloon();
    if (state.level > 4 && Math.random() > 0.62) {
      spawnBalloon();
    }
    state.spawnTimer = spawnDelay(state.level) * random(0.78, 1.18);
  }

  for (const balloon of state.balloons) {
    balloon.sway += dt / 520;
    balloon.pulse += dt / 360;
    balloon.y -= balloon.speed * slow * (dt / 1000);
    balloon.x += (balloon.drift + Math.sin(balloon.sway) * 24) * (dt / 1000);
  }

  const escaped = state.balloons.filter((balloon) => balloon.y + balloon.radius < -8);
  for (const balloon of escaped) {
    missBalloon(balloon);
  }
  state.balloons = state.balloons.filter((balloon) => balloon.y + balloon.radius >= -8);

  for (const particle of state.particles) {
    particle.x += particle.vx * (dt / 1000);
    particle.y += particle.vy * (dt / 1000);
    particle.vy += 160 * (dt / 1000);
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);

  for (const miss of state.misses) {
    miss.life -= dt;
  }
  state.misses = state.misses.filter((miss) => miss.life > 0);
}

function draw() {
  const w = width();
  const h = height();
  ctx.clearRect(0, 0, w, h);

  drawStage(w, h);

  for (const balloon of state.balloons) {
    drawBalloon(balloon);
  }

  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const miss of state.misses) {
    ctx.globalAlpha = Math.max(0, miss.life / 520);
    ctx.fillStyle = "#ff6b6b";
    ctx.font = "700 22px Segoe UI, sans-serif";
    ctx.fillText("-1", miss.x - 12, miss.y);
  }
  ctx.globalAlpha = 1;

  if (state.combo > 2 && state.comboTimer > 0) {
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = "800 22px Segoe UI, sans-serif";
    ctx.fillText(`${state.combo}x seri`, 22, 42);
  }
}

function drawStage(w, h) {
  const dangerY = h - 36;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, .18)";
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 14]);
  ctx.beginPath();
  ctx.moveTo(0, dangerY);
  ctx.lineTo(w, dangerY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "rgba(255, 79, 143, .12)";
  ctx.fillRect(0, dangerY, w, 36);

  if (state.slowTimer > 0) {
    ctx.fillStyle = "rgba(115, 251, 211, .08)";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawBalloon(balloon) {
  const pulse = Math.sin(balloon.pulse) * 1.8;
  const r = balloon.radius + pulse;
  const gradient = ctx.createRadialGradient(
    balloon.x - r * 0.3,
    balloon.y - r * 0.4,
    r * 0.12,
    balloon.x,
    balloon.y,
    r
  );
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.18, balloon.color[1]);
  gradient.addColorStop(1, balloon.color[0]);

  ctx.save();
  ctx.shadowColor = balloon.color[0];
  ctx.shadowBlur = balloon.special ? 24 : 14;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(balloon.x, balloon.y, r * 0.86, r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(20, 20, 30, .28)";
  ctx.beginPath();
  ctx.moveTo(balloon.x - 6, balloon.y + r * 0.98);
  ctx.lineTo(balloon.x + 6, balloon.y + r * 0.98);
  ctx.lineTo(balloon.x, balloon.y + r * 1.2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, .38)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(balloon.x, balloon.y + r * 1.18);
  ctx.bezierCurveTo(balloon.x - 7, balloon.y + r * 1.55, balloon.x + 8, balloon.y + r * 1.85, balloon.x, balloon.y + r * 2.1);
  ctx.stroke();

  if (balloon.special) {
    ctx.fillStyle = "rgba(10, 12, 18, .72)";
    ctx.font = "800 18px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(balloon.special === "gold" ? "+" : "T", balloon.x, balloon.y + 1);
  }

  ctx.restore();
}

function hitTest(clientX, clientY) {
  if (state.mode !== "playing") {
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const ordered = [...state.balloons].sort((a, b) => b.y - a.y);

  for (const balloon of ordered) {
    const dx = x - balloon.x;
    const dy = y - balloon.y;
    const hitRadius = balloon.radius * 1.05;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      popBalloon(balloon, x, y);
      return;
    }
  }

  state.combo = 0;
  state.comboTimer = 0;
}

function updateUi() {
  const goal = levelGoal(state.level);
  const progress = Math.min(100, (state.poppedInLevel / goal) * 100);
  ui.score.textContent = state.score;
  ui.level.textContent = state.level;
  ui.lives.textContent = state.lives;
  ui.target.textContent = goal;
  ui.progressLabel.textContent = `${Math.min(state.poppedInLevel, goal)} / ${goal}`;
  ui.progressBar.style.width = `${progress}%`;
}

function showToast(text) {
  ui.toast.textContent = text;
  ui.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 1100);
}

function playPop(special) {
  if (!ui.soundToggle.checked) {
    return;
  }
  playTone(special ? 620 : 420 + Math.random() * 120, 0.07, "triangle", 0.045);
  setTimeout(() => playTone(special === "gold" ? 880 : 760, 0.05, "sine", 0.035), 36);
}

function playTone(frequency, duration, type, volume) {
  if (!ui.soundToggle.checked) {
    return;
  }

  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.value = volume;
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function random(min, max) {
  return min + Math.random() * (max - min);
}

canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  lastPointerHit = performance.now();
  hitTest(event.clientX, event.clientY);
});

canvas.addEventListener("click", (event) => {
  if (performance.now() - lastPointerHit < 260) {
    return;
  }
  hitTest(event.clientX, event.clientY);
});

ui.startButton.addEventListener("click", startGame);
ui.resumeButton.addEventListener("click", pauseGame);
ui.pauseButton.addEventListener("click", pauseGame);
ui.restartButton.addEventListener("click", startGame);

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    if (state.mode === "ready" || state.mode === "ended") {
      startGame();
    } else {
      pauseGame();
    }
  }
});

window.addEventListener("resize", () => {
  resizeCanvas();
  draw();
});

state = baseState();
resizeCanvas();
updateUi();
draw();
