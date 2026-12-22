const $ = id => document.getElementById(id);
let rows, cols, mines, board, gameOver, started, timer, timerId, flagMode = false, hint;

const format = t => String(Math.floor(t/60)).padStart(2,'0') + ':' + String(t%60).padStart(2,'0');
const around = (r,c) => {
  const list = [];
  for(let y=r-1; y<=r+1; y++) for(let x=c-1; x<=c+1; x++)
    if((y!==r || x!==c) && board[y] && board[y][x]) list.push(board[y][x]);
  return list;
};

function startGame(){
  [rows, cols, mines] = config();
  board = Array.from({length:rows}, (_,r) => Array.from({length:cols}, (_,c) => ({r,c})));
  gameOver = started = false;
  hint = null;
  timer = 0;
  clearInterval(timerId);
  showTime();
  $('status').hidden = true;
  render();
}

// bom dipasang setelah klik pertama, jadi klik pertama selalu aman
function placeMines(first){
  const safe = [first, ...around(first.r, first.c)];
  let placed = 0;
  while(placed < mines){
    const cell = board[Math.floor(Math.random()*rows)][Math.floor(Math.random()*cols)];
    if(!cell.mine && !safe.includes(cell)){ cell.mine = true; placed++; }
  }
  board.flat().forEach(d => d.n = around(d.r,d.c).filter(x => x.mine).length);
  // angka misteri: sebagian angka tampil sebagai "?"
  const share = level.n > 25 ? 0.05 + 0.20 * (level.n - 26) / 74 : 0;
  const numbered = board.flat().filter(d => !d.mine && d.n && d !== first).sort(() => Math.random() - 0.5);
  numbered.slice(0, Math.round(numbered.length * share)).forEach(d => d.secret = true);
  started = true;
  timerId = setInterval(tick, 1000);
}

// batas waktu mulai level 11: dari 4 detik per kotak aman, turun jadi 2 detik
function limit(){
  if(!level.n || level.n <= 10) return 0;
  return Math.round((rows * cols - mines) * (4 - 2 * (level.n - 11) / 89));
}
function showTime(){ $('timer').textContent = format(limit() ? Math.max(0, limit() - timer) : timer); }
function spend(seconds){
  timer += seconds;
  showTime();
  if(limit() && timer >= limit()){ finish(false, '⏰ Time\'s Up'); render(); }
}
function tick(){ if($('shop').hidden) spend(1); } // waktu berhenti saat beli hint

function reveal(d){
  if(d.open || d.flag || gameOver) return;
  if(!started) placeMines(d);
  d.open = true;
  if(d.mine) return finish(false);
  if(d.n === 0) around(d.r,d.c).forEach(reveal);
}

function finish(win, lost = '💥 Game Over'){
  gameOver = true;
  clearInterval(timerId);
  if(!win) board.flat().forEach(d => { if(d.mine) d.open = true; });
  let reward = 0;
  if(win){
    reward = level.n ? 50 : {easy:10, medium:30, hard:80}[level.key];
    save('money', read('money', 500) + reward);
    refreshWallet();
  }
  $('statusText').textContent = win ? `🎉 You Win! +${reward}` : lost;
  if(win && level.n) save('unlocked', Math.max(unlocked(), Math.min(100, level.n + 1)));
  $('again').textContent = win && level.n && level.n < 100 ? 'Next Level' : 'Play Again';
  $('status').hidden = false;
}

function play(d, flag){
  if(gameOver) return;
  hint = null;
  if(d.open){
    if(d.secret) return;
    // ketuk angka: buka sekitarnya kalau jumlah bendera sudah pas
    const near = around(d.r,d.c);
    if(d.n && near.filter(x => x.flag).length === d.n) near.forEach(reveal);
  } else if(flag) d.flag = !d.flag;
  else reveal(d);
  if(!gameOver && started && board.flat().filter(x => x.open).length === rows*cols - mines) finish(true);
  render();
}

function useHint(){
  if(gameOver) return;
  setMode(false); // kotak hint aman, jadi otomatis pindah ke Dig
  if(hint) return; // hint masih tampil, jangan potong lagi
  if(read('hints', 0) < 1) return openShop();
  save('hints', read('hints', 0) - 1);
  refreshWallet();
  // awal game: cukup tandai kotak yang disarankan, jangan dibuka
  if(!started){ hint = board[Math.floor(rows/2)][Math.floor(cols/2)]; return render(); }
  const safe = board.flat().filter(d => !d.mine && !d.open);
  // utamakan kotak di sebelah angka yang sudah terbuka
  hint = safe.find(d => around(d.r,d.c).some(x => x.open)) || safe[0];
  render();
}

function render(){
  const el = $('board');
  // kotak dipakai ulang, hanya dibuat ulang kalau ukuran papan berubah
  if(el.children.length !== rows*cols) el.innerHTML = '';
  el.style.setProperty('--cols', cols);
  el.style.setProperty('--rows', rows);
  el.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  board.flat().forEach((d, i) => {
    const cell = el.children[i] || el.appendChild(document.createElement('div'));
    cell.className = 'cell';
    cell.textContent = '';
    if(d.open){
      cell.classList.add('open', d.mine ? 'mine' : 'n' + d.n);
      const hidden = !gameOver && d.secret;
      if(hidden) cell.className = 'cell open';
      cell.textContent = d.mine ? '💣' : hidden ? '?' : d.n || '';
    } else if(d.flag){ cell.classList.add('flag'); cell.textContent = '🚩'; }
    if(d === hint) cell.classList.add('hint');
    cell.onclick = () => play(d, flagMode);
    cell.oncontextmenu = e => { e.preventDefault(); if(!d.open) play(d, true); };
  });
  $('mineCount').textContent = mines - board.flat().filter(d => d.flag).length;
}

function setMode(flag){
  flagMode = flag;
  $('flagBtn').classList.toggle('active', flag);
  $('digBtn').classList.toggle('active', !flag);
}

$('flagBtn').onclick = () => setMode(true);
$('digBtn').onclick = () => setMode(false);
$('hintBtn').onclick = useHint;
$('again').onclick = () => {
  if($('again').textContent === 'Next Level') level = {n: level.n + 1};
  startGame();
};
document.querySelector('h1').onclick = startGame;
$('newBtn').onclick = startGame;
// animasi saat New dan Hint diklik
['newBtn','hintBtn'].forEach(id => $(id).addEventListener('click', () => {
  const btn = $(id);
  btn.classList.remove('tap');
  void btn.offsetWidth; // supaya animasi bisa diulang
  btn.classList.add('tap');
}));

// ===== menu =====
const REGULAR = {easy:[9,9,10,'Easy'], medium:[12,12,25,'Medium'], hard:[14,14,40,'Hard']};
let level = {key:'easy'};

function unlocked(){ return Number(localStorage.getItem('ms_unlocked')) || 1; }

// chapter: papan 7x7 sampai 15x15, bom dari 12% sampai 32%
function config(){
  if(!level.n){
    const [r,c,m,name] = REGULAR[level.key];
    $('levelName').textContent = name;
    return [r,c,m];
  }
  const size = 7 + Math.floor((level.n - 1) / 12);
  $('levelName').textContent = 'Lv ' + level.n + (level.n > 25 ? ' ❓' : '');
  return [size, size, Math.round(size * size * (0.12 + 0.20 * (level.n - 1) / 99))];
}

function show(screen){
  clearInterval(timerId);
  $('status').hidden = true;
  ['login','menu','regular','chapter','game'].forEach(id => $(id).hidden = id !== screen);
  if(screen === 'chapter') drawMap();
}

function play_level(next){
  level = next;
  show('game');
  setMode(false);
  startGame();
}

function drawMap(){
  const map = $('map');
  map.innerHTML = '';
  const max = unlocked();
  for(let n = 100; n >= 1; n--){
    const btn = document.createElement('button');
    btn.className = 'step' + (n < max ? ' done' : n === max ? ' now' : ' locked');
    btn.style.setProperty('--x', Math.round(Math.sin(n * 0.8) * 90) + 'px');
    btn.textContent = n > max ? '🔒' + n : n;
    // hiasan taman di sisi yang berlawanan dengan batu
    const deco = document.createElement('i');
    deco.textContent = ['🌳','🌷','🌿','🌼','🍄','🌻','🪨','🦋'][n % 8];
    deco.style.left = Math.sin(n * 0.8) > 0 ? '-90px' : '130px';
    // bunga & daun bergoyang, kupu-kupu terbang, batu diam
    deco.className = n % 8 === 7 ? 'fly' : n % 8 === 6 ? '' : 'sway';
    deco.style.animationDelay = -(n % 5) * 0.4 + 's';
    btn.appendChild(deco);
    btn.disabled = n > max;
    btn.onclick = () => play_level({n});
    map.appendChild(btn);
  }
  map.querySelector('.now').scrollIntoView({block:'center'});
}

document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
document.querySelectorAll('[data-level]').forEach(b => b.onclick = () => play_level({key:b.dataset.level}));
$('gameBack').onclick = $('back').onclick = () => show(level.n ? 'chapter' : 'menu');

// ===== profil, uang, dan hint =====
function read(key, start){ const v = localStorage.getItem('ms_' + key); return v === null ? start : Number(v); }
function save(key, value){ localStorage.setItem('ms_' + key, value); sync(); }

// ===== database =====
const api = body => fetch('/api/game', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
let token = null, syncId;
function sync(){
  clearTimeout(syncId);
  syncId = setTimeout(() => {
    if(token) api({action:'save', token, money:read('money', 500), hints:read('hints', 0), unlocked:unlocked()}).catch(() => {});
  }, 300);
}

function refreshWallet(){
  $('money').textContent = $('shopMoney').textContent = read('money', 500).toLocaleString('en-US');
  $('hintCount').textContent = read('hints', 0);
  $('hintBtn').lastChild.textContent = 'Hint (' + read('hints', 0) + ')';
  $('buy').disabled = read('money', 500) < 100;
  $('buy').textContent = $('buy').disabled ? 'Not enough money' : 'Buy';
}
function openShop(){ refreshWallet(); $('shop').hidden = false; }

$('addHint').onclick = openShop;
$('shopClose').onclick = () => $('shop').hidden = true;
$('buy').onclick = () => {
  if(read('money', 500) < 100) return;
  save('money', read('money', 500) - 100);
  save('hints', read('hints', 0) + 1);
  refreshWallet();
};
$('playerName').value = localStorage.getItem('ms_name') || '';
refreshWallet();

// ===== halaman masuk =====
$('loginName').value = localStorage.getItem('ms_name') || '';
$('loginBtn').textContent = 'Log In / Sign Up';

$('loginForm').onsubmit = async e => {
  e.preventDefault();
  $('loginMsg').textContent = '';
  $('loginBtn').disabled = true;
  try {
    const res = await api({action:'login', name:$('loginName').value.trim(), pass:$('loginPass').value});
    const data = await res.json();
    if(!res.ok) throw new Error(data.error);
    token = data.token;
    ['name','money','hints','unlocked'].forEach(k => localStorage.setItem('ms_' + k, data[k]));
    $('playerName').value = data.name;
    $('loginPass').value = '';
    refreshWallet();
    show('menu');
  } catch(err) {
    $('loginMsg').textContent = err.message === 'Wrong name or password.' ? err.message : 'Cannot reach the server.';
  }
  $('loginBtn').disabled = false;
};
