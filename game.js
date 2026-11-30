(() => {
"use strict";

/* =========================================================
   BUBOCHKA V9 — romantic pixel platform adventure
   Canvas renderer, camera, country scenes, input, physics,
   collision resolution, animation, audio and game states.
   ========================================================= */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const GROUND_Y = 443;
const TILE = 48;
const REGION_LENGTH = 2800;
const REGION_COUNT = 3;
const WORLD_WIDTH = REGION_LENGTH * REGION_COUNT;
const GRAVITY = 0.58;
const WALK_SPEED = 3.65;
const JUMP_SPEED = 12.2;
const MAX_FALL = 13;
const PLAYER_W = 48;
const PLAYER_H = 88;

const imageFiles = {
  mariana: "mariana.png",
  marianaJump: "mariana_jump_v7.png",
  arman: "arman.png",
  london: "london_v8.png",
  paris: "paris_v9.png",
  germany_v9: "germany_v9.png",
  germany_v11: "germany_v11.png",
  ukraine_v7: "ukraine_v7.png",
  poland_v9: "poland_v9.png",
  poland_v11: "poland_v11.png"
};

const images = {};
for (const [key, src] of Object.entries(imageFiles)) {
  const image = new Image();
  image.src = src;
  images[key] = image;
}

const ROUTES = {
  mariana: [
    { name: "УКРАИНА 🇺🇦", key: "ukraine_v7", label: "Украина" },
    { name: "ПОЛЬША 🇵🇱", key: "poland_v11", label: "Польша" },
    { name: "ГЕРМАНИЯ 🇩🇪", key: "germany_v11", label: "Германия" }
  ],
  arman: [
    { name: "АНГЛИЯ 🇬🇧", key: "london", label: "Лондон, Англия" },
    { name: "ФРАНЦИЯ 🇫🇷", key: "paris", label: "Париж, Франция" },
    { name: "ГЕРМАНИЯ 🇩🇪", key: "germany_v11", label: "Германия" }
  ]
};

const state = {
  mode: "menu",
  first: null,
  active: null,
  completed: [],
  cameraX: 0,
  score: 0,
  lastTime: 0,
  transitionTimer: 0,
  musicOn: true,
  audio: null,
  songAudio: null,
  musicTimer: null,
  musicStep: 0,
  keys: { left: false, right: false },
  touch: { left: false, right: false },
  player: null,
  solids: [],
  platforms: [],
  pits: [],
  coins: [],
  particles: [],
  levelTime: 0,
  facing: 1
};

function loadImage(key) {
  const image = images[key];
  return image && image.complete && image.naturalWidth > 0 ? image : null;
}

function currentRoute() {
  return ROUTES[state.active];
}

function regionIndex() {
  if (!state.player) return 0;
  return Math.min(2, Math.floor(state.player.x / REGION_LENGTH));
}

function currentRegion() {
  return currentRoute()[regionIndex()];
}

function setOverlay(name) {
  ["menu", "between", "finish", "pause"].forEach(id => {
    $(id).hidden = id !== name;
  });
}

function startGame(character) {
  state.first = character;
  state.active = character;
  state.completed = [];
  state.score = 0;
  startRoute();
}

function startRoute() {
  state.mode = "playing";
  state.cameraX = 0;
  state.keys.left = false;
  state.keys.right = false;
  state.touch.left = false;
  state.touch.right = false;
  state.levelTime = 0;
  stopBackgroundMusic();
  state.player = {
    x: 92,
    y: GROUND_Y - PLAYER_H,
    w: state.active === "mariana" ? 54 : PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
    animationTime: 0,
    invulnerable: 0,
    checkpointX: 92
  };

  buildLevel();
  $("hud").hidden = false;
  $("heroName").textContent = state.active === "mariana" ? "МАРЬЯНА" : "АРМАН";
  setOverlay(null);
  updateHud();
  startBackgroundMusic();
  state.lastTime = 0;
  requestAnimationFrame(frame);
}

/* -------------------- Level construction -------------------- */

function buildLevel() {
  state.solids = [];
  state.platforms = [];
  state.pits = [];
  state.coins = [];
  state.particles = [];

  // Solid objects are intentionally spaced so the player can jump over them.
  for (let region = 0; region < REGION_COUNT; region++) {
    const base = region * REGION_LENGTH;

    for (let i = 0; i < 13; i++) {
      const x = base + 340 + i * 195;
      const pattern = i % 5;

      if (pattern === 0) {
        addSolid(x, GROUND_Y - 42, 48, 42, "brick");
      } else if (pattern === 1) {
        addSolid(x, GROUND_Y - 64, 58, 64, "pipe");
      } else if (pattern === 2) {
        addPlatform(x, GROUND_Y - 116, 122, 18);
      } else if (pattern === 3) {
        addSolid(x, GROUND_Y - 34, 72, 34, "crate");
        addPlatform(x + 95, GROUND_Y - 104, 110, 18);
      } else {
        addSolid(x, GROUND_Y - 48, 48, 48, "brick");
        addSolid(x + 54, GROUND_Y - 48, 48, 48, "brick");
      }
    }

    // Real gaps in the ground: jump across these. They are spaced
    // between obstacle clusters so the route remains fair.
    for (const [offset, gapW] of [[1030, 118], [1980, 148]]) {
      state.pits.push({ x: base + offset, w: gapW, depth: 118, region });
    }

    // Decorative coin arcs and a few easy-to-reach platform trails.
    for (let i = 0; i < 30; i++) {
      const x = base + 190 + i * 88;
      const y = GROUND_Y - 104 - (i % 4) * 24;
      state.coins.push({ x, y, collected: false, phase: i * 0.4 });
    }

    // Optional high route: short floating ledges reward well-timed jumps.
    addPlatform(base + 1540, GROUND_Y - 154, 92, 16);
    addPlatform(base + 1660, GROUND_Y - 190, 92, 16);
    addPlatform(base + 1780, GROUND_Y - 154, 92, 16);

    // One safe checkpoint per country section.
    state.solids.push({
      x: base + REGION_LENGTH - 120,
      y: GROUND_Y - 8,
      w: 8,
      h: 8,
      type: "checkpoint-marker",
      sensor: true
    });
  }

  // The finish is not a wall; it is a trigger at the German flag.
}

function addSolid(x, y, w, h, type) {
  state.solids.push({ x, y, w, h, type, sensor: false });
}

function addPlatform(x, y, w, h) {
  state.platforms.push({ x, y, w, h, type: "platform" });
}

/* -------------------- User input -------------------- */

function leftHeld() {
  return state.keys.left || state.touch.left;
}

function rightHeld() {
  return state.keys.right || state.touch.right;
}

function onKeyDown(event) {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", " "].includes(key)) {
    event.preventDefault();
  }

  if (key === "arrowleft" || key === "a") state.keys.left = true;
  if (key === "arrowright" || key === "d") state.keys.right = true;

  if (key === " " || key === "arrowup" || key === "w") {
    jump();
  }

  if (key === "escape") {
    if (state.mode === "playing") pauseGame();
    else if (state.mode === "paused") resumeGame();
  }
}

function onKeyUp(event) {
  const key = event.key.toLowerCase();
  if (key === "arrowleft" || key === "a") state.keys.left = false;
  if (key === "arrowright" || key === "d") state.keys.right = false;
}

function bindHoldButton(id, direction) {
  const button = $(id);
  const press = event => {
    event.preventDefault();
    button.setPointerCapture?.(event.pointerId);
    state.touch[direction] = true;
  };
  const release = () => {
    state.touch[direction] = false;
  };

  button.addEventListener("pointerdown", press);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
  button.addEventListener("contextmenu", e => e.preventDefault());
}

function bindJumpButton() {
  const button = $("jump");
  button.addEventListener("pointerdown", event => {
    event.preventDefault();
    button.setPointerCapture?.(event.pointerId);
    jump();
  });
}

function jump() {
  if (state.mode === "finish") {
    if (!state.finaleJumpVelocity || state.finaleOnGround) {
      state.finaleJumpVelocity = -12.5;
      state.finaleOnGround = false;
      playJumpSound();
    }
    return;
  }
  if (state.mode !== "playing" || !state.player) return;
  const player = state.player;
  if (player.grounded) {
    player.vy = -JUMP_SPEED;
    player.grounded = false;
    spawnDust(player.x + player.w / 2, player.y + player.h);
    playJumpSound();
  }
}

/* -------------------- Physics and collisions -------------------- */

function overlaps(a, b) {
  return a.x < b.x + b.w &&
         a.x + a.w > b.x &&
         a.y < b.y + b.h &&
         a.y + a.h > b.y;
}

function nearbySolids(player) {
  const minX = player.x - 100;
  const maxX = player.x + player.w + 100;
  return state.solids.filter(item =>
    !item.sensor && item.x + item.w >= minX && item.x <= maxX
  );
}

function movePlayerHorizontally(player, dt) {
  const direction = (rightHeld() ? 1 : 0) - (leftHeld() ? 1 : 0);
  player.vx = direction * WALK_SPEED;

  if (direction !== 0) {
    player.facing = direction;
    player.animationTime += dt;
  } else {
    player.animationTime = 0;
  }

  player.x += player.vx * dt;
  player.x = Math.max(0, Math.min(WORLD_WIDTH - player.w - 30, player.x));

  // Side collision: crates, pipes and brick walls really block the character.
  for (const obstacle of nearbySolids(player)) {
    if (!overlaps(player, obstacle)) continue;

    if (direction > 0) {
      player.x = obstacle.x - player.w;
    } else if (direction < 0) {
      player.x = obstacle.x + obstacle.w;
    }
    player.vx = 0;
  }
}

function movePlayerVertically(player, dt) {
  const previousBottom = player.y + player.h;
  const previousTop = player.y;
  player.vy = Math.min(player.vy + GRAVITY * dt, MAX_FALL);
  player.y += player.vy * dt;
  player.grounded = false;

  // The ground is absent over a pit, so the character must jump across.
  const footCenter = player.x + player.w * 0.5;
  const overPit = state.pits.some(pit =>
    footCenter > pit.x + 3 && footCenter < pit.x + pit.w - 3
  );
  if (!overPit && player.y + player.h >= GROUND_Y && previousBottom <= GROUND_Y + 16) {
    player.y = GROUND_Y - player.h;
    player.vy = 0;
    player.grounded = true;
  }

  // Platforms and solid blocks can be landed on from above.
  const landingSurfaces = [
    ...nearbySolids(player),
    ...state.platforms.filter(p =>
      p.x + p.w > player.x - 80 && p.x < player.x + player.w + 80
    )
  ];

  for (const surface of landingSurfaces) {
    const horizontal = player.x + player.w > surface.x &&
                       player.x < surface.x + surface.w;
    const crossedTop = previousBottom <= surface.y + 12 &&
                       player.y + player.h >= surface.y;

    if (horizontal && crossedTop && player.vy >= 0) {
      player.y = surface.y - player.h;
      player.vy = 0;
      player.grounded = true;
    }

    // Head bumps: underside of platforms/blocks stops upward movement.
    const hitUnderside = horizontal &&
      previousTop >= surface.y + surface.h - 8 &&
      player.y <= surface.y + surface.h &&
      player.vy < 0;

    if (hitUnderside) {
      player.y = surface.y + surface.h;
      player.vy = 0;
    }
  }

  // If a player walks off an edge, gravity takes over naturally.
  if (player.y > HEIGHT + 180) {
    respawnPlayer();
  }
}

function respawnPlayer() {
  const player = state.player;
  player.x = player.checkpointX;
  player.y = GROUND_Y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.grounded = true;
  player.invulnerable = 45;
  state.cameraX = Math.max(0, player.x - 280);
}

function updateCheckpoints() {
  const player = state.player;
  const nextCheckpoint = Math.floor(player.x / REGION_LENGTH) * REGION_LENGTH + 120;
  if (nextCheckpoint > player.checkpointX &&
      nextCheckpoint < WORLD_WIDTH - 200) {
    player.checkpointX = nextCheckpoint;
  }
}

function collectCoins() {
  const player = state.player;
  for (const coin of state.coins) {
    if (coin.collected) continue;
    const dx = (player.x + player.w / 2) - coin.x;
    const dy = (player.y + player.h / 2) - coin.y;
    if (Math.abs(dx) < 28 && Math.abs(dy) < 46) {
      coin.collected = true;
      state.score += 1;
      spawnSparkles(coin.x, coin.y);
      playHeartSound();
    }
  }
}

function updatePlayer(dt) {
  const player = state.player;
  if (!player) return;

  movePlayerHorizontally(player, dt);
  movePlayerVertically(player, dt);

  if (player.invulnerable > 0) player.invulnerable--;
  updateCheckpoints();
  collectCoins();

  // The German flag is the end trigger for each complete route.
  if (player.x >= WORLD_WIDTH - 230) {
    completeRoute();
  }
}

function updateCamera() {
  const player = state.player;
  const target = player.x - 300;
  state.cameraX += (target - state.cameraX) * 0.12;
  state.cameraX = Math.max(0, Math.min(WORLD_WIDTH - WIDTH, state.cameraX));
}

/* -------------------- Background rendering -------------------- */

function drawFallbackSky(region) {
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, "#58aee8");
  gradient.addColorStop(0.72, "#d6eff4");
  gradient.addColorStop(1, "#76b85b");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "#fff";
  for (let i = 0; i < 6; i++) {
    const x = (i * 190 - state.cameraX * 0.18) % 1200;
    ctx.fillRect(x, 65 + (i % 3) * 32, 70, 15);
    ctx.fillRect(x + 18, 52 + (i % 3) * 32, 38, 16);
  }

  drawFallbackLandmark(region);
}

function drawFallbackLandmark(region) {
  const key = region.key;
  const shift = (state.cameraX * 0.35) % 300;
  for (let i = -1; i < 5; i++) {
    const x = i * 300 - shift + 80;
    ctx.fillStyle = "#d7c5a3";
    ctx.fillRect(x, 290, 120, 145);
    ctx.fillStyle = "#704d3d";
    ctx.beginPath();
    ctx.moveTo(x - 10, 290);
    ctx.lineTo(x + 60, 235);
    ctx.lineTo(x + 130, 290);
    ctx.fill();

    if (key === "london") {
      ctx.fillStyle = "#b99a63";
      ctx.fillRect(x + 142, 225, 28, 210);
      ctx.fillStyle = "#50463c";
      ctx.beginPath();
      ctx.moveTo(x + 140, 225);
      ctx.lineTo(x + 156, 185);
      ctx.lineTo(x + 172, 225);
      ctx.fill();
    } else if (key === "paris") {
      ctx.fillStyle = "#5d626b";
      ctx.beginPath();
      ctx.moveTo(x + 155, 250);
      ctx.lineTo(x + 132, 435);
      ctx.lineTo(x + 180, 435);
      ctx.fill();
    } else if (key === "ukraine") {
      ctx.fillStyle = "#e9c53e";
      ctx.beginPath();
      ctx.arc(x + 155, 260, 18, 0, Math.PI * 2);
      ctx.fill();
    } else if (key === "germany") {
      ctx.fillStyle = "#6a5444";
      ctx.fillRect(x + 145, 245, 35, 190);
    }
  }
}

function drawCountryBackground() {
  const index = regionIndex();
  const route = currentRoute();
  const regionStart = index * REGION_LENGTH;
  const camera = state.cameraX;

  // Country images are placed edge-to-edge in world space. No dissolve,
  // alpha fade or temporary disappearance: the player simply walks from
  // one panorama into the next, like adjoining levels in a classic platformer.
  const first = Math.max(0, index - 1);
  const last = Math.min(route.length - 1, index + 1);
  for (let i = first; i <= last; i++) {
    const img = loadImage(route[i].key);
    if (!img) continue;
    const worldX = i * REGION_LENGTH;
    const screenX = worldX - camera;
    if (screenX > WIDTH || screenX + REGION_LENGTH < 0) continue;
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight,
                  screenX, 0, REGION_LENGTH, HEIGHT);
  }
}

/* -------------------- World and object drawing -------------------- */

function drawAmbientDetails(time) {
  // Small parallax glints, drifting leaves and distant birds add life without
  // introducing costly per-frame image filters.
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const x = ((i * 137 - state.cameraX * 0.22 + time * 0.012) % (WIDTH + 60) + WIDTH + 60) % (WIDTH + 60) - 30;
    const y = 72 + (i * 47) % 205 + Math.sin(time * 0.0015 + i) * 5;
    ctx.globalAlpha = 0.25 + (i % 3) * 0.12;
    ctx.fillStyle = i % 2 ? "#fff5c4" : "#ffffff";
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.restore();
}

function drawGround() {
  const left = state.cameraX;
  const right = state.cameraX + WIDTH;
  const visiblePits = state.pits
    .filter(p => p.x + p.w > left && p.x < right)
    .sort((a,b) => a.x - b.x);

  let cursor = left;
  for (const pit of visiblePits) {
    const a = Math.max(cursor, pit.x);
    const b = Math.min(right, pit.x + pit.w);
    if (a > cursor) drawGroundSegment(cursor, a);
    cursor = Math.max(cursor, b);
  }
  if (cursor < right) drawGroundSegment(cursor, right);
}

function drawGroundSegment(worldA, worldB) {
  const x = worldA - state.cameraX;
  const w = worldB - worldA;
  ctx.fillStyle = "#59a34d";
  ctx.fillRect(x, GROUND_Y, w, HEIGHT - GROUND_Y);
  ctx.fillStyle = "#a6d96c";
  ctx.fillRect(x, GROUND_Y, w, 9);
  ctx.fillStyle = "#94613e";
  ctx.fillRect(x, GROUND_Y + 16, w, HEIGHT - GROUND_Y - 16);

  const start = Math.floor(worldA / TILE) * TILE;
  for (let worldX = start; worldX < worldB; worldX += TILE) {
    const sx = worldX - state.cameraX;
    ctx.fillStyle = "#b77a4c";
    ctx.fillRect(sx + 7, GROUND_Y + 28, 10, 6);
    ctx.fillRect(sx + 25, GROUND_Y + 55, 8, 6);
    ctx.fillStyle = "#5b9c4b";
    ctx.fillRect(sx + 18, GROUND_Y + 78, 9, 6);
  }
}

function drawPits() {
  for (const pit of state.pits) {
    const x = Math.round(pit.x - state.cameraX);
    if (x + pit.w < -20 || x > WIDTH + 20) continue;
    ctx.fillStyle = "#182b35";
    ctx.fillRect(x, GROUND_Y, pit.w, HEIGHT - GROUND_Y);
    ctx.fillStyle = "#493b35";
    ctx.fillRect(x, GROUND_Y + 8, pit.w, 12);
    ctx.fillStyle = "#76513b";
    for (let yy = GROUND_Y + 24; yy < HEIGHT; yy += 26) {
      ctx.fillRect(x + 7, yy, 18, 7);
      ctx.fillRect(x + pit.w - 26, yy + 10, 17, 6);
    }
    ctx.fillStyle = "#263b43";
    ctx.fillRect(x + 5, GROUND_Y + 4, pit.w - 10, 5);
    ctx.fillStyle = "#f0d18b";
    ctx.font = "bold 12px system-ui";
    ctx.fillText("ПРЫЖОК!", x + pit.w / 2 - 19, GROUND_Y + 48);
  }
}

function drawBrick(item) {
  const x = Math.round(item.x - state.cameraX);
  if (x < -100 || x > WIDTH + 100) return;

  if (item.type === "pipe") {
    ctx.fillStyle = "#197c42";
    ctx.fillRect(x + 7, item.y + 13, item.w - 14, item.h - 13);
    ctx.fillStyle = "#35ae58";
    ctx.fillRect(x, item.y, item.w, 17);
    ctx.fillStyle = "#67d46d";
    ctx.fillRect(x + 5, item.y + 3, item.w - 10, 5);
    ctx.fillStyle = "#145c37";
    ctx.fillRect(x + item.w - 12, item.y + 18, 5, item.h - 18);
    return;
  }

  if (item.type === "crate") {
    ctx.fillStyle = "#a86b3d";
    ctx.fillRect(x, item.y, item.w, item.h);
    ctx.strokeStyle = "#68432d";
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 3, item.y + 3, item.w - 6, item.h - 6);
    ctx.beginPath();
    ctx.moveTo(x + 5, item.y + 5);
    ctx.lineTo(x + item.w - 5, item.y + item.h - 5);
    ctx.moveTo(x + item.w - 5, item.y + 5);
    ctx.lineTo(x + 5, item.y + item.h - 5);
    ctx.stroke();
    return;
  }

  ctx.fillStyle = "#b96f43";
  ctx.fillRect(x, item.y, item.w, item.h);
  ctx.fillStyle = "#e49b64";
  ctx.fillRect(x, item.y, item.w, 6);
  ctx.strokeStyle = "#70452f";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, item.y + 1, item.w - 2, item.h - 2);
  ctx.beginPath();
  ctx.moveTo(x + item.w / 2, item.y);
  ctx.lineTo(x + item.w / 2, item.y + item.h);
  ctx.stroke();
}

function drawPlatforms() {
  for (const item of state.platforms) {
    const x = Math.round(item.x - state.cameraX);
    if (x < -150 || x > WIDTH + 100) continue;

    ctx.fillStyle = "#9e6038";
    ctx.fillRect(x, item.y, item.w, item.h);
    ctx.fillStyle = "#e6a56b";
    ctx.fillRect(x, item.y, item.w, 6);
    ctx.fillStyle = "#6d452f";
    for (let stripe = 16; stripe < item.w; stripe += 30) {
      ctx.fillRect(x + stripe, item.y + 7, 3, 7);
    }
  }
}

function drawCoins(time) {
  for (const coin of state.coins) {
    if (coin.collected) continue;
    const x = coin.x - state.cameraX;
    if (x < -30 || x > WIDTH + 30) continue;

    const bob = Math.sin(time * 0.004 + coin.phase) * 4;
    const pulse = 1 + Math.sin(time * 0.006 + coin.phase) * 0.08;
    const y = coin.y + bob;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    // Soft halo behind the collectible.
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#ff5b9b";
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Crisp pixel-heart silhouette.
    ctx.fillStyle = "#e91e63";
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(-13, 1);
    ctx.lineTo(-14, -6);
    ctx.lineTo(-9, -12);
    ctx.lineTo(-3, -12);
    ctx.lineTo(0, -7);
    ctx.lineTo(3, -12);
    ctx.lineTo(9, -12);
    ctx.lineTo(14, -6);
    ctx.lineTo(13, 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#8d1746";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffb3d0";
    ctx.fillRect(-8, -8, 4, 4);
    ctx.fillRect(-3, -11, 3, 3);
    ctx.restore();
  }
}

/* -------------------- Character rendering and animation -------------------- */

function drawCharacter(time) {
  const player = state.player;
  const image = (state.active === "mariana" && !player.grounded)
    ? (loadImage("marianaJump") || loadImage("mariana"))
    : loadImage(state.active);
  const screenX = Math.round(player.x - state.cameraX);
  const moving = Math.abs(player.vx) > 0.1;
  const airborne = !player.grounded;

  let bob = 0;
  let squashX = 1;
  let squashY = 1;
  let lean = 0;

  if (airborne) {
    // A clear jump pose: slight stretch on ascent and squash near landing.
    const jumpPhase = Math.min(1, Math.abs(player.vy) / JUMP_SPEED);
    squashX = 1 - jumpPhase * 0.055;
    squashY = 1 + jumpPhase * 0.075;
    lean = player.facing * 0.035;
  } else if (moving) {
    // Two-step walk rhythm, keeping the supplied pixel-art character.
    const cycle = Math.sin(player.animationTime * 0.34);
    bob = Math.abs(cycle) * (state.active === "mariana" ? 4 : 3);
    lean = cycle * (state.active === "mariana" ? 0.035 : 0.025) * player.facing;
    squashX = 1 + Math.abs(cycle) * 0.018;
    squashY = 1 - Math.abs(cycle) * 0.018;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(screenX + player.w / 2, player.y + player.h);
  const spriteDirection = state.active === "mariana" && airborne
    ? player.facing
    : (state.active === "mariana" ? -player.facing : player.facing);
  ctx.scale(spriteDirection * squashX, squashY);
  ctx.rotate(lean);
  if (player.invulnerable > 0 && Math.floor(player.invulnerable / 5) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  if (image) {
    // Character PNGs have transparent backgrounds; flip for left/right movement.
    ctx.drawImage(image, -player.w / 2, -player.h - bob, player.w, player.h);
  } else {
    drawFallbackCharacter(-player.w / 2, -player.h - bob, player.w, player.h);
  }
  ctx.restore();

  // Small ground shadow helps communicate jumping height.
  if (airborne) {
    const shadowY = GROUND_Y - 3;
    const distance = Math.min(1, (GROUND_Y - (player.y + player.h)) / 170);
    ctx.globalAlpha = 0.22 * (1 - distance * 0.6);
    ctx.fillStyle = "#172b20";
    ctx.beginPath();
    ctx.ellipse(screenX + player.w / 2, shadowY, 24 - distance * 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawFallbackCharacter(x, y, w, h) {
  ctx.fillStyle = state.active === "mariana" ? "#5c3524" : "#151515";
  ctx.fillRect(x + 10, y + 2, w - 20, 25);
  ctx.fillStyle = "#f1c58d";
  ctx.fillRect(x + 13, y + 12, w - 26, 24);
  ctx.fillStyle = "#111";
  ctx.fillRect(x + 20, y + 23, 4, 4);
  ctx.fillRect(x + 31, y + 23, 4, 4);
  ctx.fillStyle = "#171717";
  ctx.fillRect(x + 8, y + 39, w - 16, 28);
  ctx.fillStyle = state.active === "mariana" ? "#344f76" : "#343434";
  ctx.fillRect(x + 10, y + 65, w - 20, 14);
  ctx.fillStyle = "#111";
  ctx.fillRect(x + 10, y + 78, 12, 10);
  ctx.fillRect(x + 27, y + 78, 12, 10);
}

function drawFlag() {
  const flagX = WORLD_WIDTH - 180 - state.cameraX;
  if (flagX < -120 || flagX > WIDTH + 120) return;

  ctx.fillStyle = "#eee";
  ctx.fillRect(flagX, GROUND_Y - 190, 7, 190);
  ctx.fillStyle = "#151515";
  ctx.fillRect(flagX + 7, GROUND_Y - 188, 95, 22);
  ctx.fillStyle = "#d52c32";
  ctx.fillRect(flagX + 7, GROUND_Y - 166, 95, 22);
  ctx.fillStyle = "#f2ca42";
  ctx.fillRect(flagX + 7, GROUND_Y - 144, 95, 22);
  ctx.fillStyle = "#fff";
  ctx.fillRect(flagX - 7, GROUND_Y - 5, 21, 5);
}

function drawParticles() {
  for (const particle of state.particles) {
    const x = particle.x - state.cameraX;
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.fillRect(x, particle.y, particle.size, particle.size);
  }
  ctx.globalAlpha = 1;
}

/* -------------------- Particles and effects -------------------- */

function spawnDust(x, y) {
  for (let i = 0; i < 5; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 22,
      y: y - Math.random() * 5,
      vx: (Math.random() - 0.5) * 1.8,
      vy: -Math.random() * 1.2,
      life: 18,
      maxLife: 18,
      size: 4,
      color: "#e8dfc0"
    });
  }
}

function spawnSparkles(x, y) {
  for (let i = 0; i < 7; i++) {
    state.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 4,
      vy: (Math.random() - 0.5) * 4,
      life: 24,
      maxLife: 24,
      size: 4,
      color: i % 2 ? "#fff1f7" : "#ff5d9e"
    });
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 0.12 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter(p => p.life > 0);
}

/* -------------------- HUD and game progression -------------------- */

function updateHud() {
  if (!state.player) return;
  $("country").textContent = currentRegion().name;
  $("hearts").textContent = "♥ " + state.score;
  $("progress").textContent =
    Math.min(100, Math.floor(state.player.x / WORLD_WIDTH * 100)) + "%";
}

function completeRoute() {
  if (state.mode !== "playing") return;
  state.mode = "between";
  state.completed.push(state.active);
  $("hud").hidden = true;

  const name = state.active === "mariana" ? "Марьяна" : "Арман";
  $("betweenTitle").textContent = name + " добралась до Германии! ❤️";
  $("betweenText").textContent = state.completed.length === 1
    ? "Сейчас автоматически начнётся второе путешествие… ❤️"
    : "Оба путешествия завершены. Встречаемся! ❤️";

  setOverlay(null);
  state.transitionTimer = 0;
  if (state.completed.length === 1) {
    // Earlier choice: automatic hand-off to the second traveller.
    window.setTimeout(() => {
      if (state.mode === "between" && state.completed.length === 1) {
        beginSecondJourney();
      }
    }, 2600);
  } else {
    window.setTimeout(() => {
      if (state.mode === "between" && state.completed.length === 2) {
        showFinale();
      }
    }, 2600);
  }
}

function beginSecondJourney() {
  if (state.completed.length !== 1) return;
  state.active = state.first === "mariana" ? "arman" : "mariana";
  startRoute();
}

function playFinaleTheme() {
  stopBackgroundMusic();
  if (!state.musicOn) return;
  const audio = audioContext();
  if (!audio) return;
  const phrase = [523,659,784,1046,988,784,880,1046,784,659,587,523];
  let index = 0;
  const tick = () => {
    if (!state.musicOn || state.mode !== "finish") {
      if (state.finaleMusicTimer) window.clearInterval(state.finaleMusicTimer);
      state.finaleMusicTimer = null;
      return;
    }
    const f = phrase[index % phrase.length];
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.018, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    osc.connect(gain); gain.connect(audio.destination);
    osc.start(now); osc.stop(now + 0.5);
    if (index % 3 === 0) {
      const pad = audio.createOscillator();
      const pg = audio.createGain();
      pad.type = "triangle";
      pad.frequency.value = f / 2;
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(0.005, now + 0.1);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      pad.connect(pg); pg.connect(audio.destination);
      pad.start(now); pad.stop(now + 0.7);
    }
    index++;
  };
  tick();
  state.finaleMusicTimer = window.setInterval(tick, 430);
}

function showFinale() {
  state.mode = "finish";
  $("hud").hidden = true;
  setOverlay("finish");
  $("finishTitle").textContent = "Наконец-то вместе! ❤️";
  $("finishText").textContent = "Нажмите ПРОБЕЛ или кнопку «ПРЫЖОК», чтобы прыгать вместе.";
  $("again").textContent = "Сыграть ещё раз";
  state.finaleStartedAt = performance.now();
  state.finaleJumpVelocity = 0;
  state.finaleJumpOffset = 0;
  state.finaleOnGround = true;
  playFinaleTheme();
  requestAnimationFrame(drawFinaleAnimation);
}

function drawFinaleAnimation(timestamp) {
  if (state.mode !== "finish") return;
  const elapsed = timestamp - state.finaleStartedAt;
  drawFinaleScene(elapsed);
  // Третий уровень: пара остаётся связанной и прыгает одновременно.
  if (state.finaleJumpVelocity || !state.finaleOnGround) {
    state.finaleJumpVelocity += 0.58;
    state.finaleJumpOffset += state.finaleJumpVelocity;
    if (state.finaleJumpOffset >= 0) {
      state.finaleJumpOffset = 0;
      state.finaleJumpVelocity = 0;
      state.finaleOnGround = true;
    }
  }
  requestAnimationFrame(drawFinaleAnimation);
}

function drawFinaleScene(elapsed = 6500) {
  const t = Math.min(1, elapsed / 2200);
  const hugT = Math.max(0, Math.min(1, (elapsed - 2200) / 1700));
  const settled = Math.max(0, elapsed - 3900);

  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, "#72bfe9");
  gradient.addColorStop(0.72, "#d9f0e6");
  gradient.addColorStop(1, "#f8e7d7");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Warm evening sun and soft clouds.
  ctx.fillStyle = "rgba(255,244,205,.7)";
  ctx.beginPath(); ctx.arc(830, 90, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.65)";
  for (const [x,y,r] of [[150,95,24],[185,88,30],[220,98,22],[690,145,18],[718,139,24]]) {
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }

  // German countryside park with a cobblestone path.
  ctx.fillStyle = "#7fb86d";
  ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);
  ctx.fillStyle = "#b7d69a";
  ctx.fillRect(0, GROUND_Y, WIDTH, 12);
  ctx.fillStyle = "#c6ad8b";
  ctx.beginPath();
  ctx.moveTo(300, HEIGHT); ctx.lineTo(410, GROUND_Y+12);
  ctx.lineTo(610, GROUND_Y+12); ctx.lineTo(730, HEIGHT); ctx.fill();

  // Distant Berlin skyline and Brandenburg Gate.
  ctx.fillStyle = "#a6b8a4";
  for (let i=0;i<12;i++) {
    const x=35+i*82, h=45+(i%4)*17;
    ctx.fillRect(x, GROUND_Y-h, 42, h);
    ctx.fillStyle="#dce6d5";
    for(let yy=GROUND_Y-h+9;yy<GROUND_Y-6;yy+=13) ctx.fillRect(x+8,yy,5,5);
    ctx.fillStyle="#a6b8a4";
  }
  ctx.fillStyle = "#e5d2ae";
  ctx.fillRect(750, 270, 110, 173);
  ctx.fillRect(740, 258, 130, 15);
  for (let x=762;x<850;x+=25) {
    ctx.fillStyle="#9b896f"; ctx.fillRect(x,290,10,153);
  }
  ctx.fillStyle="#c2ad88"; ctx.fillRect(730,250,150,10);
  ctx.fillStyle="#566d5a"; ctx.fillRect(795,230,18,20);
  ctx.fillStyle="#252525"; ctx.fillRect(795,235,44,9);
  ctx.fillStyle="#d52c32"; ctx.fillRect(795,244,44,9);
  ctx.fillStyle="#f2ca42"; ctx.fillRect(795,253,44,9);

  // German flag at the reunion point.
  ctx.fillStyle="#eee"; ctx.fillRect(490,150,6,295);
  ctx.fillStyle="#171717"; ctx.fillRect(496,160,105,23);
  ctx.fillStyle="#d52c32"; ctx.fillRect(496,183,105,23);
  ctx.fillStyle="#f2ca42"; ctx.fillRect(496,206,105,23);

  // A few flowers along the path.
  for(let i=0;i<28;i++){
    const x=(i*73+21)%WIDTH, y=GROUND_Y+20+(i%3)*22;
    ctx.fillStyle="#3f8c4e"; ctx.fillRect(x,y,2,9);
    ctx.fillStyle=i%2?"#fff0f5":"#ffd86b";
    ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();
  }

  const mariana = loadImage("mariana");
  const arman = loadImage("arman");
  // Оба героя одновременно подходят навстречу друг другу с разных сторон.
  const approach = 1 - Math.pow(1-t, 2);
  const center = 490;
  const jumpY = state.finaleJumpOffset || 0;
  const bob = elapsed < 2300 ? Math.abs(Math.sin(elapsed/105))*3 : 0;
  const marianaX = 350 + (center-78-350)*approach;
  const armanX = 610 + (center+12-610)*approach;

  if (mariana) {
    ctx.save();
    ctx.translate(marianaX+34, GROUND_Y-bob+jumpY);
    ctx.drawImage(mariana,-34,-130,68,130);
    ctx.restore();
  }
  if (arman) {
    ctx.save();
    ctx.translate(armanX+34, GROUND_Y-bob+jumpY);
    ctx.drawImage(arman,-34,-130,68,130);
    ctx.restore();
  }
  // Связанные руки — они остаются рядом и подпрыгивают как одна команда.
  if (elapsed > 1900) {
    ctx.strokeStyle="#f0c69d"; ctx.lineWidth=8; ctx.lineCap="round";
    ctx.beginPath();
    ctx.moveTo(marianaX+53,GROUND_Y-76+jumpY);
    ctx.quadraticCurveTo(center,GROUND_Y-91+jumpY,armanX+12,GROUND_Y-76+jumpY);
    ctx.stroke();
  }
  // Большое сердце над парой.
  if (elapsed > 1900) {
    const pulse = 1 + Math.sin(elapsed/230)*0.09;
    ctx.save();
    ctx.translate(center, GROUND_Y-190+jumpY);
    ctx.scale(pulse,pulse);
    ctx.textAlign="center";
    ctx.font="bold 62px serif";
    ctx.fillStyle="#ff477e";
    ctx.shadowColor="rgba(255,55,115,.35)";
    ctx.shadowBlur=16;
    ctx.fillText("♥",0,0);
    ctx.restore();
  }

  // Floating hearts rise gently after they meet.
  if (elapsed > 2200) {
    for(let i=0;i<7;i++){
      const phase=(settled/600+i*0.9)%(Math.PI*2);
      const x=center+Math.sin(phase)*((i%3)*13+18);
      const y=GROUND_Y-150-((settled/28+i*31)%90);
      ctx.font=`${18+(i%3)*5}px serif`;
      ctx.globalAlpha=0.55+0.35*Math.sin(phase);
      ctx.fillText("♥",x,y);
    }
    ctx.globalAlpha=1;
  }

  ctx.textAlign="center";
  ctx.fillStyle="#fff";
  ctx.font="bold 29px system-ui";
  ctx.shadowColor="rgba(35,55,70,.45)";
  ctx.shadowBlur=5;
  ctx.fillText("ВМЕСТЕ ДОМА ❤️", WIDTH/2, 76);
  ctx.shadowBlur=0;
  ctx.font="16px system-ui";
  ctx.fillStyle="#304b42";
  ctx.fillText(elapsed<2200?"Две дороги. Одна встреча.":"Теперь мы вместе. ❤️",WIDTH/2,104);
  ctx.textAlign="left";
}

/* -------------------- Audio -------------------- */

function startBackgroundMusic() {
  if (!state.musicOn || state.musicTimer) return;
  const audio = audioContext();
  if (!audio) return;

  // У Марианы — нежная высокая мелодия, у Армана — более ритмичная низкая.
  const tracks = {
    mariana: {
      melody: [784,0,880,988,0,880,784,659, 698,0,784,880,988,0,880,784,
        659,0,698,784,0,880,784,698, 587,0,659,698,784,0,659,587,
        784,880,0,988,1047,0,988,880, 784,0,698,784,0,659,587,0],
      chords: [[196,247,294],[175,220,262],[147,196,247],[165,220,262]],
      tempo: 285
    },
    arman: {
      melody: [392,392,0,523,392,0,587,523, 392,0,330,392,440,0,523,440,
        349,349,0,440,349,0,523,440, 392,0,330,392,494,0,440,392,
        523,0,587,659,0,587,523,440, 392,0,440,523,0,392,330,0],
      chords: [[98,147,196],[110,165,220],[87,131,175],[98,147,196]],
      tempo: 230
    }
  };
  const track = tracks[state.active] || tracks.mariana;
  state.musicStep = 0;

  const note = (frequency, duration, volume, wave = "triangle") => {
    if (!frequency) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    osc.type = wave;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain); gain.connect(audio.destination);
    osc.start(now); osc.stop(now + duration + 0.03);
  };

  const tick = () => {
    if (!state.musicOn || state.mode !== "playing") return;
    const step = state.musicStep % track.melody.length;
    note(track.melody[step], 0.28, step % 8 === 0 ? 0.012 : 0.008, "triangle");
    if (step % 8 === 0) {
      const chord = track.chords[Math.floor(step / 8) % track.chords.length];
      chord.forEach((f, n) => note(f, 0.82, n === 0 ? 0.006 : 0.0038, "sine"));
    }
    if (step % 4 === 2 && track.melody[step]) note(track.melody[step] * 2, 0.1, 0.0025, "sine");
    state.musicStep++;
  };
  tick();
  state.musicTimer = window.setInterval(tick, track.tempo);
}

function stopBackgroundMusic() {
  if (state.finaleMusicTimer) {
    window.clearInterval(state.finaleMusicTimer);
    state.finaleMusicTimer = null;
  }
  if (state.musicTimer) {
    window.clearInterval(state.musicTimer);
    state.musicTimer = null;
  }
  if (state.songAudio && !state.songAudio.paused) state.songAudio.pause();
}

function audioContext() {
  try {
    if (!state.audio) {
      state.audio = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (state.audio.state === "suspended") state.audio.resume();
    return state.audio;
  } catch {
    return null;
  }
}

function beep(frequency, duration = 0.11, volume = 0.025, type = "square") {
  if (!state.musicOn) return;
  const audio = audioContext();
  if (!audio) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playStartJingle() {
  if (!state.musicOn) return;
  [523, 659, 784, 1046].forEach((note, i) => {
    window.setTimeout(() => beep(note, 0.14, 0.018), i * 120);
  });
}

function playJumpSound() {
  beep(660, 0.12, 0.018, "square");
}

function playHeartSound() {
  if (!state.musicOn) return;
  beep(880, 0.09, 0.012, "sine");
  window.setTimeout(() => beep(1175, 0.12, 0.014, "sine"), 65);
  window.setTimeout(() => beep(1568, 0.16, 0.008, "triangle"), 125);
}

/* -------------------- Pause, restart and frame loop -------------------- */

function pauseGame() {
  if (state.mode !== "playing") return;
  state.mode = "paused";
  state.keys.left = state.keys.right = false;
  state.touch.left = state.touch.right = false;
  setOverlay("pause");
}

function resumeGame() {
  if (state.mode !== "paused") return;
  state.mode = "playing";
  setOverlay(null);
  state.lastTime = 0;
  requestAnimationFrame(frame);
}

function update(dt, time) {
  if (state.mode !== "playing") return;
  state.levelTime += dt;
  updatePlayer(dt);
  updateCamera();
  updateParticles(dt);
  updateHud();
}

function render(time) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawCountryBackground();
  drawAmbientDetails(time);
  drawGround();
  drawPits();

  for (const obstacle of state.solids) {
    if (!obstacle.sensor) drawBrick(obstacle);
  }

  drawPlatforms();
  drawCoins(time);
  drawParticles();
  if (state.player) drawCharacter(time);
  drawFlag();
}

function frame(timestamp) {
  if (state.mode !== "playing") return;

  const elapsed = state.lastTime ? timestamp - state.lastTime : 16.67;
  state.lastTime = timestamp;
  const dt = Math.min(2.2, Math.max(0.4, elapsed / 16.67));

  update(dt, timestamp);
  if (state.mode === "playing") {
    render(timestamp);
    requestAnimationFrame(frame);
  }
}

/* -------------------- UI setup -------------------- */

$("chooseMariana").addEventListener("click", () => startGame("mariana"));
$("chooseArman").addEventListener("click", () => startGame("arman"));
$("continue").addEventListener("click", () => {
  if (state.completed.length === 1) beginSecondJourney();
  else showFinale();
});
$("again").addEventListener("click", () => {
  state.mode = "menu";
  state.player = null;
  state.completed = [];
  state.score = 0;
  $("hud").hidden = true;
  setOverlay("menu");
  renderMenuBackdrop();
});
$("resume").addEventListener("click", resumeGame);
$("restart").addEventListener("click", () => {
  if (state.active) {
    state.active = state.first || state.active;
    state.first = state.active;
    state.completed = [];
    state.score = 0;
    startRoute();
  } else {
    state.mode = "menu";
    state.player = null;
    state.completed = [];
    $("hud").hidden = true;
    setOverlay("menu");
    renderMenuBackdrop();
  }
});

bindHoldButton("left", "left");
bindHoldButton("right", "right");
bindJumpButton();

$("sound").addEventListener("click", () => {
  state.musicOn = !state.musicOn;
  $("sound").textContent = "♫ Музыка: " + (state.musicOn ? "вкл." : "выкл.");
  if (state.musicOn) {
    if (state.mode === "finish") playFinaleTheme();
    else startBackgroundMusic();
  } else stopBackgroundMusic();
});

document.addEventListener("keydown", onKeyDown);
document.addEventListener("keyup", onKeyUp);
window.addEventListener("blur", () => {
  state.keys.left = false;
  state.keys.right = false;
  state.touch.left = false;
  state.touch.right = false;
});

function renderMenuBackdrop() {
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, "#66bce8");
  gradient.addColorStop(1, "#e5f1d9");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#6aa85b";
  ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);
  ctx.fillStyle = "#a6d96c";
  ctx.fillRect(0, GROUND_Y, WIDTH, 9);
}

function init() {
  renderMenuBackdrop();
  $("hud").hidden = true;
  setOverlay("menu");
}

init();

})();