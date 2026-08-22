// ============================================================
//  HomePilot — Wi-Fi Appliance Controller
//  app.js
//  Final Year Project · University of Benin · 2026
// ============================================================

// ── Application State ─────────────────────────────────────────
const S = {
  connected:  false,
  connecting: false,
  ip:         '192.168.1.45',
  uptime:     0,
  uptimeTimer: null,
  pollTimer:   null,
  rt:          0,
  appliances: [
    { id: 1, name: 'Living Room Light', sub: 'Relay Ch. 1  ·  GPIO D1', icon: '💡', on: false, watts: 60  },
    { id: 2, name: 'Bedroom Fan',       sub: 'Relay Ch. 2  ·  GPIO D2', icon: '🌀', on: false, watts: 75  },
    { id: 3, name: 'Power Socket 1',    sub: 'Relay Ch. 3  ·  GPIO D3', icon: '🔌', on: false, watts: 100 },
    { id: 4, name: 'Power Socket 2',    sub: 'Relay Ch. 4  ·  GPIO D4', icon: '🔌', on: false, watts: 100 },
  ],
  log: [],
};

// ── Utility Functions ─────────────────────────────────────────

/**
 * Shorthand to get a DOM element by ID.
 */
const $ = id => document.getElementById(id);

/**
 * Returns the current time as a HH:MM:SS string.
 */
const nowStr = () => new Date().toTimeString().slice(0, 8);

/**
 * Returns a random integer between min and max (inclusive).
 */
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

/**
 * Simulates a realistic HTTP response time (185–295ms),
 * consistent with values reported in the literature for
 * ESP8266-based local Wi-Fi appliance control systems.
 */
const fakeRt = () => rand(185, 295);


// ── Activity Log ──────────────────────────────────────────────

/**
 * Adds a new entry to the activity log.
 * @param {string} msg  - The log message to display.
 * @param {string} type - Entry type: 'sys', 'on', or 'off'.
 */
function log(msg, type = 'sys') {
  S.log.unshift({ time: nowStr(), msg, type });
  if (S.log.length > 60) S.log.pop();   // Keep log capped at 60 entries
  renderLog();
}

/**
 * Renders all current log entries to the DOM.
 */
function renderLog() {
  const el = $('log-body');
  el.innerHTML = S.log.map(entry => `
    <div class="log-row ${entry.type}">
      <span class="log-time">${entry.time}</span>
      <span class="log-msg">${entry.msg}</span>
      <span class="log-tag ${entry.type}">${entry.type.toUpperCase()}</span>
    </div>
  `).join('');
}

/**
 * Clears all log entries and adds a system confirmation.
 */
function clearLog() {
  S.log = [];
  renderLog();
  log('Log cleared', 'sys');
}


// ── Stats Display ─────────────────────────────────────────────

/**
 * Updates the four stat cards (active count, load in watts,
 * response time, and uptime) based on current application state.
 */
function updateStats() {
  const activeCount = S.appliances.filter(a => a.on).length;
  const totalWatts  = S.appliances.filter(a => a.on).reduce((sum, a) => sum + a.watts, 0);

  $('stat-on').textContent    = activeCount;
  $('stat-watts').textContent = totalWatts + 'W';
  $('stat-rt').textContent    = S.connected ? S.rt + 'ms' : '--';

  $('log-rt-display').innerHTML = S.connected
    ? `Last response: <span>${S.rt}ms</span> · All channels nominal`
    : '';
}

/**
 * Increments the uptime counter by 1 second and
 * updates the uptime display in HH:MM:SS format.
 * Called by setInterval every 1000ms after connection.
 */
function tickUptime() {
  S.uptime++;
  const h   = String(Math.floor(S.uptime / 3600)).padStart(2, '0');
  const m   = String(Math.floor((S.uptime % 3600) / 60)).padStart(2, '0');
  const sec = String(S.uptime % 60).padStart(2, '0');
  $('stat-uptime').textContent = `${h}:${m}:${sec}`;
}


// ── Connection Management ─────────────────────────────────────

/**
 * Updates all connection-related UI elements to reflect
 * the current connection status.
 * @param {string} status - 'connected', 'connecting', or 'disconnected'.
 */
function setConnUI(status) {
  const badge = $('conn-badge');
  const dot   = $('conn-dot');
  const label = $('conn-label');
  const ip    = $('conn-ip');
  const btn   = $('conn-btn');

  badge.className = `conn-badge ${status}`;
  dot.className   = `dot ${status}`;

  if (status === 'connected') {
    label.textContent           = 'Connected';
    ip.textContent              = S.ip;
    btn.textContent             = 'Disconnect';
    btn.className               = 'btn-connect danger';
    btn.onclick                 = disconnect;
    $('footer-ip').innerHTML    = `IP: ${S.ip}<br>Port: 80`;
    $('log-foot-left').textContent = `Connected · ${S.ip}:80`;

  } else if (status === 'connecting') {
    label.textContent = 'Connecting...';
    ip.textContent    = '';
    btn.textContent   = 'Cancel';
    btn.className     = 'btn-connect danger';
    btn.onclick       = disconnect;

  } else {
    label.textContent              = 'Offline';
    ip.textContent                 = '';
    btn.textContent                = 'Connect to ESP8266';
    btn.className                  = 'btn-connect';
    btn.onclick                    = connect;
    $('footer-ip').innerHTML       = `IP: —<br>Port: 80`;
    $('log-foot-left').textContent = 'Awaiting connection...';
  }
}

/**
 * Initiates a simulated connection to the ESP8266 HTTP server.
 * In a real deployment, this would simply verify that the
 * device at S.ip:80 is reachable via a GET /status request.
 * The staged timeouts here simulate the actual network handshake
 * and HTTP server discovery sequence.
 */
function connect() {
  if (S.connected || S.connecting) return;

  S.connecting = true;
  setConnUI('connecting');
  log('Initiating Wi-Fi handshake...', 'sys');

  setTimeout(() => log(`Scanning for ESP8266 on ${S.ip}...`, 'sys'), 600);
  setTimeout(() => log(`HTTP server found at ${S.ip}:80`, 'sys'), 1300);

  setTimeout(() => {
    S.connected  = true;
    S.connecting = false;
    S.rt         = fakeRt();

    log(`Connection established · ${S.rt}ms`, 'sys');
    setConnUI('connected');
    updateStats();
    renderCards();

    // Start uptime counter
    S.uptimeTimer = setInterval(tickUptime, 1000);

    // Simulate periodic status polling (every 2 seconds),
    // replicating the GET /status request the real interface would send.
    S.pollTimer = setInterval(() => {
      S.rt = fakeRt();
      updateStats();
    }, 2000);

  }, 2100);
}

/**
 * Disconnects from the ESP8266 and resets all timers and state.
 */
function disconnect() {
  S.connected  = false;
  S.connecting = false;

  clearInterval(S.uptimeTimer);
  clearInterval(S.pollTimer);

  S.uptime = 0;
  $('stat-uptime').textContent = '00:00:00';

  setConnUI('disconnected');
  log('Disconnected from ESP8266', 'sys');
  updateStats();
  renderCards();
}


// ── Appliance Control ─────────────────────────────────────────

/**
 * Sends a simulated HTTP command to turn an appliance on or off.
 * In a real deployment this would call:
 *   fetch(`http://${S.ip}/relay${id}/${cmd}`)
 * and await a JSON response before updating state.
 *
 * @param {number}  id     - Relay channel ID (1–4).
 * @param {boolean} turnOn - true = ON, false = OFF.
 */
function control(id, turnOn) {
  if (!S.connected) {
    toast('Connect to the system first!');
    return;
  }

  const appliance = S.appliances.find(a => a.id === id);
  if (!appliance || appliance.on === turnOn) return;

  const rt  = fakeRt();
  const cmd = turnOn ? 'on' : 'off';
  const url = `http://${S.ip}/relay${id}/${cmd}`;
  S.rt      = rt;

  // Log the outgoing HTTP request
  log(`GET ${url}`, 'sys');

  // Simulate network round-trip before updating state
  setTimeout(() => {
    appliance.on = turnOn;
    log(
      `${appliance.name} turned ${turnOn ? 'ON' : 'OFF'} · ${rt}ms · 200 OK`,
      turnOn ? 'on' : 'off'
    );
    updateStats();
    renderCards();
  }, rt);
}

/**
 * Turns all appliances ON sequentially with small random delays,
 * simulating the staggered relay activation that would occur in
 * a real multi-channel system.
 */
function masterOn() {
  if (!S.connected) {
    toast('Connect to the system first!');
    return;
  }

  log('Master ON — activating all relay channels...', 'sys');

  S.appliances.forEach(appliance => {
    if (!appliance.on) {
      setTimeout(() => {
        appliance.on = true;
        log(`${appliance.name} → ON · ${fakeRt()}ms`, 'on');
        updateStats();
        renderCards();
      }, rand(80, 500));
    }
  });
}

/**
 * Turns all appliances OFF sequentially with small random delays.
 */
function masterOff() {
  if (!S.connected) {
    toast('Connect to the system first!');
    return;
  }

  log('Master OFF — deactivating all relay channels...', 'sys');

  S.appliances.forEach(appliance => {
    if (appliance.on) {
      setTimeout(() => {
        appliance.on = false;
        log(`${appliance.name} → OFF · ${fakeRt()}ms`, 'off');
        updateStats();
        renderCards();
      }, rand(80, 400));
    }
  });
}


// ── Card Rendering ────────────────────────────────────────────

/**
 * Renders all four appliance cards into the grid container.
 * Called on load and after every state change.
 */
function renderCards() {
  $('grid').innerHTML = S.appliances.map(a => `
    <div class="card ${a.on ? 'on' : ''}" id="card-${a.id}">

      <div class="card-top">
        <div class="appliance-icon">${a.icon}</div>
        <div class="status-tag ${a.on ? 'on' : 'off'}">${a.on ? 'ON' : 'OFF'}</div>
      </div>

      <div class="card-name">${a.name}</div>
      <div class="card-sub">${a.sub}</div>

      <div class="power-wrap">
        <div class="power-meta">
          <span>Power Draw</span>
          <span>${a.on ? a.watts + 'W' : '0W'}</span>
        </div>
        <div class="power-track">
          <div class="power-fill" style="width: ${a.on ? '100' : '0'}%"></div>
        </div>
      </div>

      <div class="card-controls">
        <button
          class="btn-ctrl btn-on ${a.on ? 'active' : ''}"
          onclick="control(${a.id}, true)">
          ▶ Turn On
        </button>
        <button
          class="btn-ctrl btn-off ${!a.on ? 'active' : ''}"
          onclick="control(${a.id}, false)">
          ■ Turn Off
        </button>
      </div>

    </div>
  `).join('');
}


// ── Toast Notification ────────────────────────────────────────

/**
 * Displays a brief toast notification at the bottom of the screen.
 * @param {string} msg - Message to display.
 */
function toast(msg) {
  const t = $('toast');
  t.textContent  = msg;
  t.style.opacity = '1';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2400);
}


// ── Initialisation ────────────────────────────────────────────

/**
 * Runs on page load. Sets the initial UI state and
 * populates the activity log with boot messages.
 */
(function init() {
  renderCards();
  updateStats();
  setConnUI('disconnected');

  setTimeout(() => log('HomePilot loaded · ESP8266 Controller v1.0', 'sys'), 200);
  setTimeout(() => log(`Target device: ${S.ip}:80`, 'sys'), 550);
  setTimeout(() => log('Press "Connect to ESP8266" to begin', 'sys'), 900);
})();
