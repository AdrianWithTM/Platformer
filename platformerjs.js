
const playerElement = document.getElementById('player');
const playerImage = document.getElementById('playerpng');
const worldElement = document.getElementById('world');
const groundElement = document.getElementById('ground');
const lavaElement = document.getElementById('lava');
const heightText = document.getElementById('hud');
const gameOverScreen = document.getElementById('gameOver');
const finalScoreText = document.getElementById('finalScore');
const countdownElement = document.getElementById('countdown');

const playerWidth = 50;
const playerHeight = 50;
const groundHeight = 100;
const platformHeight = 20;

const moveSpeed = 5;
const gravity = 0.6;
const jumpPower = -14;

const dashSpeed = 18;
const dashFrames = 10;
const dashCooldown = 3000;
const doubleJumpCooldown = 4000;
const attackCooldown = 1000;
const attackFrames = 12;        // how long one swing lasts
const attackRange = 70;         // how far the swing reaches below the player's feet
const attackPadding = 10;       // extra reach to the left/right, and up into the player's body
const attackKeys = ['KeyS'];    // keys that attack

const lavaStartSpeed = 1.2;
const lavaSpeedGain = 0.0004;
const lavaMaxSpeed = 2.4;
const lavaStartDistance = 200;
const maxLavaDistance = 470;
const stallFrameLimit = 90;
const stallSpeedMultiplier = 1.5;

const bouncePower = -20;
const enemyBoostPower = -16;    // upward boost for killing an enemy (like a yellow orb)
const enemyWidth = 80;
const enemyHeight = 60;
const framesPerEnemyImage = 40; // bigger = slower swap between the two enemy pictures
const enemyRowCount = 5;        // enemies in the "enemy row" section
const enemyRowMinLevel = 0.15;  // difficulty() needed before that section can appear
const crumbleDelay = 30;

const sprites = {
  idleRight: 'RightIdle.png',
  idleLeft: 'LeftIdle.png',
  jumpRight: 'RightJump.png',
  jumpLeft: 'LeftJump.png',
  walkRight1: 'RightWalk1.png',
  walkRight2: 'RightWalk2.png',
  walkLeft1: 'LeftWalk1.png',
  walkLeft2: 'LeftWalk2.png',
  enemy1: 'Enemy1.png',
  enemy2: 'Enemy2.png'
};
const enemyFrames = [sprites.enemy1, sprites.enemy2];
const framesPerWalkImage = 8;

for (const name in sprites) {
  const preloadImage = new Image();
  preloadImage.src = sprites[name];
}

const groundTop = window.innerHeight - groundHeight;
groundElement.style.top = groundTop + 'px';

let playerX, playerY, velocityY, onGround;
let facingDirection, dashDirection, dashFramesLeft;
let dashPressed, jumpPressed, attackPressed;
let attackFramesLeft, attackHasHit, attackElement;
let currentSprite = '';

let isCountingDown, isDead, hasStarted;
let cameraY, lavaTop, framesSinceStart, bestHeight;
let frameCount, framesSinceHigherLanding, highestLandingY;

let platforms, platformUnderPlayer;
let highestPlatformY, lastPlatformCenterX;
let sectionsBuilt, sectionsSinceDash, sectionsSinceDoubleJump, sectionsSinceChallenge, sectionsSinceEnemyRow;

const pressedKeys = {};

const warnBeforeLeaving = true;   // ask "Leave site?" if you try to close or reload the tab while playing

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

function difficulty() {
  const metersClimbed = (groundTop - highestPlatformY) / 10;
  return clamp(metersClimbed / 150, 0, 1);
}

// You are "playing" from the countdown until you burn
function isPlaying() {
  return !isDead;
}

// Browser shortcuts that would interrupt the game: Ctrl/Cmd + any letter or number
// (A select all, S save, D bookmark, W close tab, F find, P print, ...) plus F1/F3/F6/F7.
// Left alone on purpose: F5 (reload), F12 and Ctrl+Shift+I/J/C (dev tools), zoom keys.
function isBrowserShortcut(event) {
  const code = event.code;

  if (event.ctrlKey || event.metaKey) {
    if (event.shiftKey && (code === 'KeyI' || code === 'KeyJ' || code === 'KeyC')) return false;
    if (code === 'Digit0') return false;
    return code.startsWith('Key') || code.startsWith('Digit');
  }

  return code === 'F1' || code === 'F3' || code === 'F6' || code === 'F7';
}

function releaseAllKeys() {
  for (const code in pressedKeys) pressedKeys[code] = false;
}

window.addEventListener('keydown', (event) => {
  if (isPlaying() && isBrowserShortcut(event)) event.preventDefault();

  pressedKeys[event.code] = true;
  if (event.repeat) return;

  if (event.code === 'KeyR' && isDead && !event.ctrlKey && !event.metaKey) resetGame();
  if (isCountingDown || isDead) return;

  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dashPressed = true;
  if (event.code === 'KeyW') jumpPressed = true;
  if (attackKeys.includes(event.code)) attackPressed = true;
});


window.addEventListener('keyup', (event) => {
  pressedKeys[event.code] = false;

  // On Mac, letter keyups are never sent while Cmd is held, so let go of everything
  if (event.code === 'MetaLeft' || event.code === 'MetaRight') releaseAllKeys();
});

// Switching tabs or windows would otherwise leave keys "stuck" down
window.addEventListener('blur', releaseAllKeys);

// Browsers don't let pages block Ctrl+W / Ctrl+T / Ctrl+N, but they do let a page
// ask for confirmation before the tab closes or reloads
window.addEventListener('beforeunload', (event) => {
  if (!warnBeforeLeaving || !isPlaying()) return;
  event.preventDefault();
  event.returnValue = '';
});

function resetGame() {
  for (const platform of platforms || []) {
    if (platform.element) platform.element.remove();
  }
  if (attackElement) attackElement.remove();

  playerX = (window.innerWidth - playerWidth) / 2;
  playerY = groundTop - playerHeight;
  velocityY = 0;
  onGround = true;
  facingDirection = 1;
  dashDirection = 1;
  dashFramesLeft = 0;
  dashPressed = false;
  jumpPressed = false;
  attackPressed = false;
  attackFramesLeft = 0;
  attackElement = null;
  dashAbility.readyTime = 0;
  doubleJumpAbility.readyTime = 0;
  attackAbility.readyTime = 0;

  hasStarted = false;
  isDead = false;
  cameraY = 0;
  lavaTop = groundTop + groundHeight + lavaStartDistance;
  framesSinceStart = 0;
  frameCount = 0;
  framesSinceHigherLanding = 0;
  highestLandingY = groundTop;
  bestHeight = 0;

  platforms = [{ x: -100000, y: groundTop, width: 200000, type: 'normal', isSolid: true, element: null }];
  platformUnderPlayer = null;
  highestPlatformY = groundTop;
  lastPlatformCenterX = playerX + playerWidth / 2;
  sectionsBuilt = 0;
  sectionsSinceDash = 5;
  sectionsSinceDoubleJump = 5;
  sectionsSinceChallenge = 5;
  sectionsSinceEnemyRow = 5;

  gameOverScreen.classList.remove('show');
  buildLevelAhead();
  startCountdown();
}

function startCountdown(){
  isCountingDown = true;
  dashPressed = false;
  jumpPressed = false;
  attackPressed = false;
  countdownElement.classList.remove('hidden');

  const words = ['3', '2', '1', 'Climb!'];
  let wordIndex = 0;

  function showNextWord() {
    countdownElement.textContent = words[wordIndex];

    if (words[wordIndex] === 'Climb!'){
      isCountingDown = false;
      setTimeout(() => countdownElement.classList.add('hidden'), 500);
      return;
    }

    wordIndex++;
    setTimeout(showNextWord, 700);
  }
  showNextWord();
}

function gameOver(){
  isDead = true;
  finalScoreText.textContent = 'You climbed ' + bestHeight + ' m';
  gameOverScreen.classList.add('show');
}

function spawnDashEffect(){
  const ghost = document.createElement('div');
  ghost.className = 'dash-ghost';
  ghost.style.transform = 'translate(' + playerX + 'px, ' + playerY + 'px)';
  worldElement.appendChild(ghost);
  setTimeout(() => ghost.remove(), 300);

  for (let i = 0; i < 2; i++){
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
const attackAbility = createAbility('attackAbility', attackCooldown);

function tryDash(now) {
  const canUse = dashPressed && dashFramesLeft <= 0 && now >= dashAbility.readyTime;
  dashPressed = false;
  if (!canUse) return;

  dashFramesLeft = dashFrames;
  dashDirection = facingDirection;
  dashAbility.readyTime = now + dashCooldown;
}

function tryDoubleJump(now){
  const canUse = jumpPressed && !onGround && now >= doubleJumpAbility.readyTime;
  jumpPressed = false;
  if (!canUse) return;

  velocityY = jumpPower;
  doubleJumpAbility.readyTime = now + doubleJumpCooldown;
  dashFramesLeft = 0;
  spawnRingEffect();
}

function refreshAbilities() {
  dashAbility.readyTime = 0;
  doubleJumpAbility.readyTime = 0;
  attackAbility.readyTime = 0;
}

function tryAttack(now){
  const canUse = attackPressed && attackFramesLeft <= 0 && now >= attackAbility.readyTime;
  attackPressed = false;
  if (!canUse) return;

  attackFramesLeft = attackFrames;
  attackHasHit = false;
  attackAbility.readyTime = now + attackCooldown;

  attackElement = document.createElement('div');
  attackElement.className = 'attack-slash';
  attackElement.style.width = (playerWidth + 2 * attackPadding) + 'px';
  attackElement.style.height = (attackRange + attackPadding) + 'px';
  worldElement.appendChild(attackElement);
}

// Runs every frame while a swing is active: checks for enemies below the player and moves the slash picture
function updateAttack(){
  if (attackFramesLeft <= 0) return;

  // the hit area is a box directly below the player
  const reachLeft = playerX - attackPadding;
  const reachRight = playerX + playerWidth + attackPadding;
  const reachTop = playerY + playerHeight - attackPadding;
  const reachBottom = playerY + playerHeight + attackRange;

  // a swing can only kill ONE enemy: the closest one inside the hit area
  let closestEnemy = null;
  let closestDistance = Infinity;

  if (!attackHasHit) {
    const feetX = playerX + playerWidth / 2;
    const feetY = playerY + playerHeight;

    for (const platform of platforms) {
      if (platform.type !== 'enemy' || platform.defeated) continue;

      const hit =
        reachRight > platform.x &&
        reachLeft < platform.x + platform.width &&
        reachBottom > platform.y &&
        reachTop < platform.y + enemyHeight;
      if (!hit) continue;

      const dx = platform.x + platform.width / 2 - feetX;
      const dy = platform.y + enemyHeight / 2 - feetY;
      const distance = dx * dx + dy * dy;

      if (distance < closestDistance) {
        closestDistance = distance;
        closestEnemy = platform;
      }
    }
  }

  if (closestEnemy) {
    defeatEnemy(closestEnemy);
    attackHasHit = true;           // this swing is used up, it can't hit anything else
    velocityY = enemyBoostPower;   // orb-style boost
    onGround = false;
    refreshAbilities();            // dash, double jump and attack are ready again
    spawnRingEffect();
  }

  if (attackElement) {
    attackElement.style.transform = 'translate(' + reachLeft + 'px, ' + reachTop + 'px)';
  }

  attackFramesLeft--;
  if (attackFramesLeft <= 0 && attackElement) {
    attackElement.remove();
    attackElement = null;
  }
}

function updateAbilityIcon(ability){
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

// ======================================================================
//  PLATFORMS: shared code
//
//  HOW TO ADD A NEW PLATFORM TYPE (example name: 'spike')
//   1. Copy the ENEMY block below and rename its 3 functions
//      (setupSpikePlatform, updateSpikePlatform, landOnSpikePlatform)
//   2. Add one line for each of them in addPlatform, updatePlatforms
//      and landOnPlatform (look for the 'enemy' lines)
//   3. Add it to pickPlatformType so it appears in the level
//   4. Add a CSS rule:  .platform.spike { background-color: ...; }
// ======================================================================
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
    isSolid: true
  };

  if (type === 'crumble') setupCrumblePlatform(platform);
  if (type === 'moving') setupMovingPlatform(platform);
  if (type === 'bounce') setupBouncePlatform(platform);
  if (type === 'enemy') setupEnemyPlatform(platform);

  movePlatformElement(platform);
  worldElement.appendChild(element);
  platforms.push(platform);
  lastPlatformCenterX = centerX;
}

function movePlatformElement(platform){
  platform.element.style.transform = 'translate(' + platform.x + 'px, ' + platform.y + 'px)';
}

function pickPlatformType() {
  const level = difficulty();
  const roll = Math.random();

  if (level > 0.05 && roll < 0.12 + 0.12 * level) return 'crumble';
  if (level > 0.1 && roll < 0.24 + 0.26 * level) return 'moving';
  if (level > 0.15 && roll < 0.36 + 0.40 * level) return 'enemy';
  return 'normal';
}

function updatePlatforms(){
  for (const platform of platforms){
    if (platform.type === 'crumble') updateCrumblePlatform(platform);
    if (platform.type === 'moving') updateMovingPlatform(platform);
    if (platform.type === 'bounce') updateBouncePlatform(platform);
    if (platform.type === 'enemy') updateEnemyPlatform(platform);
  }
}

function landOnPlatform(platform){
  playerY = platform.y - playerHeight;

  if (platform.y < highestLandingY - 1){
    highestLandingY = platform.y;
    framesSinceHigherLanding = 0;
  }

  if (platform.type === 'bounce'){
    landOnBouncePlatform(platform);
    return;
  }

  velocityY = 0;
  onGround = true;
  platformUnderPlayer = platform;

  if (platform.type === 'crumble') landOnCrumblePlatform(platform);
  if (platform.type === 'moving') landOnMovingPlatform(platform);
  if (platform.type === 'enemy') landOnEnemyPlatform(platform);
}

function setupCrumblePlatform(platform){
  platform.crumbleTimer = null;
  platform.fallSpeed = 0;
}

function updateCrumblePlatform(platform){
  if (platform.crumbleTimer === null) return;

  platform.crumbleTimer--;

  if (platform.crumbleTimer <= 0) {
    platform.isSolid = false;
    platform.fallSpeed += gravity;
    platform.y += platform.fallSpeed;
    movePlatformElement(platform);
  }
}

function landOnCrumblePlatform(platform){
  if (platform.crumbleTimer === null) {
    platform.crumbleTimer = crumbleDelay;
    platform.element.classList.add('crumbling');
  }
}

function setupMovingPlatform(platform){
  platform.startX = platform.x;
  platform.moveRange = Math.min(randomBetween(70, 130), platform.x, window.innerWidth - platform.width - platform.x);
  platform.moveSpeed = randomBetween(0.02, 0.035);
  platform.moveOffset = randomBetween(0, Math.PI * 2);
}

function updateMovingPlatform(platform){
  const newX = platform.startX + Math.sin(frameCount * platform.moveSpeed + platform.moveOffset) * platform.moveRange;
  const movedBy = newX - platform.x;

  if (platform === platformUnderPlayer) playerX += movedBy;

  platform.x = newX;
  movePlatformElement(platform);
}

function landOnMovingPlatform(platform){
}

function setupBouncePlatform(platform){
}

function updateBouncePlatform(platform){
}

function landOnBouncePlatform(platform){
  velocityY = bouncePower;
  spawnRingEffect();
}


// ======================================================================
//  PLATFORM TYPE: enemy
//
//  A picture (no collision) that swaps slowly between Enemy1.png and
//  Enemy2.png. Hit it with the attack to kill it: you get boosted
//  upward and all your abilities come back.
// ======================================================================
function setupEnemyPlatform(platform){
  platform.isSolid = false;   // no collision: you fall through enemies, you can only hit them
  // keep the enemy centered where the platform would have been
  platform.x = clamp(platform.x + (platform.width - enemyWidth) / 2, 0, window.innerWidth - enemyWidth);
  platform.width = enemyWidth;
  platform.element.style.width = enemyWidth + 'px';
  platform.element.style.height = enemyHeight + 'px';

  const image = document.createElement('img');
  image.className = 'enemy-image';
  image.alt = 'Enemy';
  image.draggable = false;
  image.src = enemyFrames[0];
  platform.element.appendChild(image);

  platform.image = image;
  platform.currentFrame = 0;
  platform.defeated = false;
}

function updateEnemyPlatform(platform){
  if (platform.defeated) return;

  const frameIndex = Math.floor(frameCount / framesPerEnemyImage) % 2;
  if (frameIndex !== platform.currentFrame) {
    platform.currentFrame = frameIndex;
    platform.image.src = enemyFrames[frameIndex];
  }
}

function landOnEnemyPlatform(platform){
  // never called: enemies have no collision, so you can't land on them
}

function defeatEnemy(platform){
  platform.defeated = true;
  platform.isSolid = false;
  platform.element.classList.add('defeated');

  const element = platform.element;
  setTimeout(() => element.remove(), 300);
}

function makeEasySection(platformCount) {
  for (let i = 0; i < platformCount; i++) {
    const level = difficulty();
    highestPlatformY -= randomBetween(70, 90 + 30 * level);

    const width = randomBetween(110 - 40 * level, 200 - 80 * level);
    const type = pickPlatformType();
    const maxShift = (type === 'moving') ? 150 : 260;

    addPlatform(lastPlatformCenterX + randomBetween(-maxShift, maxShift), highestPlatformY, width, type);
  }
}

function makeRestSection() {
  for (let i = 0; i < 2; i++) {
    highestPlatformY -= randomBetween(70, 85);
    addPlatform(lastPlatformCenterX + randomBetween(-150, 150), highestPlatformY, 200);
  }
}

function makeDashSection() {
  const platformWidth = 120;
  const gap = randomBetween(315, 350);
  const spaceLeftOver = window.innerWidth - platformWidth * 2 - gap;
  if (spaceLeftOver < 0) return false;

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

  return true;
}

function makeDoubleJumpSection() {
  highestPlatformY -= randomBetween(70, 90);
  addPlatform(lastPlatformCenterX + randomBetween(-80, 80), highestPlatformY, 130);

  highestPlatformY -= randomBetween(220, 250);
  addPlatform(lastPlatformCenterX + randomBetween(-90, 90), highestPlatformY, randomBetween(110, 140));

  return true;
}

function makeBounceSection() {
  highestPlatformY -= randomBetween(70, 90);
  addPlatform(lastPlatformCenterX + randomBetween(-80, 80), highestPlatformY, 90, 'bounce');

  highestPlatformY -= randomBetween(260, 300);
  addPlatform(lastPlatformCenterX + randomBetween(-120, 120), highestPlatformY, randomBetween(120, 160));

  return true;
}

// A row of enemies with NO platforms. Kill one to get boosted, drift sideways,
// then kill the next one. Every kill refills your abilities, so you chain them.
// The row climbs a little with each enemy, and the next section's first platform
// is the landing spot after the last kill.
function makeEnemyRowSection() {
  const spacing = Math.min((window.innerWidth - enemyWidth - 80) / (enemyRowCount - 1), 150);
  if (spacing < 110) return false;   // window too narrow for the row

  const rowWidth = spacing * (enemyRowCount - 1);
  const goRight = lastPlatformCenterX < window.innerWidth / 2;
  const direction = goRight ? 1 : -1;

  let firstX;
  if (goRight) {
    firstX = clamp(lastPlatformCenterX, enemyWidth / 2, window.innerWidth - enemyWidth / 2 - rowWidth);
  } else {
    firstX = clamp(lastPlatformCenterX, enemyWidth / 2 + rowWidth, window.innerWidth - enemyWidth / 2);
  }

  for (let i = 0; i < enemyRowCount; i++) {
    if (i === 0) highestPlatformY -= randomBetween(70, 90);
    else highestPlatformY -= randomBetween(55, 80);

    addPlatform(firstX + direction * spacing * i, highestPlatformY, enemyWidth, 'enemy');
  }
  return true;
}

function makeNextSection() {
  sectionsBuilt++;
  sectionsSinceDash++;
  sectionsSinceDoubleJump++;
  sectionsSinceChallenge++;
  sectionsSinceEnemyRow++;

  const challengeAllowed = sectionsBuilt > 2 && sectionsSinceChallenge >= 3;
  if (challengeAllowed && Math.random() < 0.6 + 0.3 * difficulty()) {
    const choices = ['bounce'];
    if (sectionsSinceDash >= 2) choices.push('dash', 'dash');
    if (sectionsSinceDoubleJump >= 4) choices.push('doubleJump');
    if (sectionsSinceEnemyRow >= 5 && difficulty() > enemyRowMinLevel) choices.push('enemyRow', 'enemyRow');

    const choice = choices[Math.floor(Math.random() * choices.length)];
    let built = false;

    if (choice === 'bounce') built = makeBounceSection();
    if (choice === 'dash') built = makeDashSection();
    if (choice === 'doubleJump') built = makeDoubleJumpSection();
    if (choice === 'enemyRow') built = makeEnemyRowSection();

    if (built) {
      sectionsSinceChallenge = 0;
      if (choice === 'dash') sectionsSinceDash = 0;
      if (choice === 'doubleJump') sectionsSinceDoubleJump = 0;
      if (choice === 'enemyRow') sectionsSinceEnemyRow = 0;
      return;
    }
  }

  if (Math.random() < 0.3) {
    makeRestSection();
  } else {
    makeEasySection(3 + Math.floor(Math.random() * 2));
  }
}

function buildLevelAhead() {
  while (highestPlatformY > cameraY - window.innerHeight) {
    makeNextSection();
  }
}

function removeOldObjects() {
  const deleteBelow = cameraY + window.innerHeight + 100;

  for (let i = platforms.length - 1; i >= 0; i--) {
    const platform = platforms[i];
    if (platform.element && platform.y > deleteBelow) {
      platform.element.remove();
      platforms.splice(i, 1);
    }
  }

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

function updatePlayerSprite() {
  let direction = facingDirection;
  if (dashFramesLeft > 0) direction = dashDirection;
  const lookingLeft = (direction === -1);

  const movingLeft = pressedKeys['KeyA'] && !pressedKeys['KeyD'];
  const movingRight = pressedKeys['KeyD'] && !pressedKeys['KeyA'];
  const isDashing = dashFramesLeft > 0;
  const isWalking = (movingLeft || movingRight || isDashing) && !isCountingDown && !isDead;

  let newSprite;

  if (!onGround) {
    if (lookingLeft) newSprite = sprites.jumpLeft;
    else newSprite = sprites.jumpRight;
  } else if (isWalking) {
    const useFirstImage = (Math.floor(frameCount / framesPerWalkImage) % 2 === 0);

    if (lookingLeft && useFirstImage) newSprite = sprites.walkLeft1;
    else if (lookingLeft) newSprite = sprites.walkLeft2;
    else if (useFirstImage) newSprite = sprites.walkRight1;
    else newSprite = sprites.walkRight2;
  } else {
    if (lookingLeft) newSprite = sprites.idleLeft;
    else newSprite = sprites.idleRight;
  }

  if (newSprite !== currentSprite) {
    playerImage.src = newSprite;
    currentSprite = newSprite;
  }
}

function updateLava() {
  if (hasStarted) {
    framesSinceStart++;
    framesSinceHigherLanding++;

    let lavaSpeed = lavaStartSpeed + framesSinceStart * lavaSpeedGain;
    lavaSpeed = Math.min(lavaSpeed, lavaMaxSpeed);

    if (framesSinceHigherLanding > stallFrameLimit) lavaSpeed *= stallSpeedMultiplier;

    lavaTop -= lavaSpeed;
  }

  lavaTop = Math.min(lavaTop, playerY + playerHeight + maxLavaDistance);
}

function update() {
  const now = performance.now();

  if (pressedKeys['KeyA']) facingDirection = -1;
  if (pressedKeys['KeyD']) facingDirection = 1;

  tryDoubleJump(now);
  tryDash(now);
  tryAttack(now);
  movePlayerSideways();

  frameCount++;
  updatePlatforms();
  playerX = clamp(playerX, 0, window.innerWidth - playerWidth);

  if (pressedKeys['KeyW'] && onGround) {
    velocityY = jumpPower;
    onGround = false;
  }

  if (pressedKeys['KeyA'] || pressedKeys['KeyD'] || pressedKeys['KeyW']) hasStarted = true;

  updateAttack();

  const oldBottom = playerY + playerHeight;
  velocityY += gravity;
  playerY += velocityY;
  const newBottom = playerY + playerHeight;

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

  const wantedCameraY = playerY - window.innerHeight * 0.45;
  if (wantedCameraY < cameraY) {
    cameraY += (wantedCameraY - cameraY) * 0.1;
  }

  updateLava();

  const currentHeight = Math.round((groundTop - playerHeight - playerY) / 10);
  if (currentHeight > bestHeight) bestHeight = currentHeight;
  heightText.textContent = 'Height: ' + bestHeight + ' m';

  buildLevelAhead();
  removeOldObjects();

  const touchingLava = playerY + playerHeight > lavaTop;
  const fellOffScreen = playerY > cameraY + window.innerHeight;
  if (touchingLava || fellOffScreen) gameOver();
}

function draw() {
  updatePlayerSprite();
  playerElement.style.transform = 'translate(' + playerX + 'px, ' + playerY + 'px)';
  worldElement.style.transform = 'translateY(' + (-cameraY) + 'px)';
  lavaElement.style.transform = 'translateY(' + (lavaTop - cameraY) + 'px)';

  updateAbilityIcon(dashAbility);
  updateAbilityIcon(doubleJumpAbility);
  updateAbilityIcon(attackAbility);
}

function gameLoop() {
  if (!isDead && !isCountingDown) update();
  draw();
  requestAnimationFrame(gameLoop);
}

resetGame();
gameLoop();
