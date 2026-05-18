// ===== WEXIS CLIENT APP =====
const API = '/api';
let token = localStorage.getItem('wexis_token');
let currentUser = null;

// ===== API HELPER =====
async function api(method, endpoint, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + endpoint, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка');
  return data;
}

// ===== PRELOADER =====
setTimeout(() => {
  const pre = document.getElementById('preloader');
  pre.style.transition = 'opacity .5s';
  pre.style.opacity = '0';
  setTimeout(() => pre.style.display = 'none', 500);
}, 2000);

// ===== NAVIGATION =====
function goTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  window.scrollTo(0, 0);
  if (page === 'dashboard') initDashboard();
  if (page === 'landing') { setTimeout(initReveal, 100); setTimeout(initCounters, 100); }
}

function scrollToEl(id) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); }

// ===== AUTH =====
async function doLogin() {
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value;
  hideErrors();
  if (!username) { showErr('err-login-user'); return; }
  if (!password) { showErr('err-login-pass'); return; }
  try {
    const data = await api('POST', '/auth/login', { username, password });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('wexis_token', token);
    updateNav(true);
    notify('success', '✓', 'Добро пожаловать, ' + currentUser.username);
    goTo('dashboard');
  } catch (e) {
    showErr('err-login-pass');
    notify('error', 'Ошибка', e.message);
  }
}

async function doRegister() {
  const username = document.getElementById('reg-user').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-pass').value;
  hideErrors();
  if (username.length < 3) { showErr('err-reg-user'); return; }
  if (!email.includes('@')) { showErr('err-reg-email'); return; }
  if (password.length < 6) { showErr('err-reg-pass'); return; }
  try {
    const data = await api('POST', '/auth/register', { username, email, password });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('wexis_token', token);
    updateNav(true);
    notify('success', '✓', 'Аккаунт создан!');
    goTo('dashboard');
  } catch (e) {
    notify('error', 'Ошибка', e.message);
  }
}

function doLogout() {
  token = null;
  currentUser = null;
  localStorage.removeItem('wexis_token');
  updateNav(false);
  notify('info', '👋', 'До встречи');
  goTo('landing');
}

function updateNav(loggedIn) {
  document.getElementById('nav-auth').style.display = loggedIn ? 'none' : 'flex';
  document.getElementById('nav-user').style.display = loggedIn ? 'flex' : 'none';
}

function showErr(id) { document.getElementById(id).classList.add('show'); }
function hideErrors() { document.querySelectorAll('.form-err').forEach(e => e.classList.remove('show')); }

// ===== DASHBOARD =====
async function initDashboard() {
  if (!token) { goTo('login'); return; }
  try {
    const data = await api('GET', '/user/me');
    currentUser = data.user;
  } catch (e) {
    token = null; localStorage.removeItem('wexis_token');
    goTo('login'); return;
  }

  const u = currentUser;
  const planNames = { lifetime: 'Навсегда', '90': '90 дней', '30': '30 дней' };
  document.getElementById('cab-uid').textContent = u.id;
  document.getElementById('cab-login').textContent = u.username;
  document.getElementById('cab-email').textContent = u.email;
  document.getElementById('cab-hwid').textContent = u.hwid || 'Не привязан';
  document.getElementById('cab-sub').textContent = u.plan ? planNames[u.plan] || u.plan : 'Нет подписки';
  document.getElementById('cab-date').textContent = u.created_at ? u.created_at.split('T')[0] : '—';
}

// ===== ACTIVATE KEY =====
async function activateKey() {
  const code = document.getElementById('cab-key').value.trim();
  if (!code) { notify('error', 'Ошибка', 'Введите ключ'); return; }
  try {
    const data = await api('POST', '/user/activate', { code });
    notify('success', '✓', data.message);
    document.getElementById('cab-key').value = '';
    initDashboard();
  } catch (e) {
    notify('error', 'Ошибка', e.message);
  }
}

// ===== RESET HWID =====
function showResetHwid() { document.getElementById('hwid-modal').classList.add('open'); }
function closeHwidModal() { document.getElementById('hwid-modal').classList.remove('open'); }
async function doResetHwid() {
  const code = document.getElementById('hwid-reset-key').value.trim();
  if (!code) { notify('error', 'Ошибка', 'Введите ключ'); return; }
  try {
    const data = await api('POST', '/user/reset-hwid', { code });
    notify('success', '✓', data.message);
    closeHwidModal();
    document.getElementById('hwid-reset-key').value = '';
    initDashboard();
  } catch (e) {
    notify('error', 'Ошибка', e.message);
  }
}

// ===== CHANGE PASSWORD =====
function showChangePass() { document.getElementById('pass-modal').classList.add('open'); }
function closePassModal() { document.getElementById('pass-modal').classList.remove('open'); }
async function doChangePass() {
  const password = document.getElementById('new-pass-input').value;
  if (password.length < 6) { notify('error', 'Ошибка', 'Минимум 6 символов'); return; }
  try {
    await api('POST', '/user/change-password', { password });
    notify('success', '✓', 'Пароль изменён');
    closePassModal();
    document.getElementById('new-pass-input').value = '';
  } catch (e) {
    notify('error', 'Ошибка', e.message);
  }
}

// ===== BUY MODAL =====
function openBuyModal(name, price, plan) {
  if (!token) { goTo('login'); return; }
  document.getElementById('modal-title').textContent = 'Покупка: ' + name;
  document.getElementById('modal-plan').textContent = name;
  document.getElementById('modal-price').textContent = price;
  document.getElementById('modal-overlay').classList.add('open');
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); }
function confirmPurchase() {
  closeModal();
  notify('info', 'Оплата', 'Перейдите на FunPay для покупки ключа');
}

// ===== NOTIFICATION =====
let notifTimer;
function notify(type, title, msg) {
  const n = document.getElementById('notif');
  document.getElementById('notif-icon').className = 'notif-icon ' + type;
  document.getElementById('notif-icon').textContent = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';
  document.getElementById('notif-title').textContent = title;
  document.getElementById('notif-msg').textContent = msg;
  n.classList.add('show');
  clearTimeout(notifTimer);
  notifTimer = setTimeout(() => n.classList.remove('show'), 3000);
}

// ===== WEBGL WAVE SHADER =====
function initWaveShader() {
  const canvas = document.getElementById('wave-canvas');
  if (!canvas) return;
  const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  if (!gl) return;
  function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; gl.viewport(0, 0, canvas.width, canvas.height); }
  resize(); window.addEventListener('resize', resize);
  const vs = `attribute vec2 a_position;void main(){gl_Position=vec4(a_position,0.0,1.0);}`;
  const fs = `precision highp float;uniform float u_time;uniform vec2 u_resolution;
float wave(vec2 p,float t){float w=0.0;w+=sin(p.x*2.0+t*0.7)*0.4;w+=sin(p.y*1.8+t*0.5)*0.35;w+=sin((p.x+p.y)*1.5+t*0.9)*0.25;w+=sin((p.x-p.y)*2.5+t*1.1)*0.15;w+=sin(p.x*4.0+p.y*3.0+t*1.3)*0.08;return w;}
vec3 getNormal(vec2 p,float t){float e=0.01;float h=wave(p,t);return normalize(vec3(-(wave(p+vec2(e,0.0),t)-h)/e,1.0,-(wave(p+vec2(0.0,e),t)-h)/e));}
void main(){vec2 uv=gl_FragCoord.xy/u_resolution.xy;vec2 p=(uv-0.5)*vec2(u_resolution.x/u_resolution.y,1.0)*4.0;float t=u_time*0.6;vec3 n=getNormal(p,t);vec3 v=normalize(vec3(0.0,1.0,0.5));vec3 l=normalize(vec3(0.4,1.0,0.3));float d=max(dot(n,l),0.0)*0.6;float s=pow(max(dot(n,normalize(l+v)),0.0),40.0)*0.7;float f=pow(1.0-max(dot(n,v),0.0),4.0)*0.3;vec3 c=vec3(0.02)+vec3(0.12)*d+vec3(0.25,0.25,0.3)*s+vec3(0.06,0.06,0.08)*f;c=mix(vec3(0.02),c,smoothstep(3.5,1.5,length(p)));gl_FragColor=vec4(c,1.0);}`;
  function mkS(t,src){const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);return s;}
  const prog=gl.createProgram();gl.attachShader(prog,mkS(gl.VERTEX_SHADER,vs));gl.attachShader(prog,mkS(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);gl.useProgram(prog);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  const a=gl.getAttribLocation(prog,'a_position');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  const uT=gl.getUniformLocation(prog,'u_time'),uR=gl.getUniformLocation(prog,'u_resolution');
  let st=Date.now();
  (function r(){gl.uniform1f(uT,(Date.now()-st)/1000);gl.uniform2f(uR,canvas.width,canvas.height);gl.drawArrays(gl.TRIANGLES,0,6);requestAnimationFrame(r);})();
}

// ===== REVEAL =====
function initReveal() {
  const obs = new IntersectionObserver(e => { e.forEach(x => { if (x.isIntersecting) { x.target.classList.add('visible'); obs.unobserve(x.target); } }); }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

// ===== COUNTERS =====
function initCounters() {
  const obs = new IntersectionObserver(e => { e.forEach(x => { if (!x.isIntersecting) return; const el = x.target, t = parseInt(el.dataset.target); let c = 0; const s = t / 50; const i = setInterval(() => { c = Math.min(c + s, t); el.textContent = Math.floor(c).toLocaleString('ru'); if (c >= t) clearInterval(i); }, 20); obs.unobserve(el); }); }, { threshold: 0.5 });
  document.querySelectorAll('.stat-num[data-target]').forEach(c => obs.observe(c));
}

// ===== 3D TILT =====
function initTilt() {
  document.querySelectorAll('.feat-card, .price-card, .review-card').forEach(card => {
    let dragging = false, sx, sy, crx = 0, cry = 0;
    const m = card.style.transform.match(/rotateX\(([-\d.]+)deg\)/); if (m) crx = parseFloat(m[1]);
    const m2 = card.style.transform.match(/rotateY\(([-\d.]+)deg\)/); if (m2) cry = parseFloat(m2[1]);
    card.addEventListener('mousedown', e => { dragging = true; sx = e.clientX; sy = e.clientY; card.style.transition = 'box-shadow .3s'; e.preventDefault(); });
    window.addEventListener('mousemove', e => { if (!dragging) return; card.style.transform = `perspective(800px) rotateX(${crx - (e.clientY - sy) * 0.15}deg) rotateY(${cry + (e.clientX - sx) * 0.15}deg) scale3d(1.02,1.02,1.02)`; });
    window.addEventListener('mouseup', e => { if (!dragging) return; dragging = false; cry += (e.clientX - sx) * 0.15; crx -= (e.clientY - sy) * 0.15; card.style.transition = 'transform .6s cubic-bezier(0.4,0,0.2,1), box-shadow .3s'; card.style.transform = `perspective(800px) rotateX(${crx}deg) rotateY(${cry}deg)`; });
  });
}

// ===== CURSOR PARTICLES =====
function initCursorParticles() {
  const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;z-index:9990;pointer-events:none;'; document.body.appendChild(c);
  const ctx = c.getContext('2d'); let ps = [], px = 0, py = 0;
  function rs() { c.width = window.innerWidth; c.height = window.innerHeight; } rs(); window.addEventListener('resize', rs);
  document.addEventListener('mousemove', e => { const dx = e.clientX - px, dy = e.clientY - py, sp = Math.sqrt(dx * dx + dy * dy); px = e.clientX; py = e.clientY; if (sp > 3) for (let i = 0; i < Math.min(Math.floor(sp / 5), 3); i++) ps.push({ x: px + (Math.random() - .5) * 6, y: py + (Math.random() - .5) * 6, vx: (Math.random() - .5) * .8 - dx * .02, vy: (Math.random() - .5) * .8 - dy * .02, l: 1, d: .02 + Math.random() * .015, s: Math.random() * 2 + 1 }); });
  (function a() { ctx.clearRect(0, 0, c.width, c.height); ps = ps.filter(p => p.l > 0); ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.vx *= .98; p.vy *= .98; p.l -= p.d; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * p.l, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${p.l * .5})`; ctx.fill(); }); if (ps.length > 150) ps = ps.slice(-150); requestAnimationFrame(a); })();
}

// ===== CHAT WIDGET =====
const BOT_REPLIES = ['Понял, разберёмся!', 'Передаю оператору.', 'Решится за 5–10 минут.', 'Проверь секцию HWID.', 'Патч скоро.', 'Отключи антивирус.'];
let botIdx = 0;
function toggleChat() { document.getElementById('chat-popup').classList.toggle('open'); }
function sendWidgetMsg() {
  const inp = document.getElementById('widget-input'); const msg = inp.value.trim(); if (!msg) return; inp.value = '';
  const msgs = document.getElementById('widget-msgs');
  msgs.innerHTML += `<div class="msg user"><div class="bubble">${msg.replace(/</g,'&lt;')}</div></div>`;
  msgs.scrollTop = msgs.scrollHeight;
  setTimeout(() => { msgs.innerHTML += `<div class="msg bot"><div class="bubble">${BOT_REPLIES[botIdx++ % BOT_REPLIES.length]}</div></div>`; msgs.scrollTop = msgs.scrollHeight; }, 800 + Math.random() * 600);
}

// ===== INIT =====
window.addEventListener('DOMContentLoaded', async () => {
  initWaveShader();
  initReveal();
  initCounters();
  initTilt();
  initCursorParticles();

  // Check if logged in
  if (token) {
    try {
      const data = await api('GET', '/user/me');
      currentUser = data.user;
      updateNav(true);
    } catch { token = null; localStorage.removeItem('wexis_token'); updateNav(false); }
  } else { updateNav(false); }
});
