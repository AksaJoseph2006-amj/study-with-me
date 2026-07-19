'use strict';
/* ===========================================================
   STUDY WITH ME — app logic
   Organized into small classes/modules. No frameworks.
   =========================================================== */

/* ---------- Helpers ---------- */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const pad = n => String(n).padStart(2, '0');
const storage = {
  get(k, fallback) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? fallback : v; } catch { return fallback; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
};
function showToast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._tid);
  showToast._tid = setTimeout(() => t.classList.remove('show'), ms);
}
/* Gentle notification beep via WebAudio (no external file needed) */
function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.18);
      gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + i * 0.18 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.9);
    });
  } catch (e) { /* audio not available */ }
}
function ripple(e) {
  const btn = e.currentTarget;
  btn.classList.add('ripple');
  const circle = document.createElement('span');
  circle.className = 'ripple-circle';
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  circle.style.width = circle.style.height = size + 'px';
  circle.style.left = (e.clientX - rect.left - size / 2) + 'px';
  circle.style.top = (e.clientY - rect.top - size / 2) + 'px';
  btn.appendChild(circle);
  setTimeout(() => circle.remove(), 650);
}
document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (btn) ripple({ currentTarget: btn, clientX: e.clientX, clientY: e.clientY });
});

/* =====================================================
   THEME MANAGER
   ===================================================== */
class ThemeManager {
  constructor() {
    this.body = document.body;
    this.current = storage.get('swm_theme', 'cozy-brown');
    this.apply(this.current);
    $$('.theme-dot').forEach(dot => dot.addEventListener('click', () => this.set(dot.dataset.theme)));
  }
  apply(theme) {
    this.body.style.transition = 'background 0.6s ease, color 0.6s ease';
    this.body.setAttribute('data-theme', theme);
  }
  set(theme) {
    this.current = theme;
    this.apply(theme);
    storage.set('swm_theme', theme);
  }
}

/* =====================================================
   POMODORO TIMER
   ===================================================== */
class PomodoroTimer {
  constructor(onComplete) {
    this.modes = storage.get('swm_durations', { study: 25, short: 5, long: 15 });
    this.mode = 'study';
    this.secondsLeft = this.modes.study * 60;
    this.totalSeconds = this.secondsLeft;
    this.running = false;
    this.intervalId = null;
    this.onComplete = onComplete;
    this.circumference = 2 * Math.PI * 100;
    $('#ringProgress').style.strokeDasharray = this.circumference;

    this.display = $('#timerDisplay');
    this.label = $('#timerSessionLabel');
    this.ring = $('#ringProgress');
    this.startPauseBtn = $('#startPauseBtn');

    $$('.mode-btn').forEach(btn => btn.addEventListener('click', () => this.switchMode(btn.dataset.mode, true)));
    this.startPauseBtn.addEventListener('click', () => this.toggle());
    $('#resetBtn').addEventListener('click', () => this.reset());
    $('#skipBtn').addEventListener('click', () => this.complete(true));

    $('#timerSettingsToggle').addEventListener('click', () => {
      const panel = $('#timerSettingsPanel');
      panel.hidden = !panel.hidden;
    });
    $('#studyDurInput').value = this.modes.study;
    $('#shortDurInput').value = this.modes.short;
    $('#longDurInput').value = this.modes.long;
    $('#saveTimerSettings').addEventListener('click', () => {
      this.modes = {
        study: Math.max(1, +$('#studyDurInput').value || 25),
        short: Math.max(1, +$('#shortDurInput').value || 5),
        long: Math.max(1, +$('#longDurInput').value || 15)
      };
      storage.set('swm_durations', this.modes);
      this.switchMode(this.mode, true);
      showToast('⏱ Timer durations saved');
    });

    this.updateDisplay();
  }

  switchMode(mode, reset) {
    this.mode = mode;
    $$('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    this.label.textContent = mode === 'study' ? 'Focus Time' : mode === 'short' ? 'Short Break' : 'Long Break';
    if (reset) {
      this.pause();
      this.secondsLeft = this.modes[mode] * 60;
      this.totalSeconds = this.secondsLeft;
      this.updateDisplay();
    }
  }

  toggle() {
    this.running ? this.pause() : this.start();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.startPauseBtn.textContent = '⏸';
    this.startPauseBtn.setAttribute('aria-label', 'Pause timer');
    this.intervalId = setInterval(() => this.tick(), 1000);
  }

  pause() {
    this.running = false;
    this.startPauseBtn.textContent = '▶';
    this.startPauseBtn.setAttribute('aria-label', 'Start timer');
    clearInterval(this.intervalId);
  }

  reset() {
    this.pause();
    this.secondsLeft = this.modes[this.mode] * 60;
    this.totalSeconds = this.secondsLeft;
    this.updateDisplay();
  }

  tick() {
    this.secondsLeft--;
    if (this.mode === 'study') this.onComplete.studyTick && this.onComplete.studyTick();
    if (this.secondsLeft <= 0) this.complete(false);
    this.updateDisplay();
  }

  complete(skipped) {
    this.pause();
    if (!skipped) {
      playChime();
      if (Notification.permission === 'granted') {
        new Notification(this.mode === 'study' ? '🎉 Focus session complete!' : '⏰ Break is over!', {
          body: this.mode === 'study' ? 'Great job! Time for a break.' : 'Back to focus mode whenever ready.'
        });
      }
      if (this.mode === 'study') this.onComplete.sessionDone && this.onComplete.sessionDone();
    }
    // auto switch
    let next;
    if (this.mode === 'study') {
      this.studyCount = (this.studyCount || 0) + 1;
      next = (this.studyCount % 4 === 0) ? 'long' : 'short';
    } else {
      next = 'study';
    }
    this.switchMode(next, true);
    showToast(skipped ? '⏭ Session skipped' : '✅ Session complete — next: ' + next);
  }

  updateDisplay() {
    const m = Math.floor(this.secondsLeft / 60);
    const s = this.secondsLeft % 60;
    this.display.textContent = `${pad(m)}:${pad(s)}`;
    const progress = 1 - this.secondsLeft / this.totalSeconds;
    this.ring.style.strokeDashoffset = this.circumference * (1 - progress);
    this.ring.style.stroke = this.mode === 'study' ? 'var(--accent-2)' : 'var(--pastel-blue)';
    $('#footerTimerStatus').textContent = `⏱ ${this.display.textContent} — ${this.label.textContent}`;
    document.title = this.running ? `${this.display.textContent} · ${this.label.textContent}` : 'Study With Me';
  }
}

/* =====================================================
   STATISTICS
   ===================================================== */
class StatsManager {
  constructor() {
    this.data = storage.get('swm_stats', {
      daily: {}, // { '2026-06-30': minutes }
      pomodoros: {}, // { date: count }
      longestFocus: 0,
      lastStreakDate: null,
      streak: 0
    });
    this.todaySeconds = 0;
    this.chart = null;
    this.renderChart();
    this.renderSummary();
  }
  todayKey() { return new Date().toISOString().slice(0, 10); }

  addStudySecond() {
    this.todaySeconds++;
    if (this.todaySeconds % 60 === 0) {
      const key = this.todayKey();
      this.data.daily[key] = (this.data.daily[key] || 0) + 1;
      this.data.longestFocus = Math.max(this.data.longestFocus, this.todaySeconds / 60);
      this.save();
      this.renderSummary();
      this.renderChart();
    }
  }

  recordPomodoro() {
    const key = this.todayKey();
    this.data.pomodoros[key] = (this.data.pomodoros[key] || 0) + 1;
    this.updateStreak(key);
    this.save();
    this.renderSummary();
    $('#pomodoroCount').textContent = this.data.pomodoros[key] || 0;
    AchievementManager.check(this.data);
  }

  updateStreak(key) {
    if (this.data.lastStreakDate === key) return;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (this.data.lastStreakDate === yesterday) this.data.streak++;
    else this.data.streak = 1;
    this.data.lastStreakDate = key;
  }

  save() { storage.set('swm_stats', this.data); }

  renderSummary() {
    const key = this.todayKey();
    const todayMin = this.data.daily[key] || 0;
    $('#statToday').textContent = `${Math.floor(todayMin / 60)}h ${todayMin % 60}m`;
    let weekMin = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      weekMin += this.data.daily[d] || 0;
    }
    $('#statWeek').textContent = `${Math.floor(weekMin / 60)}h ${weekMin % 60}m`;
    $('#statStreak').textContent = this.data.streak || 0;
    $('#statLongest').textContent = `${Math.round(this.data.longestFocus || 0)}m`;
    $('#pomodoroCount').textContent = this.data.pomodoros[key] || 0;
  }

  renderChart() {
    const labels = [], values = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      labels.push(d.toLocaleDateString(undefined, { weekday: 'short' }));
      values.push(this.data.daily[d.toISOString().slice(0, 10)] || 0);
    }
    const ctx = $('#statsChart');
    if (!ctx || typeof Chart === 'undefined') return;
    if (this.chart) this.chart.destroy();
    const styles = getComputedStyle(document.body);
    this.chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Minutes studied',
          data: values,
          backgroundColor: styles.getPropertyValue('--accent-2').trim() || '#9bb88a',
          borderRadius: 8
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });
  }
}

/* =====================================================
   ACHIEVEMENTS
   ===================================================== */
const AchievementManager = {
  unlocked: storage.get('swm_achievements', []),
  badges: [
    { id: 'first_pomo', test: d => Object.values(d.pomodoros).reduce((a, b) => a + b, 0) >= 1, msg: '🏅 First Pomodoro complete!' },
    { id: 'ten_pomo', test: d => Object.values(d.pomodoros).reduce((a, b) => a + b, 0) >= 10, msg: '🏅 10 Pomodoros milestone!' },
    { id: 'streak3', test: d => d.streak >= 3, msg: '🔥 3-day streak achieved!' },
    { id: 'streak7', test: d => d.streak >= 7, msg: '🔥 7-day streak — amazing!' }
  ],
  check(data) {
    this.badges.forEach(b => {
      if (!this.unlocked.includes(b.id) && b.test(data)) {
        this.unlocked.push(b.id);
        storage.set('swm_achievements', this.unlocked);
        showToast(b.msg, 3500);
      }
    });
  }
};

/* =====================================================
   CALENDAR
   ===================================================== */
class CalendarWidget {
  constructor() {
    this.viewDate = new Date();
    $('#calPrev').addEventListener('click', () => { this.viewDate.setMonth(this.viewDate.getMonth() - 1); this.render(); });
    $('#calNext').addEventListener('click', () => { this.viewDate.setMonth(this.viewDate.getMonth() + 1); this.render(); });
    this.render();
  }
  render() {
    const grid = $('#calendarGrid');
    grid.innerHTML = '';
    const y = this.viewDate.getFullYear(), m = this.viewDate.getMonth();
    $('#calMonthLabel').textContent = this.viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(d => {
      const el = document.createElement('div');
      el.className = 'day-name'; el.textContent = d;
      grid.appendChild(el);
    });
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const today = new Date();
    for (let i = 0; i < firstDay; i++) {
      const el = document.createElement('div');
      el.className = 'day-cell empty';
      grid.appendChild(el);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const el = document.createElement('div');
      el.className = 'day-cell';
      el.textContent = d;
      if (d === today.getDate() && m === today.getMonth() && y === today.getFullYear()) el.classList.add('today');
      grid.appendChild(el);
    }
  }
}

/* =====================================================
   TODO LIST
   ===================================================== */
class TodoList {
  constructor() {
    this.tasks = storage.get('swm_tasks', []);
    this.listEl = $('#todoList');
    $('#todoForm').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#todoInput');
      if (!input.value.trim()) return;
      this.tasks.push({ id: Date.now(), text: input.value.trim(), done: false });
      input.value = '';
      this.save(); this.render();
    });
    this.render();
  }
  toggle(id) { const t = this.tasks.find(t => t.id === id); if (t) t.done = !t.done; this.save(); this.render(); }
  remove(id) { this.tasks = this.tasks.filter(t => t.id !== id); this.save(); this.render(); }
  save() { storage.set('swm_tasks', this.tasks); }
  render() {
    this.listEl.innerHTML = '';
    this.tasks.forEach(t => {
      const li = document.createElement('li');
      li.className = t.done ? 'done' : '';
      li.innerHTML = `<input type="checkbox" ${t.done ? 'checked' : ''} aria-label="Mark task complete">
        <span class="todo-text"></span>
        <button aria-label="Delete task">🗑</button>`;
      li.querySelector('.todo-text').textContent = t.text;
      li.querySelector('input').addEventListener('change', () => this.toggle(t.id));
      li.querySelector('button').addEventListener('click', () => this.remove(t.id));
      this.listEl.appendChild(li);
    });
    const done = this.tasks.filter(t => t.done).length;
    const total = this.tasks.length;
    $('#todoProgressFill').style.width = total ? `${(done / total) * 100}%` : '0%';
    $('#todoProgressLabel').textContent = `${done}/${total} done`;
  }
}

/* =====================================================
   NOTES (sticky, rich text, autosave)
   ===================================================== */
class NotesManager {
  constructor() {
    this.notes = storage.get('swm_notes', []);
    this.container = $('#stickyNotes');
    $('#newNoteBtn').addEventListener('click', () => this.addNote(''));
    $$('.notes-toolbar [data-cmd]').forEach(btn => btn.addEventListener('click', () => {
      document.execCommand(btn.dataset.cmd, false, null);
    }));
    if (this.notes.length === 0) this.notes.push({ id: Date.now(), html: 'Welcome! Click + to add a sticky note ✨' });
    this.render();
  }
  addNote(html) {
    this.notes.push({ id: Date.now(), html });
    this.save(); this.render();
  }
  removeNote(id) { this.notes = this.notes.filter(n => n.id !== id); this.save(); this.render(); }
  save() { storage.set('swm_notes', this.notes); }
  render() {
    this.container.innerHTML = '';
    this.notes.forEach(n => {
      const div = document.createElement('div');
      div.className = 'sticky-note';
      div.contentEditable = 'true';
      div.innerHTML = n.html + `<span class="del-note" title="Delete note">✕</span>`;
      div.addEventListener('input', () => {
        n.html = div.innerHTML.replace(/<span class="del-note".*?<\/span>/, '');
        this.save();
      });
      div.querySelector('.del-note').addEventListener('click', ev => { ev.stopPropagation(); this.removeNote(n.id); });
      this.container.appendChild(div);
    });
  }
}

/* =====================================================
   WEATHER (Open-Meteo — no API key required)
   ===================================================== */
class WeatherWidget {
  constructor() {
    this.iconMap = { 0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️', 45: '🌫️', 48: '🌫️', 51: '🌦️', 61: '🌧️', 63: '🌧️', 65: '🌧️', 71: '🌨️', 73: '🌨️', 75: '🌨️', 80: '🌦️', 95: '⛈️' };
    this.load();
  }
  async load() {
    try {
      const pos = await new Promise((res, rej) => {
        if (!navigator.geolocation) return rej('no geo');
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 });
      });
      await this.fetchWeather(pos.coords.latitude, pos.coords.longitude);
    } catch {
      // fallback: Dubai-ish default coordinates
      await this.fetchWeather(25.2048, 55.2708, 'Dubai');
    }
  }
  async fetchWeather(lat, lon, fallbackCity) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code`;
      const res = await fetch(url);
      const data = await res.json();
      const cur = data.current;
      $('#weatherTemp').textContent = `${Math.round(cur.temperature_2m)}°C`;
      $('#weatherIcon').textContent = this.iconMap[cur.weather_code] || '⛅';
      let city = fallbackCity || 'Your area';
      try {
        const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}`);
        const gd = await geo.json();
        if (gd.results && gd.results[0]) city = gd.results[0].name;
      } catch {}
      $('#weatherCity').textContent = `${city} · 💧${cur.relative_humidity_2m}%`;
    } catch (e) {
      $('#weatherCity').textContent = 'Weather unavailable';
    }
  }
}

/* =====================================================
   QUOTES
   ===================================================== */
class QuoteRotator {
  constructor() {
    this.quotes = [
      ['"The secret of getting ahead is getting started."', '— Mark Twain'],
      ['"It always seems impossible until it’s done."', '— Nelson Mandela'],
      ['"Small steps every day."', '— Unknown'],
      ['"Discipline is choosing what you want most over what you want now."', '— Unknown'],
      ['"Study while others are sleeping; work while others are loafing."', '— William A. Ward'],
      ['"You don’t have to be great to start, but you have to start to be great."', '— Zig Ziglar'],
      ['"Focus on being productive instead of busy."', '— Tim Ferriss'],
      ['"The expert in anything was once a beginner."', '— Helen Hayes'],
      ['"Push yourself, because no one else is going to do it for you."', '— Unknown'],
      ['"Slow progress is still progress."', '— Unknown']
    ];
    this.show();
    setInterval(() => this.show(), 5 * 60 * 1000); // every 5 minutes
  }
  show() {
    const [text, author] = this.quotes[Math.floor(Math.random() * this.quotes.length)];
    const banner = $('#quoteBanner');
    banner.style.opacity = 0;
    setTimeout(() => {
      $('#quoteText').textContent = text;
      $('#quoteAuthor').textContent = author;
      banner.style.transition = 'opacity 0.6s ease';
      banner.style.opacity = 1;
    }, 300);
  }
}

/* =====================================================
   MASCOT
   ===================================================== */
class Mascot {
  constructor() {
    this.messages = ['You\'ve got this! 🌟', 'Keep going, almost there!', 'Remember to drink some water 💧', 'Stretch a little, you deserve it 🧘', 'I believe in you!', 'One pomodoro at a time 🍅', 'Tiny progress is still progress 🌱'];
    $('#mascot').addEventListener('click', () => this.speak());
    setInterval(() => this.speak(true), 4 * 60 * 1000);
  }
  speak(auto) {
    const bubble = $('#mascotBubble');
    bubble.textContent = this.messages[Math.floor(Math.random() * this.messages.length)];
    bubble.hidden = false;
    clearTimeout(this._t);
    this._t = setTimeout(() => bubble.hidden = true, 4000);
  }
}

/* =====================================================
   MUSIC PLAYER
   (royalty-free streaming tracks grouped by mood category)
   ===================================================== */
class MusicPlayer {
  constructor() {
    this.audio = $('#audioEl');
    this.library = {
      lofi: [
        { title: 'Lo-fi Study Beat', artist: 'Study With Me Radio', src: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3' },
        { title: 'Chill Hop Vibes', artist: 'Study With Me Radio', src: 'https://cdn.pixabay.com/download/audio/2022/03/15/audio_c8e70c5168.mp3' }
      ],
      relax: [
        { title: 'Calm Piano', artist: 'Relax Collection', src: 'https://cdn.pixabay.com/download/audio/2021/11/25/audio_00fa8e1a2e.mp3' }
      ],
      nature: [
        { title: 'Forest Ambience', artist: 'Nature Sounds', src: 'https://cdn.pixabay.com/download/audio/2021/10/09/audio_57f1c2f8d2.mp3' }
      ],
      rain: [
        { title: 'Gentle Rain', artist: 'Ambient Collection', src: 'https://cdn.pixabay.com/download/audio/2021/09/06/audio_4cf9e7e6c4.mp3' }
      ],
      white: [
        { title: 'White Noise Focus', artist: 'Ambient Collection', src: 'https://cdn.pixabay.com/download/audio/2022/02/10/audio_8e3f6a90c0.mp3' }
      ],
      fire: [
        { title: 'Crackling Fireplace', artist: 'Ambient Collection', src: 'https://cdn.pixabay.com/download/audio/2021/10/15/audio_2c1e7b9a2a.mp3' }
      ]
    };
    this.category = 'lofi';
    this.index = 0;
    this.shuffle = false;
    this.repeat = false;

    this.audio.volume = ($('#volumeSlider').value || 60) / 100;

    $$('.chip').forEach(chip => chip.addEventListener('click', () => {
      $$('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      this.category = chip.dataset.cat;
      this.index = 0;
      this.renderPlaylist();
      this.loadTrack(false);
    }));

    $('#playPauseBtn').addEventListener('click', () => this.togglePlay());
    $('#footerPlayPause').addEventListener('click', () => this.togglePlay());
    $('#nextBtn').addEventListener('click', () => this.next());
    $('#prevBtn').addEventListener('click', () => this.prev());
    $('#shuffleBtn').addEventListener('click', e => { this.shuffle = !this.shuffle; e.currentTarget.classList.toggle('active', this.shuffle); showToast(this.shuffle ? '🔀 Shuffle on' : '🔀 Shuffle off'); });
    $('#repeatBtn').addEventListener('click', e => { this.repeat = !this.repeat; e.currentTarget.classList.toggle('active', this.repeat); showToast(this.repeat ? '🔁 Repeat on' : '🔁 Repeat off'); });
    $('#volumeSlider').addEventListener('input', e => { this.audio.volume = e.target.value / 100; });
    $('#seekBar').addEventListener('input', e => { if (this.audio.duration) this.audio.currentTime = (e.target.value / 100) * this.audio.duration; });

    this.audio.addEventListener('timeupdate', () => this.updateProgress());
    this.audio.addEventListener('ended', () => this.repeat ? this.loadTrack(true) : this.next());
    this.audio.addEventListener('play', () => { $('#playPauseBtn').textContent = '⏸'; $('#footerPlayPause').textContent = '⏸'; $('#albumArt').classList.add('playing'); });
    this.audio.addEventListener('pause', () => { $('#playPauseBtn').textContent = '▶'; $('#footerPlayPause').textContent = '▶'; $('#albumArt').classList.remove('playing'); });

    $('#musicSearchBtn').addEventListener('click', () => this.search());
    $('#musicSearchInput').addEventListener('keydown', e => { if (e.key === 'Enter') this.search(); });

    this.renderPlaylist();
  }

  search() {
    const q = $('#musicSearchInput').value.trim().toLowerCase();
    if (!q) return;
    // search across all categories by title/artist/category keyword
    for (const [cat, tracks] of Object.entries(this.library)) {
      if (cat.includes(q)) { this.selectCategoryChip(cat); return; }
      const idx = tracks.findIndex(t => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q));
      if (idx > -1) { this.selectCategoryChip(cat); this.index = idx; this.loadTrack(false); return; }
    }
    showToast(`No track found for "${q}" — try a mood like "rain" or "lofi"`);
  }
  selectCategoryChip(cat) {
    this.category = cat; this.index = 0;
    $$('.chip').forEach(c => c.classList.toggle('active', c.dataset.cat === cat));
    this.renderPlaylist();
    this.loadTrack(false);
  }

  get currentList() { return this.library[this.category] || []; }

  renderPlaylist() {
    const ul = $('#playlist');
    ul.innerHTML = '';
    this.currentList.forEach((t, i) => {
      const li = document.createElement('li');
      li.textContent = `${t.title}`;
      li.className = i === this.index ? 'active' : '';
      li.addEventListener('click', () => { this.index = i; this.loadTrack(true); });
      ul.appendChild(li);
    });
  }

  loadTrack(autoplay) {
    const track = this.currentList[this.index];
    if (!track) { $('#trackTitle').textContent = 'No track in this category yet'; return; }
    $('#trackTitle').textContent = track.title;
    $('#trackArtist').textContent = track.artist;
    $('#footerTrackTitle').textContent = `${track.title} — ${track.artist}`;
    this.audio.src = track.src;
    this.renderPlaylist();
    if (autoplay) this.audio.play().catch(() => showToast('Tap play to start audio (browser autoplay policy)'));
  }

  togglePlay() {
    if (!this.audio.src) this.loadTrack(false);
    if (this.audio.paused) this.audio.play().catch(() => showToast('Unable to play track — try another'));
    else this.audio.pause();
  }

  next() {
    const list = this.currentList;
    if (!list.length) return;
    this.index = this.shuffle ? Math.floor(Math.random() * list.length) : (this.index + 1) % list.length;
    this.loadTrack(true);
  }
  prev() {
    const list = this.currentList;
    if (!list.length) return;
    this.index = (this.index - 1 + list.length) % list.length;
    this.loadTrack(true);
  }

  updateProgress() {
    const { currentTime, duration } = this.audio;
    if (duration) {
      $('#seekBar').value = (currentTime / duration) * 100;
      $('#durTime').textContent = `${pad(Math.floor(duration / 60))}:${pad(Math.floor(duration % 60))}`;
    }
    $('#curTime').textContent = `${pad(Math.floor(currentTime / 60))}:${pad(Math.floor(currentTime % 60))}`;
  }
}

/* =====================================================
   AMBIENT SOUNDS (synthesized via Web Audio — no assets needed)
   ===================================================== */
class AmbientSounds {
  constructor() {
    this.ctx = null;
    this.sounds = {
      rain: { icon: '🌧️', name: 'Rain', type: 'noise', filter: { type: 'lowpass', freq: 1000 } },
      thunder: { icon: '⛈️', name: 'Thunder', type: 'rumble' },
      forest: { icon: '🌲', name: 'Forest', type: 'noise', filter: { type: 'bandpass', freq: 2000 } },
      ocean: { icon: '🌊', name: 'Ocean', type: 'wave' },
      cafe: { icon: '☕', name: 'Café', type: 'noise', filter: { type: 'bandpass', freq: 800 } },
      fireplace: { icon: '🔥', name: 'Fireplace', type: 'crackle' },
      wind: { icon: '🍃', name: 'Wind', type: 'noise', filter: { type: 'lowpass', freq: 500 } },
      birds: { icon: '🐦', name: 'Birds', type: 'chirp' }
    };
    this.active = {};
    this.buildUI();
  }
  ensureCtx() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); return this.ctx; }

  buildUI() {
    const list = $('#ambientList');
    Object.entries(this.sounds).forEach(([key, s]) => {
      const row = document.createElement('div');
      row.className = 'ambient-item';
      row.innerHTML = `
        <span class="ambient-icon">${s.icon}</span>
        <span class="ambient-name">${s.name}</span>
        <input type="range" min="0" max="100" value="40" aria-label="${s.name} volume">
        <button class="amb-toggle" aria-label="Toggle ${s.name}">▶</button>`;
      const range = row.querySelector('input');
      const btn = row.querySelector('button');
      btn.addEventListener('click', () => this.toggle(key, btn, range.value));
      range.addEventListener('input', () => this.setVolume(key, range.value));
      list.appendChild(row);
    });
  }

  toggle(key, btn, vol) {
    if (this.active[key]) {
      this.stop(key);
      btn.classList.remove('on'); btn.textContent = '▶';
    } else {
      this.start(key, vol);
      btn.classList.add('on'); btn.textContent = '⏸';
    }
  }

  setVolume(key, vol) {
    if (this.active[key]) this.active[key].gain.gain.value = vol / 100 * 0.5;
  }

  start(key, vol) {
    const ctx = this.ensureCtx();
    const bufferSize = 2 * ctx.sampleRate;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;

    const gain = ctx.createGain();
    gain.gain.value = (vol / 100) * 0.5;

    const cfg = this.sounds[key];
    let node = source;
    if (cfg.filter) {
      const filt = ctx.createBiquadFilter();
      filt.type = cfg.filter.type;
      filt.frequency.value = cfg.filter.freq;
      node.connect(filt);
      node = filt;
    }
    // subtle LFO modulation for organic feel (wave/wind/fire-like movement)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = key === 'ocean' ? 0.15 : key === 'fireplace' ? 4 : 0.3;
    lfoGain.gain.value = gain.gain.value * 0.3;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();

    node.connect(gain).connect(ctx.destination);
    source.start();

    this.active[key] = { source, gain, lfo };
  }

  stop(key) {
    const a = this.active[key];
    if (!a) return;
    try { a.source.stop(); a.lfo.stop(); } catch {}
    delete this.active[key];
  }
}

/* =====================================================
   WEBCAM (study camera)
   ===================================================== */
class StudyCamera {
  constructor() {
    this.video = $('#camVideo');
    this.wrap = $('#floatingCam');
    this.stream = null;
    $('#camStartBtn').addEventListener('click', () => this.start());
    $('#camStopBtn').addEventListener('click', () => this.stop());
    $('#camMirrorBtn').addEventListener('click', () => this.wrap.classList.toggle('mirrored'));
    $('#camBlurBtn').addEventListener('click', () => this.wrap.classList.toggle('blurred'));
    $('#camCloseBtn').addEventListener('click', () => this.stop());
    this.makeDraggable();
  }
  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: true });
      this.video.srcObject = this.stream;
      this.wrap.hidden = false;
      $('#camStartBtn').disabled = true;
      $('#camStopBtn').disabled = false;
    } catch (e) {
      showToast('⚠️ Camera permission denied or unavailable');
    }
  }
  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.wrap.hidden = true;
    $('#camStartBtn').disabled = false;
    $('#camStopBtn').disabled = true;
  }
  makeDraggable() {
    let dragging = false, ox = 0, oy = 0;
    this.wrap.addEventListener('mousedown', e => {
      if (e.target.classList.contains('cam-close')) return;
      dragging = true;
      const rect = this.wrap.getBoundingClientRect();
      ox = e.clientX - rect.left; oy = e.clientY - rect.top;
      this.wrap.style.cursor = 'grabbing';
    });
    document.addEventListener('mousemove', e => {
      if (!dragging) return;
      this.wrap.style.left = (e.clientX - ox) + 'px';
      this.wrap.style.top = (e.clientY - oy) + 'px';
      this.wrap.style.right = 'auto'; this.wrap.style.bottom = 'auto';
    });
    document.addEventListener('mouseup', () => { dragging = false; this.wrap.style.cursor = 'grab'; });
  }
}

/* =====================================================
   FOCUS MODE
   ===================================================== */
class FocusMode {
  constructor() {
    $('#focusModeBtn').addEventListener('click', () => this.toggle());
  }
  toggle() {
    document.body.classList.toggle('focus-mode');
    const on = document.body.classList.contains('focus-mode');
    showToast(on ? '🎯 Focus mode on — distractions hidden' : 'Focus mode off');
  }
}

/* =====================================================
   TIME-OF-DAY BACKGROUND
   ===================================================== */
function updateTimeOfDay() {
  const hour = new Date().getHours();
  const sunMoon = $('#sunMoon');
  if (!sunMoon) return;
  if (hour >= 6 && hour < 12) sunMoon.textContent = '🌤️';
  else if (hour >= 12 && hour < 17) sunMoon.textContent = '☀️';
  else if (hour >= 17 && hour < 20) sunMoon.textContent = '🌇';
  else sunMoon.textContent = '🌙';
}

/* =====================================================
   KEYBOARD SHORTCUTS
   ===================================================== */
function setupShortcuts(timer, music) {
  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable) return;
    switch (e.key.toLowerCase()) {
      case ' ': e.preventDefault(); timer.toggle(); break;
      case 'r': timer.reset(); break;
      case 's': timer.complete(true); break;
      case 'f': $('#focusModeBtn').click(); break;
      case 'm': music.togglePlay(); break;
    }
  });
}

/* =====================================================
   INIT
   ===================================================== */
document.addEventListener('DOMContentLoaded', () => {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }

  new ThemeManager();
  const stats = new StatsManager();
  const timer = new PomodoroTimer({
    studyTick: () => stats.addStudySecond(),
    sessionDone: () => stats.recordPomodoro()
  });
  new CalendarWidget();
  new TodoList();
  new NotesManager();
  new WeatherWidget();
  new QuoteRotator();
  new Mascot();
  const music = new MusicPlayer();
  new AmbientSounds();
  new StudyCamera();
  new FocusMode();
  updateTimeOfDay();
  setInterval(updateTimeOfDay, 60 * 1000);
  setupShortcuts(timer, music);

  showToast('🌿 Welcome back! Ready to study?');
});
