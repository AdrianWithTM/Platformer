// ================= ELEMENTS =================
const playerElement = document.getElementById('player');
const worldElement = document.getElementById('world');
const groundElement = document.getElementById('ground');
const lavaElement = document.getElementById('lava');
const heightText = document.getElementById('hud');
const gameOverScreen = document.getElementById('gameOver');
const finalScoreText = document.getElementById('finalScore');
const countdownElement = document.getElementById('countdown');

// ================= SETTINGS =================
// Player (must match the CSS)
const playerWidth = 50;
const playerHeight = 50;
const groundHeight = 100;
const platformHeight = 20;

// Movement
const moveSpeed = 5;
const gravity = 0.6;
const jumpPower = -14;

// Dash (Shift)
const dashSpeed = 18;      // pixels per frame
const dashFrames = 10;     // how many frames a dash lasts
const dashCooldown = 3000; // milliseconds

// Double jump (press W in the air)
const doubleJumpCooldown = 4000; // milliseconds

// Lava
const lavaStartSpeed = 1.2;
const lavaSpeedGain = 0.0004;   // speed added every frame
const lavaMaxSpeed = 2.4;
const lavaStartDistance = 200;  // how far below the ground the lava starts
const maxLavaDistance = 470;    // lava is never further below the player than this
const stallFrameLimit = 90;     // frames without landing higher before the lava speeds up
const stallSpeedMultiplier = 1.5;

// Platforms
const bouncePower = -20;
const crumbleDelay = 30;        // frames before a crumble platform falls

// ================= STATE =================
const groundTop = window.innerHeight - groundHeight;
groundElement.style.top = groundTop + 'px';

let playerX, playerY, velocityY, onGround;
let facingDirection, dashDirection, dashFramesLeft;
let dashPressed, jumpPressed;
let isCountingDown, isDead, hasStarted;
let cameraY, lavaTop, framesSinceStart, bestHeight;
let frameCount, framesSinceHigherLanding, highestLandingY;

let platforms, crystals, platformUnderPlayer;
let highestPlatformY, lastPlatformCenterX;
let sectionsBuilt, sectionsSinceDash, sectionsSinceDoubleJump, sectionsSinceChallenge;

const pressedKeys = {};

function createAbility(elementId, cooldown) {
  const icon = document.getElementById(elementId);
  return {
    icon: icon,
    fill: icon.querySelector('.ability-fill'),
    timerText: icon.querySelector('.ability-time'),
    cooldown: cooldown,
    readyTime: 0
  };
}

const dashAbility = createAbility('dashAbility', dashCooldown);
const doubleJumpAbility = createAbility('doubleJumpAbility', doubleJumpCooldown);

// ================= INPUT =================
window.addEventListener('keydown', (event) => {
  pressedKeys[event.code] = true;
  if (event.repeat) return; // holding a key does not count as a new press

  if (event.code === 'KeyR' && isDead) resetGame();
  if (isCountingDown || isDead) return;

  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dashPressed = true;
  if (event.code === 'KeyW') jumpPressed = true;
});

window.addEventListener('keyup', (event) => {
  pressedKeys[event.code] = false;
});

// ================= HELPERS =================
function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

// 0 at the ground, 1 at 150 m and above
function difficulty() {
  const metersClimbed = (groundTop - highestPlatformY) / 10;
  return clamp(metersClimbed / 150, 0, 1);
}

// ================= START / RESTART =================
function resetGame() {
  for (const platform of platforms || []) {
    if (platform.element) platform.element.remove();
  }
  for (const crystal of crystals || []) {
    crystal.element.remove();
  }

  playerX = (window.innerWidth - playerWidth) / 2;
  playerY = groundTop - playerHeight;
  velocityY = 0;
  onGround = true;

  facingDirection = 1;
  dashDirection = 1;
  dashFramesLeft = 0;
  dashPressed = false;
  jumpPressed = false;
  dashAbility.readyTime = 0;
  doubleJumpAbility.readyTime = 0;

  hasStarted = false;
  isDead = false;
  cameraY = 0;
  lavaTop = groundTop + groundHeight + lavaStartDistance;
  framesSinceStart = 0;
  frameCount = 0;
  framesSinceHigherLanding = 0;
  highestLandingY = groundTop;
  bestHeight = 0;

  // The ground is a very wide platform with no element
  platforms = [{ x: -100000, y: groundTop, width: 200000, type: 'normal', isSolid: true, element: null }];
  crystals = [];
  platformUnderPlayer = null;

  highestPlatformY = groundTop;
  lastPlatformCenterX = playerX + playerWidth / 2;
  sectionsBuilt = 0;
  sectionsSinceDash = 5;
  sectionsSinceDoubleJump = 5;
  sectionsSinceChallenge = 5;

  gameOverScreen.classList.remove('show');
  buildLevelAhead();
  startCountdown();
}

function startCountdown() {
  isCountingDown = true;
  dashPressed = false;
  jumpPressed = false;
  countdownElement.classList.remove('hidden');

  const words = ['3', '2', '1', 'Climb!'];
  let wordIndex = 0;

  function showNextWord() {
    countdownElement.textContent = words[wordIndex];

    if (words[wordIndex] === 'Climb!') {
      isCountingDown = false;
      setTimeout(() => countdownElement.classList.add('hidden'), 500);
      return;
    }

    wordIndex++;
    setTimeout(showNextWord, 700);
  }
  showNextWord();
}

function gameOver() {
  isDead = true;
  finalScoreText.textContent = 'You climbed ' + bestHeight + ' m';
  gameOverScreen.classList.add('show');
}

// ================= LEVEL BUILDING =================
function addPlatform(centerX, y, width, type) {
  type = type || 'normal';
  width = Math.min(width, window.innerWidth);
  centerX = clamp(centerX, width / 2, window.innerWidth - width / 2);

  const element = document.createElement('div');
  element.className = 'platform ' + type;
  element.style.width = width + 'px';

  const platform = {
    x: centerX - width / 2,
    y: y,
    width: width,
    type: type,
    element: element,
    isSolid: true,
    crumbleTimer: null, // starts counting down when stepped on
    fallSpeed: 0
  };

  if (type === 'moving') {
    platform.startX = platform.x;
    platform.moveRange = Math.min(randomBetween(70, 130), platform.x, window.innerWidth - width - platform.x);
    platform.moveSpeed = randomBetween(0.02, 0.035);
    platform.moveOffset = randomBetween(0, Math.PI * 2);
  }

  element.style.transform = 'translate(' + platform.x + 'px, ' + y + 'px)';
  worldElement.appendChild(element);
  platforms.push(platform);
  lastPlatformCenterX = centerX;
}

function addCrystal(centerX, y) {
  const element = document.createElement('div');
  element.className = 'crystal';
  element.style.left = (centerX - 11) + 'px';
  element.style.top = y + 'px';
  worldElement.appendChild(element);

  crystals.push({ x: centerX - 11, y: y, width: 22, height: 22, element: element });
}

function maybeAddCrystal(chance) {
  if (Math.random() < chance) {
    addCrystal(lastPlatformCenterX, highestPlatformY - 78);
  }
}

function pickPlatformType() {
  const level = difficulty();
  const roll = Math.random();

  if (level > 0.05 && roll < 0.12 + 0.12 * level) return 'crumble';
  if (level > 0.1 && roll < 0.24 + 0.26 * level) return 'moving';
  return 'normal';
}

// A few normal platforms. They get narrower and further apart as you climb.
function makeEasySection(platformCount) {
  for (let i = 0; i < platformCount; i++) {
    const level = difficulty();
    highestPlatformY -= randomBetween(70, 90 + 30 * level);

    const width = randomBetween(110 - 40 * level, 200 - 80 * level);
    const type = pickPlatformType();
    const maxShift = (type === 'moving') ? 150 : 260;

    addPlatform(lastPlatformCenterX + randomBetween(-maxShift, maxShift), highestPlatformY, width, type);
  }
  maybeAddCrystal(0.08);
}

// Two wide platforms to catch your breath
function makeRestSection() {
  for (let i = 0; i < 2; i++) {
    highestPlatformY -= randomBetween(70, 85);
    addPlatform(lastPlatformCenterX + randomBetween(-150, 150), highestPlatformY, 200);
  }
  maybeAddCrystal(0.35);
}

// Wide sideways gap (315-350px). A normal jump only reaches about 275px.
function makeDashSection() {
  const platformWidth = 120;
  const gap = randomBetween(315, 350);
  const spaceLeftOver = window.innerWidth - platformWidth * 2 - gap;
  if (spaceLeftOver < 0) return false; // screen is too narrow

  const goRight = lastPlatformCenterX < window.innerWidth / 2;
  const wantedX = lastPlatformCenterX - platformWidth / 2;

  let firstX;
  if (goRight) {
    firstX = clamp(wantedX, 0, spaceLeftOver);
  } else {
    firstX = clamp(wantedX, gap + platformWidth, window.innerWidth - platformWidth);
  }

  let secondX;
  if (goRight) {
    secondX = firstX + platformWidth + gap;
  } else {
    secondX = firstX - gap - platformWidth;
  }

  highestPlatformY -= randomBetween(70, 90);
  addPlatform(firstX + platformWidth / 2, highestPlatformY, platformWidth);

  highestPlatformY -= randomBetween(20, 50);
  addPlatform(secondX + platformWidth / 2, highestPlatformY, platformWidth);

  maybeAddCrystal(0.5);
  return true;
}

// Tall step (220-250px). A normal jump only reaches about 170px.
function makeDoubleJumpSection() {
  highestPlatformY -= randomBetween(70, 90);
  addPlatform(lastPlatformCenterX + randomBetween(-80, 80), highestPlatformY, 130);

  highestPlatformY -= randomBetween(220, 250);
  addPlatform(lastPlatformCenterX + randomBetween(-90, 90), highestPlatformY, randomBetween(110, 140));

  maybeAddCrystal(0.5);
  return true;
}

// A bounce pad that launches you up to a high platform
function makeBounceSection() {
  highestPlatformY -= randomBetween(70, 90);
  addPlatform(lastPlatformCenterX + randomBetween(-80, 80), highestPlatformY, 90, 'bounce');

  highestPlatformY -= randomBetween(260, 300);
  addPlatform(lastPlatformCenterX + randomBetween(-120, 120), highestPlatformY, randomBetween(120, 160));

  maybeAddCrystal(0.4);
  return true;
}

function makeNextSection() {
  sectionsBuilt++;
  sectionsSinceDash++;
  sectionsSinceDoubleJump++;
  sectionsSinceChallenge++;

  // Challenge sections: never right after each other, so cooldowns can recover
  const challengeAllowed = sectionsBuilt > 2 && sectionsSinceChallenge >= 3;
  if (challengeAllowed && Math.random() < 0.6 + 0.3 * difficulty()) {
    const choices = ['bounce'];
    if (sectionsSinceDash >= 2) choices.push('dash', 'dash');
    if (sectionsSinceDoubleJump >= 4) choices.push('doubleJump');

    const choice = choices[Math.floor(Math.random() * choices.length)];
    let built = false;

    if (choice === 'bounce') built = makeBounceSection();
    if (choice === 'dash') built = makeDashSection();
    if (choice === 'doubleJump') built = makeDoubleJumpSection();

    if (built) {
      sectionsSinceChallenge = 0;
      if (choice === 'dash') sectionsSinceDash = 0;
      if (choice === 'doubleJump') sectionsSinceDoubleJump = 0;
      return;
    }
  }

  if (Math.random() < 0.3) {
    makeRestSection();
  } else {
    makeEasySection(3 + Math.floor(Math.random() * 2));
  }
}

// Keep building until there is a full screen of platforms above the camera
function buildLevelAhead() {
  while (highestPlatformY > cameraY - window.innerHeight) {
    makeNextSection();
  }
}

// Delete things that are far below the screen
function removeOldObjects() {
  const deleteBelow = cameraY + window.innerHeight + 100;

  for (let i = platforms.length - 1; i >= 0; i--) {
    const platform = platforms[i];
    if (platform.element && platform.y > deleteBelow) {
      platform.element.remove();
      platforms.splice(i, 1);
    }
  }

  for (let i = crystals.length - 1; i >= 0; i--) {
    if (crystals[i].y > deleteBelow) {
      crystals[i].element.remove();
      crystals.splice(i, 1);
    }
  }
}

// ================= PLATFORM BEHAVIOUR =================
function updatePlatforms() {
  for (const platform of platforms) {
    if (platform.type === 'moving') {
      const newX = platform.startX + Math.sin(frameCount * platform.moveSpeed + platform.moveOffset) * platform.moveRange;
      const movedBy = newX - platform.x;

      if (platform === platformUnderPlayer) playerX += movedBy; // carry the player
      platform.x = newX;
      platform.element.style.transform = 'translate(' + platform.x + 'px, ' + platform.y + 'px)';
    }

    if (platform.crumbleTimer !== null) {
      platform.crumbleTimer--;

      if (platform.crumbleTimer <= 0) {
        platform.isSolid = false;
        platform.fallSpeed += gravity;
        platform.y += platform.fallSpeed;
        platform.element.style.transform = 'translate(' + platform.x + 'px, ' + platform.y + 'px)';
      }
    }
  }
}

function landOnPlatform(platform) {
  playerY = platform.y - playerHeight;

  // Landing higher than ever before counts as progress (stops the lava stall boost)
  if (platform.y < highestLandingY - 1) {
    highestLandingY = platform.y;
    framesSinceHigherLanding = 0;
  }

  if (platform.type === 'bounce') {
    velocityY = bouncePower;
    spawnRingEffect();
    return;
  }

  velocityY = 0;
  onGround = true;
  platformUnderPlayer = platform;

  if (platform.type === 'crumble' && platform.crumbleTimer === null) {
    platform.crumbleTimer = crumbleDelay;
    platform.element.classList.add('crumbling');
  }
}

// ================= EFFECTS =================
function spawnDashEffect() {
  // White afterimage of the player
  const ghost = document.createElement('div');
  ghost.className = 'dash-ghost';
  ghost.style.transform = 'translate(' + playerX + 'px, ' + playerY + 'px)';
  worldElement.appendChild(ghost);
  setTimeout(() => ghost.remove(), 300);

  // Two thin white speed lines behind the player
  for (let i = 0; i < 2; i++) {
    const line = document.createElement('div');
    line.className = 'dash-streak';

    let lineX = playerX - 40;
    if (dashDirection === -1) lineX = playerX + playerWidth - 5;
    const lineY = playerY + randomBetween(4, playerHeight - 4);

    line.style.transform = 'translate(' + lineX + 'px, ' + lineY + 'px)';
    worldElement.appendChild(line);
    setTimeout(() => line.remove(), 250);
  }
}

function spawnRingEffect() {
  const ring = document.createElement('div');
  ring.className = 'jump-ring';
  ring.style.left = playerX + 'px';
  ring.style.top = (playerY + playerHeight - 7) + 'px';
  worldElement.appendChild(ring);
  setTimeout(() => ring.remove(), 350);
}

// ================= ABILITY ICONS =================
function updateAbilityIcon(ability) {
  const msLeft = Math.max(0, ability.readyTime - performance.now());

  if (msLeft > 0) {
    const percentDone = (1 - msLeft / ability.cooldown) * 100;
    ability.icon.classList.add('cooling');
    ability.fill.style.height = percentDone + '%';
    ability.timerText.textContent = (msLeft / 1000).toFixed(2);
  } else {
    ability.icon.classList.remove('cooling');
    ability.fill.style.height = '0%';
    ability.timerText.textContent = '';
  }
}

// ================= PLAYER ACTIONS =================
function tryDoubleJump(now) {
  const canUse = jumpPressed && !onGround && now >= doubleJumpAbility.readyTime;
  jumpPressed = false;
  if (!canUse) return;

  velocityY = jumpPower;
  doubleJumpAbility.readyTime = now + doubleJumpCooldown;
  dashFramesLeft = 0; // a double jump cancels a dash
  spawnRingEffect();
}

function tryDash(now) {
  const canUse = dashPressed && dashFramesLeft <= 0 && now >= dashAbility.readyTime;
  dashPressed = false;
  if (!canUse) return;

  dashFramesLeft = dashFrames;
  dashDirection = facingDirection;
  dashAbility.readyTime = now + dashCooldown;
}

function movePlayerSideways() {
  const isDashing = dashFramesLeft > 0;

  if (isDashing) {
    playerX += dashDirection * dashSpeed;
    dashFramesLeft--;
    spawnDashEffect();
  } else {
    if (pressedKeys['KeyA']) playerX -= moveSpeed;
    if (pressedKeys['KeyD']) playerX += moveSpeed;
  }

  playerElement.classList.toggle('dashing', isDashing);
}

function collectCrystals() {
  for (let i = crystals.length - 1; i >= 0; i--) {
    const crystal = crystals[i];

    const touching =
      playerX + playerWidth > crystal.x &&
      playerX < crystal.x + crystal.width &&
      playerY + playerHeight > crystal.y &&
      playerY < crystal.y + crystal.height;

    if (touching) {
      dashAbility.readyTime = 0;
      doubleJumpAbility.readyTime = 0;
      crystal.element.remove();
      crystals.splice(i, 1);
      spawnRingEffect();
    }
  }
}

function updateLava() {
  if (hasStarted) {
    framesSinceStart++;
    framesSinceHigherLanding++;

    let lavaSpeed = lavaStartSpeed + framesSinceStart * lavaSpeedGain;
    lavaSpeed = Math.min(lavaSpeed, lavaMaxSpeed);

    // Standing around makes the lava faster
    if (framesSinceHigherLanding > stallFrameLimit) lavaSpeed *= stallSpeedMultiplier;

    lavaTop -= lavaSpeed;
  }

  // The lava can never fall too far behind
  lavaTop = Math.min(lavaTop, playerY + playerHeight + maxLavaDistance);
}

// ================= MAIN UPDATE =================
function update() {
  const now = performance.now();

  if (pressedKeys['KeyA']) facingDirection = -1;
  if (pressedKeys['KeyD']) facingDirection = 1;

  tryDoubleJump(now);
  tryDash(now);
  movePlayerSideways();

  frameCount++;
  updatePlatforms();
  playerX = clamp(playerX, 0, window.innerWidth - playerWidth);

  // Normal jump
  if (pressedKeys['KeyW'] && onGround) {
    velocityY = jumpPower;
    onGround = false;
  }

  // The lava starts rising when you first move
  if (pressedKeys['KeyA'] || pressedKeys['KeyD'] || pressedKeys['KeyW']) hasStarted = true;

  // Gravity
  const oldBottom = playerY + playerHeight;
  velocityY += gravity;
  playerY += velocityY;
  const newBottom = playerY + playerHeight;

  // Land on platforms (only from above, you can jump up through them)
  onGround = false;
  platformUnderPlayer = null;

  if (velocityY >= 0) {
    for (const platform of platforms) {
      if (!platform.isSolid) continue;

      const overlapsSideways = playerX + playerWidth > platform.x && playerX < platform.x + platform.width;
      const crossedTop = oldBottom <= platform.y + 1 && newBottom >= platform.y;

      if (overlapsSideways && crossedTop) {
        landOnPlatform(platform);
        break;
      }
    }
  }

  // Camera only moves up
  const wantedCameraY = playerY - window.innerHeight * 0.45;
  if (wantedCameraY < cameraY) {
    cameraY += (wantedCameraY - cameraY) * 0.1;
  }

  updateLava();
  collectCrystals();

  // Score
  const currentHeight = Math.round((groundTop - playerHeight - playerY) / 10);
  if (currentHeight > bestHeight) bestHeight = currentHeight;
  heightText.textContent = 'Height: ' + bestHeight + ' m';

  buildLevelAhead();
  removeOldObjects();

  // Lose by touching lava or falling off the bottom of the screen
  const touchingLava = playerY + playerHeight > lavaTop;
  const fellOffScreen = playerY > cameraY + window.innerHeight;
  if (touchingLava || fellOffScreen) gameOver();
}

// ================= DRAWING =================
function draw() {
  playerElement.style.transform = 'translate(' + playerX + 'px, ' + playerY + 'px)';
  worldElement.style.transform = 'translateY(' + (-cameraY) + 'px)';
  lavaElement.style.transform = 'translateY(' + (lavaTop - cameraY) + 'px)';

  updateAbilityIcon(dashAbility);
  updateAbilityIcon(doubleJumpAbility);
}

function gameLoop() {
  if (!isDead && !isCountingDown) update();
  draw();
  requestAnimationFrame(gameLoop);
}

resetGame();
gameLoop();
