/* ================================================
   TRUTH & DARE SPINNER — APP LOGIC
   Complete game engine: offline, online, voice/video
   ================================================ */

// ==========================================
// SECTION 1: STATE & CONFIG
// ==========================================

const APP = {
  mode: null,           // 'offline' | 'online'
  screen: 'home',
  playerCount: 4,
  players: [],          // Array of { name, peerId? }
  isHost: false,
  roomCode: null,
  hapticEnabled: true,
  micEnabled: false,
  cameraEnabled: false,
  history: [],
  isSpinning: false,
  currentRotation: 0,   // Accumulated CSS rotation degrees
  peer: null,            // PeerJS instance
  connections: {},       // peerId -> DataConnection
  mediaConnections: {},  // peerId -> { audio?, video? }
  localStream: null,
  localVideoStream: null,
  hostPeerId: null,
  myName: '',
  myPeerId: null,
  onlinePlayers: [],     // [{ name, peerId, isHost }]
  roundNumber: 0,
};

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
const MOBILE_PADDING = 40;
const DESKTOP_PADDING = 60;

// ==========================================
// SECTION 2: DOM REFERENCES
// ==========================================

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const DOM = {
  // Screens
  screens: {
    home: $('#screen-home'),
    offlineSetup: $('#screen-offline-setup'),
    names: $('#screen-names'),
    onlineMenu: $('#screen-online-menu'),
    createRoom: $('#screen-create-room'),
    joinRoom: $('#screen-join-room'),
    game: $('#screen-game'),
  },

  // Home
  btnOnline: $('#btn-online-mode'),
  btnOffline: $('#btn-offline-mode'),

  // Offline setup
  btnMinus: $('#btn-minus'),
  btnPlus: $('#btn-plus'),
  playerCount: $('#player-count'),
  btnToNames: $('#btn-to-names'),
  btnOfflineBack: $('#btn-offline-back'),

  // Names
  namesScroll: $('#names-scroll'),
  btnNamesBack: $('#btn-names-back'),
  btnStartGame: $('#btn-start-game'),

  // Online menu
  btnCreateGame: $('#btn-create-game'),
  btnJoinGame: $('#btn-join-game'),
  btnOnlineBack: $('#btn-online-back'),

  // Create room
  createStepName: $('#create-step-name'),
  createStepLobby: $('#create-step-lobby'),
  hostNameInput: $('#host-name-input'),
  btnCreateRoom: $('#btn-create-room'),
  btnCreateBack: $('#btn-create-back'),
  roomCodeText: $('#room-code-text'),
  btnCopyCode: $('#btn-copy-code'),
  lobbyPlayerList: $('#lobby-player-list'),
  btnHostStart: $('#btn-host-start'),
  btnLeaveRoom: $('#btn-leave-room'),

  // Join room
  joinStepForm: $('#join-step-form'),
  joinStepWaiting: $('#join-step-waiting'),
  joinCodeInput: $('#join-code-input'),
  joinNameInput: $('#join-name-input'),
  btnJoinRoom: $('#btn-join-room'),
  btnJoinBack: $('#btn-join-back'),
  joinPlayerList: $('#join-player-list'),
  btnJoinLeave: $('#btn-join-leave'),

  // Game
  gameArea: $('#game-area'),
  spinnerRotator: $('#spinner-rotator'),
  spinnerArrow: $('#spinner-arrow'),
  spinnerPivot: $('#spinner-pivot'),
  resultOverlay: $('#result-overlay'),
  resultType: $('#result-type'),
  resultTaker: $('#result-taker'),
  resultGiver: $('#result-giver'),
  decidingOverlay: $('#deciding-overlay'),
  decidingText: $('#deciding-text'),
  spinHint: $('#spin-hint'),
  spinWaiting: $('#spin-waiting'),
  mediaSidebar: $('#media-sidebar'),

  // Top bar
  btnHistory: $('#btn-history'),
  btnHaptic: $('#btn-haptic'),
  hapticLabel: $('#haptic-label'),
  btnHome: $('#btn-home'),

  // Bottom bar (online)
  btnMic: $('#btn-mic'),
  speakingIndicator: $('#speaking-indicator'),
  btnCamera: $('#btn-camera'),

  // History panel
  historyBackdrop: $('#history-backdrop'),
  historyPanel: $('#history-panel'),
  historyList: $('#history-list'),
  historyEmpty: $('#history-empty'),
  btnCloseHistory: $('#btn-close-history'),
  btnClearHistory: $('#btn-clear-history'),

  // Video grid
  videoGrid: $('#video-grid'),

  // Toast
  toast: $('#toast'),
};

// ==========================================
// SECTION 3: SCREEN ROUTER
// ==========================================

function showScreen(screenKey) {
  Object.values(DOM.screens).forEach(s => s.classList.remove('active'));
  const target = DOM.screens[screenKey];
  if (target) {
    target.classList.add('active');
    APP.screen = screenKey;
  }
}

// ==========================================
// SECTION 4: TOAST NOTIFICATIONS
// ==========================================

let toastTimer = null;
function showToast(msg, duration = 2500) {
  clearTimeout(toastTimer);
  DOM.toast.textContent = msg;
  DOM.toast.classList.remove('hidden');
  requestAnimationFrame(() => {
    DOM.toast.classList.add('visible');
  });
  toastTimer = setTimeout(() => {
    DOM.toast.classList.remove('visible');
    setTimeout(() => DOM.toast.classList.add('hidden'), 400);
  }, duration);
}

// ==========================================
// SECTION 5: HAPTIC CONTROLLER
// ==========================================

const Haptic = {
  canVibrate: 'vibrate' in navigator,

  light() {
    if (APP.hapticEnabled && this.canVibrate) navigator.vibrate(25);
  },

  medium() {
    if (APP.hapticEnabled && this.canVibrate) navigator.vibrate(50);
  },

  strong() {
    if (APP.hapticEnabled && this.canVibrate) navigator.vibrate(150);
  },

  tick() {
    if (APP.hapticEnabled && this.canVibrate) navigator.vibrate(8);
  },

  spinPulse() {
    if (APP.hapticEnabled && this.canVibrate) navigator.vibrate([15, 30]);
  },

  toggle() {
    APP.hapticEnabled = !APP.hapticEnabled;
    DOM.hapticLabel.textContent = APP.hapticEnabled ? 'Haptic: ON' : 'Haptic: OFF';
    if (APP.hapticEnabled) Haptic.light();
  }
};

// ==========================================
// SECTION 6: PLAYER CIRCLE RENDERING
// ==========================================

function renderPlayerCircle() {
  DOM.gameArea.querySelectorAll('.player-name').forEach(el => el.remove());

  const N = APP.players.length;
  const rect = DOM.gameArea.getBoundingClientRect();

  const centerX = rect.width / 2;
  const centerY = rect.height / 2;

  const padding = window.innerWidth < 768 ? 40 : 60;
  const radius = Math.min(centerX, centerY) - padding;

  APP.players.forEach((player, i) => {
    const angle = (2 * Math.PI / N) * i - Math.PI / 2;

    const x = centerX + radius * Math.cos(angle);
    const y = centerY + radius * Math.sin(angle);

    const label = document.createElement('div');
    label.className = 'player-name';
    label.textContent = player.name;

    label.style.left = `${x}px`;
    label.style.top = `${y}px`;

    label.style.transform = "translate(-50%, -50%)";

    DOM.gameArea.appendChild(label);
  });
}

// ==========================================
// SECTION 7: SPINNER ENGINE
// ==========================================

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

let spinAnimId = null;
let lastTickSection = -1;

function spin(overrideData) {
  if (APP.isSpinning) return;
  APP.isSpinning = true;

  const N = APP.players.length;

  // Determine target — use override data for synced online play
  let targetIndex, giverIndex, isTruth, duration;

  if (overrideData) {
    targetIndex = overrideData.targetIndex;
    giverIndex = overrideData.giverIndex;
    isTruth = overrideData.isTruth;
    duration = overrideData.duration;
  } else {
    targetIndex = Math.floor(Math.random() * N);
    
    // Pick the exact opposite player for fairest game mechanics
    if (N % 2 === 0) {
      // Even: exactly opposite
      giverIndex = (targetIndex + (N / 2)) % N;
    } else {
      // Odd: opposite slightly rounded
      giverIndex = (targetIndex + Math.floor(N / 2)) % N;
    }
    
    isTruth = Math.random() < 0.5;
    duration = 3000 + Math.random() * 2000; // 3-5s
  }

  // Calculate target rotation
  // Player positions: angle = (360/N)*i (0=right, clockwise in screen)
  // Arrow at rotate(0) = points up (12 o'clock)
  // To point at player at angle a: rotate(a) degrees
  const playerAngle = (360 / N) * targetIndex;
  const targetCssAngle = playerAngle;

  // Calculate total rotation: current + extra full spins + target
  let target = targetCssAngle;
  while (target <= (APP.currentRotation % 360)) {
    target += 360;
  }
  const extraSpins = (4 + Math.floor(Math.random() * 3)) * 360;
  const finalRotation = APP.currentRotation + (target - (APP.currentRotation % 360)) + extraSpins;

  const startRotation = APP.currentRotation;
  const totalDelta = finalRotation - startRotation;
  const startTime = performance.now();
  lastTickSection = -1;

  // Broadcast to peers if host
  if (APP.mode === 'online' && APP.isHost) {
    broadcastToPeers({
      type: 'spin',
      targetIndex,
      giverIndex,
      isTruth,
      duration,
      finalRotation,
      startRotation,
      totalDelta,
    });
  }

  function frame(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = easeOutQuart(progress);
    const currentAngle = startRotation + totalDelta * eased;

    DOM.spinnerRotator.style.transform = `rotate(${currentAngle}deg)`;

    // Haptic tick when passing each player section
    const section = Math.floor((currentAngle % 360) / (360 / N));
    if (section !== lastTickSection) {
      lastTickSection = section;
      Haptic.tick();
    }

    if (progress < 1) {
      spinAnimId = requestAnimationFrame(frame);
    } else {
      // Spin complete
      APP.currentRotation = finalRotation;
      // Do not allow re-spin during UI sequence
      Haptic.strong();

      // Show deciding animation before final result
      startDecidingAnimation(targetIndex, giverIndex, isTruth);
    }
  }

  requestAnimationFrame(frame);
}

function startDecidingAnimation(targetIndex, giverIndex, isTruth) {
  DOM.decidingOverlay.classList.remove('hidden');
  
  let toggleCount = 0;
  const maxToggles = 15; // Number of toggles
  const intervalTime = 130; // Toggle speed
  
  const toggleInterval = setInterval(() => {
    DOM.decidingText.textContent = toggleCount % 2 === 0 ? 'DARE' : 'TRUTH';
    Haptic.tick();
    toggleCount++;
    
    if (toggleCount >= maxToggles) {
      clearInterval(toggleInterval);
      DOM.decidingOverlay.classList.add('hidden');
      APP.isSpinning = false; // re-enable clicks after Sequence is completely over (in dismissResult usually)
      fireConfetti();
      showResult(targetIndex, giverIndex, isTruth);
    }
  }, intervalTime);
}

function fireConfetti() {
  const container = document.createElement('div');
  container.className = 'confetti-container';
  document.body.appendChild(container);
  
  const colors = ['#111111', '#333333', '#000000'];
  const numPieces = 60; // 30 per side
  
  for (let i = 0; i < numPieces; i++) {
    const isLeft = i % 2 === 0;
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    
    // Start at bottom corners
    piece.style.left = isLeft ? '0%' : '100%';
    piece.style.top = '100%';
    piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    
    // Shoot out and up
    const tx = (isLeft ? 1 : -1) * (Math.random() * 40 + 10) + 'vw';
    const ty = -(Math.random() * 60 + 30) + 'vh';
    const rot = Math.random() * 720 + 'deg';
    
    piece.style.setProperty('--tx', tx);
    piece.style.setProperty('--ty', ty);
    piece.style.setProperty('--rot', rot);
    piece.style.animationDuration = (Math.random() * 1 + 1) + 's';
    piece.style.animationDelay = (Math.random() * 0.1) + 's';
    
    container.appendChild(piece);
  }
  
  setTimeout(() => {
    container.remove();
  }, 2500);
}

function showResult(targetIndex, giverIndex, isTruth) {
  const type = isTruth ? 'Truth' : 'Dare';
  const taker = APP.players[targetIndex]?.name || 'A player (left)';
  const giver = APP.players[giverIndex]?.name || 'A player (left)';

  APP.roundNumber++;
  APP.history.push({
    round: APP.roundNumber,
    taker,
    giver,
    type,
    time: Date.now(),
  });

  // Update history panel
  renderHistory();

  // Save to localStorage (offline)
  if (APP.mode === 'offline') {
    try { localStorage.setItem('td_history', JSON.stringify(APP.history)); } catch (e) {}
  }

  // Broadcast history update if host
  if (APP.mode === 'online' && APP.isHost) {
    broadcastToPeers({ type: 'history', history: APP.history, roundNumber: APP.roundNumber });
  }

  // Display result
  DOM.resultType.textContent = type;
  DOM.resultTaker.innerHTML = `<span>${taker}</span> will take ${type}`;
  DOM.resultGiver.innerHTML = `<span>${giver}</span> will give ${type}`;
  DOM.resultOverlay.classList.add('active');
  
  // Re-enable spin flag (prevent spin during animation)
  APP.isSpinning = false; 
}

function dismissResult() {
  DOM.resultOverlay.classList.remove('active');
}

// ==========================================
// SECTION 8: HISTORY
// ==========================================

function openHistory() {
  DOM.historyBackdrop.classList.remove('hidden');
  requestAnimationFrame(() => DOM.historyBackdrop.classList.add('visible'));
  DOM.historyPanel.classList.add('open');
}

function closeHistory() {
  DOM.historyBackdrop.classList.remove('visible');
  DOM.historyPanel.classList.remove('open');
  setTimeout(() => DOM.historyBackdrop.classList.add('hidden'), 350);
}

function renderHistory() {
  if (APP.history.length === 0) {
    DOM.historyEmpty.classList.remove('hidden');
    DOM.historyList.querySelectorAll('.history-entry').forEach(e => e.remove());
    return;
  }

  DOM.historyEmpty.classList.add('hidden');
  DOM.historyList.querySelectorAll('.history-entry').forEach(e => e.remove());

  // Show newest first
  [...APP.history].reverse().forEach(entry => {
    const div = document.createElement('div');
    div.className = 'history-entry';
    div.innerHTML = `
      <div class="history-round">Round ${entry.round}</div>
      <div class="history-detail">
        <strong>${entry.taker}</strong> → ${entry.type}<br>
        Given by <strong>${entry.giver}</strong>
      </div>
    `;
    DOM.historyList.appendChild(div);
  });
}

function clearHistory() {
  APP.history = [];
  APP.roundNumber = 0;
  renderHistory();
  try { localStorage.removeItem('td_history'); } catch (e) {}
  showToast('History cleared');
}

// ==========================================
// SECTION 9: OFFLINE MODE FLOW
// ==========================================

function updatePlayerCount(delta) {
  const newCount = APP.playerCount + delta;
  if (newCount < MIN_PLAYERS || newCount > MAX_PLAYERS) return;
  APP.playerCount = newCount;
  DOM.playerCount.textContent = newCount;
  
  // Trigger animation
  DOM.playerCount.classList.remove('animating');
  void DOM.playerCount.offsetWidth; // force layout
  DOM.playerCount.classList.add('animating');
  
  Haptic.light();
}

function generateNameInputs() {
  DOM.namesScroll.innerHTML = '';
  for (let i = 0; i < APP.playerCount; i++) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input-field';
    input.placeholder = `Player ${i + 1}`;
    input.maxLength = 20;
    input.autocomplete = 'off';
    input.dataset.index = i;
    DOM.namesScroll.appendChild(input);
  }
}

function collectNames() {
  const inputs = DOM.namesScroll.querySelectorAll('input');
  APP.players = [];
  inputs.forEach((input, i) => {
    const name = input.value.trim() || `Player ${i + 1}`;
    APP.players.push({ name });
  });
}

function startOfflineGame() {
  collectNames();
  APP.mode = 'offline';
  APP.isHost = true;
  APP.history = [];
  APP.roundNumber = 0;
  APP.currentRotation = 0;
  DOM.spinnerRotator.style.transform = 'rotate(0deg)';
  DOM.mediaSidebar.classList.add('hidden');
  DOM.spinHint.textContent = 'Tap arrow to spin';
  DOM.spinHint.classList.remove('hidden');
  DOM.spinWaiting.classList.add('hidden');
  DOM.resultOverlay.classList.remove('active');
  renderHistory();

  showScreen('game');
  // Render circle after transition
  setTimeout(() => renderPlayerCircle(), 400);
}

// ==========================================
// SECTION 10: ONLINE MODE (PeerJS)
// ==========================================

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function createPeer(id) {
  return new Promise((resolve, reject) => {
    const peer = new Peer(id, {
      debug: 0,
    });

    peer.on('open', (peerId) => {
      APP.myPeerId = peerId;
      resolve(peer);
    });

    peer.on('error', (err) => {
      console.error('PeerJS error:', err);
      if (err.type === 'unavailable-id') {
        reject(new Error('Room code already in use. Try again.'));
      } else if (err.type === 'peer-unavailable') {
        reject(new Error('Could not find that room. Check the code.'));
      } else {
        reject(err);
      }
    });
  });
}

// ---- HOST FUNCTIONS ----

async function createRoom() {
  const hostName = DOM.hostNameInput.value.trim();
  if (!hostName) {
    showToast('Please enter your name');
    return;
  }

  APP.myName = hostName;
  APP.isHost = true;
  APP.roomCode = generateRoomCode();
  APP.onlinePlayers = [{ name: hostName, peerId: null, isHost: true }];

  const peerId = 'td-' + APP.roomCode;

  try {
    DOM.btnCreateRoom.disabled = true;
    DOM.btnCreateRoom.textContent = 'Creating…';

    APP.peer = await createPeer(peerId);
    APP.myPeerId = APP.peer.id;
    APP.onlinePlayers[0].peerId = APP.myPeerId;

    // Show lobby
    DOM.createStepName.classList.add('hidden');
    DOM.createStepLobby.classList.remove('hidden');
    DOM.roomCodeText.textContent = APP.roomCode;
    updateLobbyPlayerList();

  APP.peer.on('connection', handleIncomingConnection);
    APP.peer.on('call', handleIncomingCall);

  } catch (err) {
    showToast(err.message || 'Failed to create room');
    DOM.btnCreateRoom.disabled = false;
    DOM.btnCreateRoom.textContent = 'Create Room';

    // If code collision, try again with new code
    if (err.message && err.message.includes('already in use')) {
      APP.roomCode = generateRoomCode();
      createRoom();
    }
  }
}

function handleIncomingConnection(conn) {
  conn.on('open', () => {
    conn.on('data', (data) => {
      if (data.type === 'join') {
        // Add player
        const player = { name: data.name, peerId: conn.peer, isHost: false };
        APP.onlinePlayers.push(player);
        APP.connections[conn.peer] = conn;

        // Broadcast updated player list to all
        broadcastToPeers({ type: 'playerList', players: APP.onlinePlayers });
        updateLobbyPlayerList();
        updateHostStartButton();
        
        // Host should rebroadcast its media to ensure the new player gets connected
        syncMediaToAllPeers();
        
        showToast(`${data.name} joined!`);
        Haptic.medium();
      }

      if (data.type === 'mediaStatus') {
        // Handle remote player media status changes
        broadcastToPeers(data); // Forward to all peers
      }
    });

    conn.on('close', () => {
      const player = APP.onlinePlayers.find(p => p.peerId === conn.peer);
      APP.onlinePlayers = APP.onlinePlayers.filter(p => p.peerId !== conn.peer);
      delete APP.connections[conn.peer];
      broadcastToPeers({ type: 'playerList', players: APP.onlinePlayers });
      updateLobbyPlayerList();
      updateHostStartButton();
      if (player) {
        showToast(`${player.name} left the game!`);
        if (APP.screen === 'game') {
          APP.players = APP.onlinePlayers.map(p => ({ name: p.name, peerId: p.peerId }));
          renderPlayerCircle();
        }
      }
    });
  });
}

function handleIncomingCall(call) {
  // Answer with our local stream if we have one
  const stream = APP.localStream || APP.localVideoStream;
  call.answer(stream || undefined);

  call.on('stream', (remoteStream) => {
    addRemoteVideo(call.peer, remoteStream);
  });

  call.on('close', () => {
    removeRemoteVideo(call.peer);
  });

  APP.mediaConnections[call.peer] = call;
}

function broadcastToPeers(data) {
  Object.values(APP.connections).forEach(conn => {
    if (conn.open) conn.send(data);
  });
}

function updateLobbyPlayerList() {
  const list = APP.isHost ? DOM.lobbyPlayerList : DOM.joinPlayerList;
  list.innerHTML = '';
  APP.onlinePlayers.forEach(p => {
    const li = document.createElement('li');
    li.textContent = p.name;
    if (p.isHost) {
      const badge = document.createElement('span');
      badge.className = 'host-badge';
      badge.textContent = 'HOST';
      li.appendChild(badge);
    }
    list.appendChild(li);
  });
}

function updateHostStartButton() {
  const canStart = APP.onlinePlayers.length >= MIN_PLAYERS;
  DOM.btnHostStart.disabled = !canStart;
  DOM.btnHostStart.textContent = canStart
    ? 'Start Game'
    : `Need ${MIN_PLAYERS - APP.onlinePlayers.length} more player${MIN_PLAYERS - APP.onlinePlayers.length !== 1 ? 's' : ''}`;
}

function hostStartGame() {
  if (APP.onlinePlayers.length < MIN_PLAYERS) {
    showToast(`Need at least ${MIN_PLAYERS} players`);
    return;
  }

  APP.players = APP.onlinePlayers.map(p => ({ name: p.name, peerId: p.peerId }));
  APP.mode = 'online';
  APP.history = [];
  APP.roundNumber = 0;
  APP.currentRotation = 0;
  DOM.spinnerRotator.style.transform = 'rotate(0deg)';
  DOM.resultOverlay.classList.remove('active');

  // Show game screen with host controls
  DOM.mediaSidebar.classList.remove('hidden');
  DOM.spinHint.textContent = 'Tap arrow to spin';
  DOM.spinHint.classList.remove('hidden');
  DOM.spinWaiting.classList.add('hidden');
  renderHistory();

  // Broadcast game start
  broadcastToPeers({
    type: 'gameStart',
    players: APP.players,
  });

  showScreen('game');
  setTimeout(() => renderPlayerCircle(), 400);
}

// ---- JOINER FUNCTIONS ----

async function joinRoom() {
  const code = DOM.joinCodeInput.value.trim().toUpperCase();
  const name = DOM.joinNameInput.value.trim();

  if (!code || code.length !== 6) {
    showToast('Enter a valid 6-digit room code');
    return;
  }
  if (!name) {
    showToast('Please enter your name');
    return;
  }

  APP.myName = name;
  APP.isHost = false;
  APP.roomCode = code;

  const hostPeerId = 'td-' + code;

  try {
    DOM.btnJoinRoom.disabled = true;
    DOM.btnJoinRoom.textContent = 'Joining…';

    APP.peer = await createPeer(undefined); // Random ID

    // Connect to host
    const conn = APP.peer.connectToPeer
      ? APP.peer.connectToPeer(hostPeerId)
      : APP.peer.connect(hostPeerId, { reliable: true });

    conn.on('open', () => {
      APP.connections[hostPeerId] = conn;
      APP.hostPeerId = hostPeerId;

      // Send join message
      conn.send({ type: 'join', name });

      // Listen for data from host
      conn.on('data', handleDataFromHost);

      conn.on('close', () => {
        showToast('Disconnected from host');
        leaveRoom();
      });

      // Show waiting screen
      DOM.joinStepForm.classList.add('hidden');
      DOM.joinStepWaiting.classList.remove('hidden');
      APP.onlinePlayers = [{ name, peerId: APP.myPeerId, isHost: false }];
      updateLobbyPlayerList();
    });

    conn.on('error', (err) => {
      showToast('Could not connect to room');
      DOM.btnJoinRoom.disabled = false;
      DOM.btnJoinRoom.textContent = 'Join Room';
    });

    // Handle incoming calls (for voice/video)
    APP.peer.on('call', handleIncomingCall);

  } catch (err) {
    showToast(err.message || 'Failed to join room');
    DOM.btnJoinRoom.disabled = false;
    DOM.btnJoinRoom.textContent = 'Join Room';
  }
}

function handleDataFromHost(data) {
  switch (data.type) {
    case 'playerList':
      const oldLen = APP.onlinePlayers.length;
      
      // Check if someone left
      if (APP.onlinePlayers.length > data.players.length && APP.screen === 'game') {
        const remainingIds = data.players.map(p => p.peerId);
        const leftPlayer = APP.onlinePlayers.find(p => !remainingIds.includes(p.peerId));
        if (leftPlayer && leftPlayer.peerId !== APP.myPeerId) {
          showToast(`${leftPlayer.name} left the game!`);
        }
      }

      APP.onlinePlayers = data.players;
      updateLobbyPlayerList();
      
      // If the player list grew, sync media streams to ensure everyone is connected in the mesh
      if (APP.onlinePlayers.length > oldLen) {
         syncMediaToAllPeers();
      }
      
      // Update game board if we are already playing
      if (APP.screen === 'game') {
        APP.players = APP.onlinePlayers.map(p => ({ name: p.name, peerId: p.peerId }));
        renderPlayerCircle();
      }
      break;

    case 'gameStart':
      APP.players = data.players;
      APP.mode = 'online';
      APP.history = [];
      APP.roundNumber = 0;
      APP.currentRotation = 0;
      DOM.spinnerRotator.style.transform = 'rotate(0deg)';
      DOM.resultOverlay.classList.remove('active');

      // Non-host: hide spin hint, show waiting text
      DOM.mediaSidebar.classList.remove('hidden');
      DOM.spinHint.classList.add('hidden');
      DOM.spinWaiting.classList.remove('hidden');
      renderHistory();

      showScreen('game');
      setTimeout(() => renderPlayerCircle(), 400);
      break;

    case 'spin':
      // Replay the spin animation synced
      APP.currentRotation = data.startRotation;
      spin({
        targetIndex: data.targetIndex,
        giverIndex: data.giverIndex,
        isTruth: data.isTruth,
        duration: data.duration || 4000,
      });
      break;

    case 'history':
      APP.history = data.history;
      APP.roundNumber = data.roundNumber;
      renderHistory();
      break;

    case 'mediaStatus':
      // Another player's media status changed
      break;
  }
}

function leaveRoom() {
  if (APP.peer) {
    APP.peer.destroy();
    APP.peer = null;
  }
  APP.connections = {};
  APP.mediaConnections = {};
  APP.onlinePlayers = [];
  APP.roomCode = null;
  APP.isHost = false;

  // Stop media
  stopAllMedia();

  // Reset UI
  DOM.createStepName.classList.remove('hidden');
  DOM.createStepLobby.classList.add('hidden');
  DOM.joinStepForm.classList.remove('hidden');
  DOM.joinStepWaiting.classList.add('hidden');
  DOM.btnCreateRoom.disabled = false;
  DOM.btnCreateRoom.textContent = 'Create Room';
  DOM.btnJoinRoom.disabled = false;
  DOM.btnJoinRoom.textContent = 'Join Room';
  DOM.hostNameInput.value = '';
  DOM.joinCodeInput.value = '';
  DOM.joinNameInput.value = '';

  showScreen('onlineMenu');
}

function copyRoomCode() {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(APP.roomCode).then(() => {
      showToast('Code copied!');
      Haptic.light();
    });
  } else {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = APP.roomCode;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Code copied!');
    Haptic.light();
  }
}

// ==========================================
// SECTION 11: VOICE CHAT (WebRTC)
// ==========================================

async function toggleMic() {
  if (APP.micEnabled) {
    // Turn off
    APP.micEnabled = false;
    DOM.btnMic.classList.remove('active');
    DOM.speakingIndicator.classList.add('hidden');

    if (APP.localStream) {
      APP.localStream.getAudioTracks().forEach(t => t.stop());
      APP.localStream = null;
    }
  } else {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      APP.localStream = stream;
      APP.micEnabled = true;
      DOM.btnMic.classList.add('active');
      DOM.speakingIndicator.classList.remove('hidden');

      // Setup speaking detection
      setupSpeakingDetection(stream);

      // Call all connected peers
      syncMediaToAllPeers();

      Haptic.light();
    } catch (err) {
      showToast('Microphone access denied');
    }
  }
}

function setupSpeakingDetection(stream) {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    let speaking = false;

    function check() {
      if (!APP.micEnabled) {
        DOM.speakingIndicator.classList.add('hidden');
        audioCtx.close();
        return;
      }

      analyser.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;

      if (avg > 20 && !speaking) {
        speaking = true;
        DOM.speakingIndicator.classList.remove('hidden');
      } else if (avg <= 20 && speaking) {
        speaking = false;
        DOM.speakingIndicator.classList.add('hidden');
      }

      requestAnimationFrame(check);
    }

    check();
  } catch (e) {
    // AudioContext not supported, indicator stays static
  }
}

// ==========================================
// SECTION 12: CAMERA (WebRTC)
// ==========================================

async function toggleCamera() {
  if (APP.cameraEnabled) {
    // Turn off
    APP.cameraEnabled = false;
    DOM.btnCamera.classList.remove('active');

    if (APP.localVideoStream) {
      APP.localVideoStream.getTracks().forEach(t => t.stop());
      APP.localVideoStream = null;
    }
    removeLocalVideo();
  } else {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 320, height: 240 },
        audio: false,
      });
      APP.localVideoStream = stream;
      APP.cameraEnabled = true;
      DOM.btnCamera.classList.add('active');

      // Show local preview
      addLocalVideo(stream);

      // Sync active streams
      syncMediaToAllPeers();

      Haptic.light();
    } catch (err) {
      showToast('Camera access denied');
    }
  }
}

function getCombinedStream() {
  const tracks = [];
  if (APP.localStream) tracks.push(...APP.localStream.getTracks());
  if (APP.localVideoStream) tracks.push(...APP.localVideoStream.getTracks());
  return tracks.length > 0 ? new MediaStream(tracks) : null;
}

function syncMediaToAllPeers() {
  if (!APP.peer) return;
  const stream = getCombinedStream();
  const peerIds = APP.onlinePlayers
    .map(p => p.peerId)
    .filter(id => id && id !== APP.myPeerId);

  if (!stream) {
    peerIds.forEach(id => {
      if (APP.mediaConnections[id]) {
        APP.mediaConnections[id].close();
        delete APP.mediaConnections[id];
      }
    });
    return;
  }

  peerIds.forEach(peerId => {
    // Overwrite existing call to this peer with the new combined stream mapping
    if (APP.mediaConnections[peerId]) {
      APP.mediaConnections[peerId].close();
    }
    const call = APP.peer.call(peerId, stream);
    call.on('stream', (remoteStream) => {
      addRemoteVideo(peerId, remoteStream);
    });
    call.on('close', () => {
      removeRemoteVideo(peerId);
    });
    APP.mediaConnections[peerId] = call;
  });
}

function addLocalVideo(stream) {
  DOM.videoGrid.classList.remove('hidden');

  let tile = DOM.videoGrid.querySelector('.video-tile-local');
  if (!tile) {
    tile = document.createElement('div');
    tile.className = 'video-tile video-tile-local';
    const video = document.createElement('video');
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    tile.appendChild(video);
    const label = document.createElement('div');
    label.className = 'video-label';
    label.textContent = 'You';
    tile.appendChild(label);
    DOM.videoGrid.appendChild(tile);
  }

  tile.querySelector('video').srcObject = stream;
}

function removeLocalVideo() {
  const tile = DOM.videoGrid.querySelector('.video-tile-local');
  if (tile) tile.remove();
  if (DOM.videoGrid.children.length === 0) DOM.videoGrid.classList.add('hidden');
}

function addRemoteVideo(peerId, stream) {
  DOM.videoGrid.classList.remove('hidden');

  const tileId = 'video-' + peerId.replace(/[^a-zA-Z0-9]/g, '-');
  let tile = document.getElementById(tileId);
  if (!tile) {
    tile = document.createElement('div');
    tile.className = 'video-tile';
    tile.id = tileId;
    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    tile.appendChild(video);
    const label = document.createElement('div');
    label.className = 'video-label';
    // Find player name
    const player = APP.onlinePlayers.find(p => p.peerId === peerId);
    label.textContent = player ? player.name : 'Player';
    tile.appendChild(label);
    DOM.videoGrid.appendChild(tile);
  }

  tile.querySelector('video').srcObject = stream;
}

function removeRemoteVideo(peerId) {
  const tileId = 'video-' + peerId.replace(/[^a-zA-Z0-9]/g, '-');
  const tile = document.getElementById(tileId);
  if (tile) tile.remove();
  if (DOM.videoGrid.children.length === 0) DOM.videoGrid.classList.add('hidden');
}

function stopAllMedia() {
  if (APP.localStream) {
    APP.localStream.getTracks().forEach(t => t.stop());
    APP.localStream = null;
  }
  if (APP.localVideoStream) {
    APP.localVideoStream.getTracks().forEach(t => t.stop());
    APP.localVideoStream = null;
  }
  Object.values(APP.mediaConnections).forEach(mc => mc.close());
  APP.mediaConnections = {};
  APP.micEnabled = false;
  APP.cameraEnabled = false;
  DOM.btnMic.classList.remove('active');
  DOM.btnCamera.classList.remove('active');
  DOM.speakingIndicator.classList.add('hidden');
  DOM.videoGrid.innerHTML = '';
  DOM.videoGrid.classList.add('hidden');
}

// ==========================================
// SECTION 13: NAVIGATION & HOME
// ==========================================

function goHome() {
  if (APP.isSpinning) return;

  if (APP.peer) {
    APP.peer.destroy();
    APP.peer = null;
  }
  stopAllMedia();
  APP.connections = {};
  APP.mode = null;
  APP.isHost = false;
  APP.players = [];
  APP.onlinePlayers = [];
  APP.roomCode = null;
  APP.currentRotation = 0;

  // Reset online UI
  DOM.createStepName.classList.remove('hidden');
  DOM.createStepLobby.classList.add('hidden');
  DOM.joinStepForm.classList.remove('hidden');
  DOM.joinStepWaiting.classList.add('hidden');
  DOM.btnCreateRoom.disabled = false;
  DOM.btnCreateRoom.textContent = 'Create Room';
  DOM.btnJoinRoom.disabled = false;
  DOM.btnJoinRoom.textContent = 'Join Room';

  closeHistory();
  showScreen('home');
}

// ==========================================
// SECTION 14: EVENT LISTENERS
// ==========================================

function initEventListeners() {
  // ---- HOME ----
  DOM.btnOnline.addEventListener('click', () => {
    Haptic.light();
    showScreen('onlineMenu');
  });

  DOM.btnOffline.addEventListener('click', () => {
    Haptic.light();
    showScreen('offlineSetup');
  });

  // ---- OFFLINE SETUP ----
  DOM.btnMinus.addEventListener('click', () => {
    Haptic.light();
    updatePlayerCount(-1);
  });
  DOM.btnPlus.addEventListener('click', () => {
    Haptic.light();
    updatePlayerCount(1);
  });

  DOM.btnToNames.addEventListener('click', () => {
    Haptic.light();
    generateNameInputs();
    showScreen('names');
  });

  DOM.btnOfflineBack.addEventListener('click', () => {
    Haptic.light();
    showScreen('home');
  });

  // ---- NAMES ----
  DOM.btnNamesBack.addEventListener('click', () => {
    Haptic.light();
    showScreen('offlineSetup');
  });

  DOM.btnStartGame.addEventListener('click', () => {
    Haptic.medium();
    startOfflineGame();
  });

  // ---- ONLINE MENU ----
  DOM.btnCreateGame.addEventListener('click', () => {
    Haptic.light();
    showScreen('createRoom');
  });

  DOM.btnJoinGame.addEventListener('click', () => {
    Haptic.light();
    showScreen('joinRoom');
  });

  DOM.btnOnlineBack.addEventListener('click', () => {
    Haptic.light();
    showScreen('home');
  });

  // ---- CREATE ROOM ----
  DOM.btnCreateRoom.addEventListener('click', () => {
    Haptic.medium();
    createRoom();
  });

  DOM.btnCreateBack.addEventListener('click', () => {
    Haptic.light();
    showScreen('onlineMenu');
  });

  DOM.btnCopyCode.addEventListener('click', copyRoomCode);

  DOM.btnHostStart.addEventListener('click', () => {
    Haptic.strong();
    hostStartGame();
  });

  DOM.btnLeaveRoom.addEventListener('click', () => {
    Haptic.light();
    leaveRoom();
  });

  // ---- JOIN ROOM ----
  DOM.btnJoinRoom.addEventListener('click', () => {
    Haptic.medium();
    joinRoom();
  });

  DOM.btnJoinBack.addEventListener('click', () => {
    Haptic.light();
    showScreen('onlineMenu');
  });

  DOM.btnJoinLeave.addEventListener('click', () => {
    Haptic.light();
    leaveRoom();
  });

  // Auto-uppercase room code input
  DOM.joinCodeInput.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });

  // ---- GAME CONTROLS ----
  DOM.spinnerPivot.addEventListener('click', () => {
    // Determine if user can spin (offline, or online host)
    const canSpin = APP.mode === 'offline' || (APP.mode === 'online' && APP.isHost);
    if (!APP.isSpinning && canSpin) {
      Haptic.medium();
      spin();
    }
  });

  DOM.resultOverlay.addEventListener('click', dismissResult);

  DOM.btnHistory.addEventListener('click', () => {
    Haptic.light();
    openHistory();
  });

  DOM.btnHaptic.addEventListener('click', () => {
    Haptic.toggle();
    Haptic.light();
  });

  DOM.btnHome.addEventListener('click', () => {
    Haptic.light();
    goHome();
  });

  // ---- ONLINE CONTROLS ----
  DOM.btnMic.addEventListener('click', () => toggleMic());
  DOM.btnCamera.addEventListener('click', () => toggleCamera());

  // ---- HISTORY PANEL ----
  DOM.historyBackdrop.addEventListener('click', closeHistory);
  DOM.btnCloseHistory.addEventListener('click', closeHistory);
  DOM.btnClearHistory.addEventListener('click', clearHistory);

  // ---- WINDOW RESIZE ----
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (APP.screen === 'game' && APP.players.length > 0) {
        renderPlayerCircle();
      }
    }, 200);
  });

  // ---- KEYBOARD: Enter to submit ----
  DOM.hostNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') DOM.btnCreateRoom.click();
  });

  DOM.joinCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') DOM.joinNameInput.focus();
  });

  DOM.joinNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') DOM.btnJoinRoom.click();
  });
}

// ==========================================
// SECTION 15: INITIALIZATION
// ==========================================

function init() {
  initEventListeners();
  showScreen('home');

  // Load saved history for offline mode
  try {
    const saved = localStorage.getItem('td_history');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        APP.history = parsed;
        APP.roundNumber = parsed.length;
      }
    }
  } catch (e) {}

  console.log('%c🎯 Truth & Dare Spinner loaded!', 'font-size:16px; font-weight:bold;');
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
