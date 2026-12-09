const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 8080;
const PANEL_PASS = process.env.PANEL_PASS || '';
const APP_TITLE = process.env.APP_TITLE || 'Maza App';

const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  }
});

const allowedMimes = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedMimes.has(file.mimetype)) cb(null, true);
    else cb(new Error('Unsupported file type'));
  }
});

app.use(express.json());
app.use('/uploads', express.static(uploadDir));

let videos = [];
let nextId = 1;

function isValidPass(pass) {
  return Boolean(PANEL_PASS) && String(pass || '') === PANEL_PASS;
}

const INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${APP_TITLE}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
    body { background: #000; color: #fff; overflow: hidden; }
    .screen { display: none; height: calc(100vh - 58px); width: 100vw; overflow-y: auto; }
    .screen.active { display: block; }

    .feed { height: 100%; overflow-y: scroll; scroll-snap-type: y mandatory; scroll-behavior: smooth; }
    .reel { position: relative; height: 100%; width: 100%; scroll-snap-align: start; background: #050505; display: flex; align-items: center; justify-content: center; }
    video, .feed-img { width: 100%; height: 100%; object-fit: cover; }

    .sound-banner {
      position: fixed;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.75);
      border: 1px solid rgba(255, 212, 59, 0.6);
      color: #ffd43b;
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 700;
      z-index: 80;
      cursor: pointer;
    }
    .sound-banner.hidden { display: none; }

    .right-rail {
      position: absolute;
      right: 12px;
      bottom: 118px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      z-index: 20;
    }
    .rail-btn {
      background: transparent;
      border: none;
      color: #fff;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      text-shadow: 0 1px 4px rgba(0,0,0,0.9);
    }
    .rail-count { font-size: 12px; font-weight: 600; }

    .bottom-meta {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0));
      padding: 14px 14px 8px 14px;
      z-index: 15;
    }
    .creator-row { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    .creator-name { font-size: 15px; font-weight: 700; }
    .dub-pill {
      font-size: 11px;
      background: rgba(255, 215, 0, 0.2);
      border: 1px solid rgba(255, 215, 0, 0.55);
      color: #ffe066;
      padding: 2px 8px;
      border-radius: 10px;
      font-weight: 600;
    }
    .time-row { font-size: 11px; color: #ddd; margin-bottom: 8px; }
    .progress-track {
      width: 100%;
      height: 3px;
      background: rgba(255,255,255,0.28);
      border-radius: 2px;
      overflow: hidden;
      margin-bottom: 10px;
    }
    .progress-fill {
      width: 0%;
      height: 100%;
      background: #fff;
      transition: width 0.2s linear;
    }
    .part-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(255,255,255,0.12);
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .part-all { color: #ffd43b; font-size: 12px; }

    .home-wrap { padding: 14px; }
    .home-header { font-size: 18px; font-weight: 700; margin-bottom: 14px; }
    .sec-title { font-size: 16px; font-weight: 700; margin: 14px 0 10px 0; }
    .poster-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .poster-card { cursor: pointer; }
    .poster-thumb {
      width: 100%;
      aspect-ratio: 3 / 4;
      border-radius: 8px;
      object-fit: cover;
      background: #1a1a1a;
      display: block;
    }
    .poster-caption {
      font-size: 12px;
      color: #eee;
      margin-top: 5px;
      line-height: 1.25;
    }

    .bottom-nav {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      height: 58px;
      background: #0b0b0b;
      border-top: 1px solid #222;
      display: flex;
      align-items: center;
      justify-content: space-around;
      z-index: 60;
    }
    .nav-btn {
      background: transparent;
      border: none;
      color: #9ca3af;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      font-size: 10px;
      cursor: pointer;
      padding: 4px 8px;
    }
    .nav-btn.active { color: #fff; font-weight: 700; }

    .modal {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.92);
      z-index: 100;
      padding: 20px;
      flex-direction: column;
      justify-content: center;
      gap: 12px;
    }
    .modal.active { display: flex; }
    .card {
      background: #141414;
      border: 1px solid #2a2a2a;
      border-radius: 14px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-height: 86vh;
      overflow-y: auto;
    }
    .share-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .share-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7px;
      background: #1e1e1e;
      border: 1px solid #333;
      color: #fff;
      padding: 12px;
      border-radius: 12px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }
    .emoji-bar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .emoji-chip {
      background: #222;
      border: 1px solid #333;
      border-radius: 18px;
      padding: 5px 10px;
      font-size: 15px;
      cursor: pointer;
    }
    .comment-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 220px;
      overflow-y: auto;
      padding: 4px 0;
    }
    .comment-item {
      background: #1c1c1c;
      border: 1px solid #2c2c2c;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 13px;
      color: #f3f4f6;
      word-break: break-word;
    }
    .manage-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #1b1b1b;
      border: 1px solid #2c2c2c;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
    }
    .del-btn {
      background: #dc2626;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }
    input, select, button.form-btn {
      padding: 11px;
      border-radius: 8px;
      border: 1px solid #333;
      font-size: 14px;
    }
    input, select { background: #141414; color: #fff; }
    button.primary { background: #ffd43b; color: #000; border: none; font-weight: 700; cursor: pointer; }
    button.secondary { background: #222; color: #ddd; border: 1px solid #333; cursor: pointer; }
    .empty { height: 75vh; display: flex; align-items: center; justify-content: center; text-align: center; color: #aaa; padding: 20px; }
  </style>
</head>
<body>
  <button class="sound-banner" id="soundBanner" onclick="enableAudioGlobal()">Tap once for Sound</button>
  <section class="screen active" id="screenReels"><div class="feed" id="feed" onscroll="onFeedScroll()"></div></section>
  <section class="screen" id="screenHome"><div class="home-wrap"><div class="home-header">${APP_TITLE}</div><div id="homeSections"></div></div></section>
  <nav class="bottom-nav">
    <button class="nav-btn" id="navHome" onclick="switchTab('home')"><span>Home</span></button>
    <button class="nav-btn active" id="navReels" onclick="switchTab('reels')"><span>Reels</span></button>
    <button class="nav-btn" id="navProfilePanel" onclick="openPanel()"><span>Panel Menu</span></button>
  </nav>
  <div class="modal" id="commentModal">
    <div class="card">
      <h3 style="font-size:17px;">Comments</h3>
      <div class="emoji-bar">
        <button class="emoji-chip" onclick="addEmoji('🔥')">🔥</button>
        <button class="emoji-chip" onclick="addEmoji('😂')">😂</button>
        <button class="emoji-chip" onclick="addEmoji('❤️')">❤️</button>
        <button class="emoji-chip" onclick="addEmoji('👏')">👏</button>
        <button class="emoji-chip" onclick="addEmoji('😍')">😍</button>
        <button class="emoji-chip" onclick="addEmoji('💯')">💯</button>
      </div>
      <div class="comment-list" id="commentList"></div>
      <div style="display:flex; gap:8px;">
        <input type="text" id="commentInput" placeholder="Write a message or emoji..." style="flex:1;" />
        <button class="form-btn primary" onclick="sendComment()">Send</button>
      </div>
      <button class="form-btn secondary" onclick="closeComments()">Close</button>
    </div>
  </div>
  <div class="modal" id="shareModal">
    <div class="card">
      <h3 style="font-size:17px;">Share</h3>
      <div class="share-grid">
        <button class="share-item" onclick="shareTo('whatsapp')"><span>WhatsApp</span></button>
        <button class="share-item" onclick="shareTo('messenger')"><span>Messenger</span></button>
        <button class="share-item" onclick="shareTo('instagram')"><span>Instagram</span></button>
        <button class="share-item" onclick="shareTo('facebook')"><span>Facebook</span></button>
        <button class="share-item" onclick="shareTo('tiktok')" style="grid-column: span 2;"><span>TikTok</span></button>
      </div>
      <button class="form-btn secondary" onclick="closeShare()">Close</button>
    </div>
  </div>
  <div class="modal" id="panelModal">
    <div class="card">
      <h3 style="font-size:18px;">Panel Menu</h3>
      <div id="lockBox" style="display:flex; flex-direction:column; gap:10px;">
        <input type="password" id="panelPass" placeholder="Enter Panel Password" />
        <button class="form-btn primary" onclick="unlockPanel()">Unlock</button>
      </div>
      <div id="uploadBox" style="display:none; flex-direction:column; gap:10px;">
        <input type="text" id="seriesName" placeholder="Drama / Story Title" />
        <div style="display:flex; gap:8px;">
          <input type="number" id="partNum" placeholder="Part #" value="1" min="1" style="flex:1;" />
          <input type="number" id="totalParts" placeholder="Total Parts" value="1" min="1" style="flex:1;" />
        </div>
        <select id="sectionName">
          <option value="Top Picks For You">Top Picks For You</option>
          <option value="New Releases">New Releases</option>
          <option value="In The Spotlight">In The Spotlight</option>
        </select>
        <select id="dubbingTag"><option value="Hindi Dubbed">Hindi Dubbed</option></select>
        <input type="file" id="mediaFiles" accept="video/*,image/*" multiple onchange="onFilePicked()" />
        <div id="pickedInfo" style="font-size:12px; color:#fbbf24;"></div>
        <button class="form-btn primary" id="uploadBtn" onclick="uploadMedia()">Upload to Feed</button>
        <p id="statusMsg" style="font-size:12px; color:#4ade80;"></p>
        <div style="margin-top:8px; border-top:1px solid #2a2a2a; padding-top:10px;">
          <div style="font-size:13px; font-weight:700; margin-bottom:8px;">Manage / Delete Uploaded Media</div>
          <div id="ownerManageList" style="display:flex; flex-direction:column; gap:8px; max-height:190px; overflow-y:auto;"></div>
        </div>
      </div>
      <button class="form-btn secondary" onclick="closePanel()">Close</button>
    </div>
  </div>
  <script>
    let sessionPass = "";
    let items = [];
    let likedIds = new Set();
    let activeShareItem = null;
    let activeCommentItemId = null;
    let scrollTimer = null;
    let imageAutoTimer = null;
    let currentActiveIndex = 0;
    let audioUnlocked = false;
    function enableAudioGlobal() {
      audioUnlocked = true;
      const banner = document.getElementById('soundBanner');
      if (banner) banner.classList.add('hidden');
      const vid = document.getElementById('vid-' + currentActiveIndex);
      if (vid) { vid.muted = false; vid.play().catch(() => {}); }
    }
    document.addEventListener('pointerdown', () => { if (!audioUnlocked) enableAudioGlobal(); }, { once: true });
    function pauseEveryMedia() {
      clearTimeout(imageAutoTimer);
      document.querySelectorAll('#feed video').forEach(v => { v.pause(); v.muted = true; });
    }
    function activateSlide(index) {
      if (!items.length) return;
      if (index < 0 || index >= items.length) index = 0;
      currentActiveIndex = index;
      clearTimeout(imageAutoTimer);
      document.querySelectorAll('#feed video').forEach(v => {
        if (Number(v.dataset.idx) !== index) { v.pause(); v.muted = true; v.currentTime = 0; }
      });
      const currentItem = items[index];
      if (!currentItem) return;
      if (currentItem.mediaType === 'image') {
        imageAutoTimer = setTimeout(() => goToNextSlide(index), 4000);
        return;
      }
      const vid = document.getElementById('vid-' + index);
      if (!vid) return;
      vid.currentTime = 0;
      vid.muted = !audioUnlocked;
      vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
    }
    function goToNextSlide(fromIndex) {
      if (!items.length) return;
      const nextIndex = (fromIndex + 1) < items.length ? (fromIndex + 1) : 0;
      const feed = document.getElementById('feed');
      const targetReel = document.querySelector('.reel[data-index="' + nextIndex + '"]');
      if (feed && targetReel) feed.scrollTo({ top: targetReel.offsetTop, behavior: 'smooth' });
      setTimeout(() => activateSlide(nextIndex), 220);
    }
    function switchTab(tab) {
      document.getElementById('screenHome').classList.toggle('active', tab === 'home');
      document.getElementById('screenReels').classList.toggle('active', tab === 'reels');
      document.getElementById('navHome').classList.toggle('active', tab === 'home');
      document.getElementById('navReels').classList.toggle('active', tab === 'reels');
      if (tab !== 'reels') pauseEveryMedia();
      else activateSlide(currentActiveIndex);
    }
    function onFeedScroll() {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const feed = document.getElementById('feed');
        if (!feed) return;
        const h = feed.clientHeight || window.innerHeight;
        const activeIdx = Math.round(feed.scrollTop / h);
        if (activeIdx !== currentActiveIndex) activateSlide(activeIdx);
      }, 90);
    }
    function fmtTime(sec) {
      if (!sec || isNaN(sec)) return "00:00";
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }
    async function loadAll() {
      try {
        const res = await fetch('/api/videos');
        if (!res.ok) throw new Error('API error');
        items = await res.json();
      } catch (e) { items = []; }
      renderReels();
      renderHome();
      if (sessionPass) renderOwnerManageList();
      if (items.length && document.getElementById('screenReels').classList.contains('active')) {
        setTimeout(() => activateSlide(0), 100);
      }
    }
    function renderReels() {
      const feed = document.getElementById('feed');
      if (!items.length) {
        feed.innerHTML = '<div class="empty">No clips available yet.<br>Tap Panel Menu below to upload.</div>';
        return;
      }
      feed.innerHTML = items.map((item, i) => {
        const isLiked = likedIds.has(item.id);
        const commentCount = Array.isArray(item.comments) ? item.comments.length : 0;
        const mediaEl = item.mediaType === 'image'
          ? '<img class="feed-img" src="' + escapeHtml(item.url) + '" alt="' + escapeHtml(item.title) + '" />'
          : '<video id="vid-' + i + '" data-idx="' + i + '" src="' + escapeHtml(item.url) + '" playsinline autoplay muted preload="auto" onclick="toggleSoundOrPause(' + i + ')" ontimeupdate="updateBar(' + i + ')" onended="goToNextSlide(' + i + ')"></video>';
        return '<div class="reel" data-index="' + i + '">' + mediaEl +
          '<div class="right-rail">' +
          '<button class="rail-btn" onclick="toggleLike(' + item.id + ')"><span class="rail-count">Like ' + (item.likes || 0) + '</span></button>' +
          '<button class="rail-btn" onclick="openComments(' + item.id + ')"><span class="rail-count">Comments ' + commentCount + '</span></button>' +
          '<button class="rail-btn" onclick="openShare(' + i + ')"><span class="rail-count">Share</span></button>' +
          '</div>' +
          '<div class="bottom-meta">' +
          '<div class="creator-row"><span class="creator-name">mazaoriginals</span><span class="dub-pill">' + escapeHtml(item.dubbing || 'Hindi Dubbed') + '</span></div>' +
          '<div class="time-row" id="time-' + i + '">00:00 / 00:00</div>' +
          '<div class="progress-track"><div class="progress-fill" id="bar-' + i + '"></div></div>' +
          '<div class="part-bar" onclick="switchTab(\\'home\\')"><span>Part ' + (item.partNum || 1) + '/' + (item.totalParts || 1) + ' • ' + escapeHtml(item.seriesName || item.title) + '</span><span class="part-all">All Parts &gt;</span></div>' +
          '</div></div>';
      }).join('');
    }
    function renderHome() {
      const wrap = document.getElementById('homeSections');
      if (!items.length) {
        wrap.innerHTML = '<div class="empty">No titles yet. Upload from Panel Menu.</div>';
        return;
      }
      const sections = ["Top Picks For You", "New Releases", "In The Spotlight"];
      wrap.innerHTML = sections.map(sec => {
        const list = items.filter(x => (x.section || "Top Picks For You") === sec);
        if (!list.length) return "";
        const cards = list.map(item => {
          const idx = items.findIndex(x => x.id === item.id);
          const thumb = item.mediaType === 'image'
            ? '<img class="poster-thumb" src="' + escapeHtml(item.url) + '" />'
            : '<video class="poster-thumb" src="' + escapeHtml(item.url) + '" muted preload="metadata"></video>';
          return '<div class="poster-card" onclick="jumpToReel(' + idx + ')">' + thumb + '<div class="poster-caption">' + escapeHtml(item.seriesName || item.title) + '</div></div>';
        }).join('');
        return '<div class="sec-title">' + sec + '</div><div class="poster-grid">' + cards + '</div>';
      }).join('');
    }
    function jumpToReel(idx) {
      switchTab('reels');
      const feed = document.getElementById('feed');
      const reel = document.querySelector('.reel[data-index="' + idx + '"]');
      if (feed && reel) feed.scrollTo({ top: reel.offsetTop, behavior: 'auto' });
      setTimeout(() => activateSlide(idx), 60);
    }
    function toggleSoundOrPause(i) {
      const vid = document.getElementById('vid-' + i);
      if (!vid) return;
      if (vid.muted) { enableAudioGlobal(); return; }
      if (vid.paused) vid.play().catch(() => {}); else vid.pause();
    }
    function updateBar(i) {
      const vid = document.getElementById('vid-' + i);
      const bar = document.getElementById('bar-' + i);
      const timeEl = document.getElementById('time-' + i);
      if (!vid || !vid.duration) return;
      if (bar) bar.style.width = ((vid.currentTime / vid.duration) * 100) + '%';
      if (timeEl) timeEl.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(vid.duration);
    }
    async function toggleLike(id) {
      const already = likedIds.has(id);
      const delta = already ? -1 : 1;
      if (already) likedIds.delete(id); else likedIds.add(id);
      const res = await fetch('/api/like/' + id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta })
      });
      if (res.ok) {
        const data = await res.json();
        const item = items.find(x => x.id === id);
        if (item) item.likes = data.likes;
        renderReels();
        activateSlide(currentActiveIndex);
      }
    }
    function openComments(id) { pauseEveryMedia(); activeCommentItemId = id; renderCommentList(); document.getElementById('commentModal').classList.add('active'); }
    function closeComments() { activeCommentItemId = null; document.getElementById('commentModal').classList.remove('active'); activateSlide(currentActiveIndex); }
    function renderCommentList() {
      const item = items.find(x => x.id === activeCommentItemId);
      const listEl = document.getElementById('commentList');
      const comments = (item && Array.isArray(item.comments)) ? item.comments : [];
      listEl.innerHTML = comments.length
        ? comments.slice().reverse().map(c => '<div class="comment-item">' + escapeHtml(c.text) + '</div>').join('')
        : '<div style="color:#888; font-size:12px;">No comments yet.</div>';
    }
    function addEmoji(emoji) { const inp = document.getElementById('commentInput'); inp.value = (inp.value || '') + emoji; inp.focus(); }
    async function sendComment() {
      if (!activeCommentItemId) return;
      const inp = document.getElementById('commentInput');
      const text = inp.value.trim();
      if (!text) return;
      const res = await fetch('/api/comment/' + activeCommentItemId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      if (res.ok) {
        const data = await res.json();
        const item = items.find(x => x.id === activeCommentItemId);
        if (item) item.comments = data.comments;
        inp.value = '';
        renderCommentList();
        renderReels();
      }
    }
    function openShare(idx) { pauseEveryMedia(); activeShareItem = items[idx] || null; document.getElementById('shareModal').classList.add('active'); }
    function closeShare() { document.getElementById('shareModal').classList.remove('active'); activateSlide(currentActiveIndex); }
    function shareTo(platform) {
      const label = activeShareItem ? (activeShareItem.seriesName || activeShareItem.title) : '${APP_TITLE}';
      const fullText = encodeURIComponent(label + ' - ' + window.location.href);
      const encUrl = encodeURIComponent(window.location.href);
      if (platform === 'whatsapp') window.open('https://wa.me/?text=' + fullText, '_blank');
      else if (platform === 'messenger') window.open('https://www.facebook.com/dialog/send?link=' + encUrl + '&redirect_uri=' + encUrl, '_blank');
      else if (platform === 'instagram') window.open('https://www.instagram.com/', '_blank');
      else if (platform === 'facebook') window.open('https://www.facebook.com/sharer/sharer.php?u=' + encUrl, '_blank');
      else if (platform === 'tiktok') window.open('https://www.tiktok.com/', '_blank');
    }
    function openPanel() { pauseEveryMedia(); document.getElementById('panelModal').classList.add('active'); }
    function closePanel() { document.getElementById('panelModal').classList.remove('active'); activateSlide(currentActiveIndex); }
    function onFilePicked() {
      const files = document.getElementById('mediaFiles').files;
      document.getElementById('pickedInfo').textContent = (files && files.length) ? (files.length + ' file(s) ready to upload') : '';
      document.getElementById('statusMsg').textContent = '';
    }
    async function unlockPanel() {
      const pass = document.getElementById('panelPass').value.trim();
      if (!pass) return alert('Please enter password');
      const res = await fetch('/api/verify-panel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pass })
      });
      if (res.ok) {
        sessionPass = pass;
        document.getElementById('lockBox').style.display = 'none';
        document.getElementById('uploadBox').style.display = 'flex';
        renderOwnerManageList();
      } else alert('Invalid password');
    }
    function renderOwnerManageList() {
      const box = document.getElementById('ownerManageList');
      if (!box) return;
      box.innerHTML = items.length
        ? items.map(item => '<div class="manage-row"><span>' + escapeHtml(item.seriesName || item.title) + ' (Part ' + (item.partNum || 1) + ')</span><button class="del-btn" onclick="deleteItem(' + item.id + ')">Delete</button></div>').join('')
        : '<div style="color:#888; font-size:12px;">No uploaded items to delete.</div>';
    }
    async function deleteItem(id) {
      if (!sessionPass) return alert('Unlock Panel Menu first');
      const res = await fetch('/api/delete/' + id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: sessionPass })
      });
      if (res.ok) await loadAll();
      else alert('Delete failed');
    }
    async function uploadMedia() {
      const fileInput = document.getElementById('mediaFiles');
      const files = fileInput.files;
      const seriesName = document.getElementById('seriesName').value.trim() || '${APP_TITLE} Originals';
      let startPart = Number(document.getElementById('partNum').value) || 1;
      let totalParts = Number(document.getElementById('totalParts').value) || 1;
      const section = document.getElementById('sectionName').value;
      const dubbing = document.getElementById('dubbingTag').value;
      const status = document.getElementById('statusMsg');
      const btn = document.getElementById('uploadBtn');
      if (!sessionPass) { status.textContent = 'Unlock Panel Menu first.'; return; }
      if (!files || !files.length) { status.textContent = 'Choose a video/image first.'; return; }
      btn.disabled = true;
      try {
        for (let i = 0; i < files.length; i++) {
          const partVal = startPart + i;
          status.textContent = 'Uploading ' + (i + 1) + ' / ' + files.length + '...';
          const fd = new FormData();
          fd.append('password', sessionPass);
          fd.append('title', seriesName + ' - Part ' + partVal);
          fd.append('seriesName', seriesName);
          fd.append('partNum', String(partVal));
          fd.append('totalParts', String(Math.max(totalParts, partVal)));
          fd.append('section', section);
          fd.append('dubbing', dubbing);
          fd.append('media', files[i]);
          await fetch('/api/upload', { method: 'POST', body: fd });
        }
        const nextPart = startPart + files.length;
        document.getElementById('partNum').value = String(nextPart);
        if (totalParts < nextPart) document.getElementById('totalParts').value = String(nextPart);
        fileInput.value = '';
        document.getElementById('pickedInfo').textContent = '';
        status.textContent = 'Uploaded ' + files.length + ' item(s).';
        await loadAll();
      } finally { btn.disabled = false; }
    }
    loadAll();
  </script>
</body>
</html>`;

app.get('/', (req, res) => {
  res.type('html').send(INDEX_HTML);
});

app.post('/api/verify-panel', (req, res) => {
  const { password } = req.body || {};
  if (!isValidPass(password)) return res.status(401).json({ ok: false, message: 'Invalid password' });
  return res.json({ ok: true });
});

app.get('/api/videos', (req, res) => {
  res.json(videos);
});

app.post('/api/like/:id', (req, res) => {
  const id = Number(req.params.id);
  const item = videos.find(x => x.id === id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  const delta = Number(req.body?.delta) === -1 ? -1 : 1;
  item.likes = Math.max(0, (item.likes || 0) + delta);
  res.json({ likes: item.likes });
});

app.post('/api/comment/:id', (req, res) => {
  const id = Number(req.params.id);
  const item = videos.find(x => x.id === id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Empty comment' });
  item.comments = Array.isArray(item.comments) ? item.comments : [];
  item.comments.push({ id: Date.now(), text });
  res.json({ comments: item.comments });
});

app.post('/api/upload', upload.single('media'), (req, res) => {
  if (!isValidPass(req.body?.password)) {
    if (req.file?.path) fs.unlink(req.file.path, () => {});
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!req.file) return res.status(400).json({ error: 'No media file uploaded' });
  const isImage = req.file.mimetype.startsWith('image/');
  const seriesName = String(req.body.seriesName || `${APP_TITLE} Originals`).trim();
  const partNum = Math.max(1, Number(req.body.partNum) || 1);
  const totalParts = Math.max(partNum, Number(req.body.totalParts) || partNum);
  const section = String(req.body.section || 'Top Picks For You').trim();
  const dubbing = String(req.body.dubbing || 'Hindi Dubbed').trim();
  const title = String(req.body.title || `${seriesName} - Part ${partNum}`).trim();
  const newItem = {
    id: nextId++,
    title,
    seriesName,
    partNum,
    totalParts,
    section,
    dubbing,
    mediaType: isImage ? 'image' : 'video',
    url: `/uploads/${req.file.filename}`,
    filename: req.file.filename,
    likes: 0,
    comments: []
  };
  videos.unshift(newItem);
  res.json({ ok: true, item: newItem });
});

app.post('/api/delete/:id', (req, res) => {
  if (!isValidPass(req.body?.password)) return res.status(401).json({ error: 'Unauthorized' });
  const id = Number(req.params.id);
  const idx = videos.findIndex(x => x.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const [removed] = videos.splice(idx, 1);
  if (removed?.filename) fs.unlink(path.join(uploadDir, removed.filename), () => {});
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  res.status(400).json({ error: err.message || 'Request failed' });
});

app.listen(PORT, () => {
  console.log(`${APP_TITLE} server running on port ${PORT}`);
});
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 8080;
const PANEL_PASS = process.env.PANEL_PASS || '';
const APP_TITLE = process.env.APP_TITLE || 'Maza App';

const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  }
});

const allowedMimes = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedMimes.has(file.mimetype)) cb(null, true);
    else cb(new Error('Unsupported file type'));
  }
});

app.use(express.json());
app.use('/uploads', express.static(uploadDir));

let videos = [];
let nextId = 1;

function isValidPass(pass) {
  return Boolean(PANEL_PASS) && String(pass || '') === PANEL_PASS;
}

const INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${APP_TITLE}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
    body { background: #000; color: #fff; overflow: hidden; }
    .screen { display: none; height: calc(100vh - 58px); width: 100vw; overflow-y: auto; }
    .screen.active { display: block; }

    .feed { height: 100%; overflow-y: scroll; scroll-snap-type: y mandatory; scroll-behavior: smooth; }
    .reel { position: relative; height: 100%; width: 100%; scroll-snap-align: start; background: #050505; display: flex; align-items: center; justify-content: center; }
    video, .feed-img { width: 100%; height: 100%; object-fit: cover; }

    .sound-banner {
      position: fixed;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.75);
      border: 1px solid rgba(255, 212, 59, 0.6);
      color: #ffd43b;
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 700;
      z-index: 80;
      cursor: pointer;
    }
    .sound-banner.hidden { display: none; }

    .right-rail {
      position: absolute;
      right: 12px;
      bottom: 118px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      z-index: 20;
    }
    .rail-btn {
      background: transparent;
      border: none;
      color: #fff;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      text-shadow: 0 1px 4px rgba(0,0,0,0.9);
    }
    .rail-count { font-size: 12px; font-weight: 600; }

    .bottom-meta {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0));
      padding: 14px 14px 8px 14px;
      z-index: 15;
    }
    .creator-row { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    .creator-name { font-size: 15px; font-weight: 700; }
    .dub-pill {
      font-size: 11px;
      background: rgba(255, 215, 0, 0.2);
      border: 1px solid rgba(255, 215, 0, 0.55);
      color: #ffe066;
      padding: 2px 8px;
      border-radius: 10px;
      font-weight: 600;
    }
    .time-row { font-size: 11px; color: #ddd; margin-bottom: 8px; }
    .progress-track {
      width: 100%;
      height: 3px;
      background: rgba(255,255,255,0.28);
      border-radius: 2px;
      overflow: hidden;
      margin-bottom: 10px;
    }
    .progress-fill {
      width: 0%;
      height: 100%;
      background: #fff;
      transition: width 0.2s linear;
    }
    .part-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(255,255,255,0.12);
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .part-all { color: #ffd43b; font-size: 12px; }

    .home-wrap { padding: 14px; }
    .home-header { font-size: 18px; font-weight: 700; margin-bottom: 14px; }
    .sec-title { font-size: 16px; font-weight: 700; margin: 14px 0 10px 0; }
    .poster-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .poster-card { cursor: pointer; }
    .poster-thumb {
      width: 100%;
      aspect-ratio: 3 / 4;
      border-radius: 8px;
      object-fit: cover;
      background: #1a1a1a;
      display: block;
    }
    .poster-caption {
      font-size: 12px;
      color: #eee;
      margin-top: 5px;
      line-height: 1.25;
    }

    .bottom-nav {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      height: 58px;
      background: #0b0b0b;
      border-top: 1px solid #222;
      display: flex;
      align-items: center;
      justify-content: space-around;
      z-index: 60;
    }
    .nav-btn {
      background: transparent;
      border: none;
      color: #9ca3af;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      font-size: 10px;
      cursor: pointer;
      padding: 4px 8px;
    }
    .nav-btn.active { color: #fff; font-weight: 700; }

    .modal {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.92);
      z-index: 100;
      padding: 20px;
      flex-direction: column;
      justify-content: center;
      gap: 12px;
    }
    .modal.active { display: flex; }
    .card {
      background: #141414;
      border: 1px solid #2a2a2a;
      border-radius: 14px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-height: 86vh;
      overflow-y: auto;
    }
    .share-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .share-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7px;
      background: #1e1e1e;
      border: 1px solid #333;
      color: #fff;
      padding: 12px;
      border-radius: 12px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }
    .emoji-bar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .emoji-chip {
      background: #222;
      border: 1px solid #333;
      border-radius: 18px;
      padding: 5px 10px;
      font-size: 15px;
      cursor: pointer;
    }
    .comment-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 220px;
      overflow-y: auto;
      padding: 4px 0;
    }
    .comment-item {
      background: #1c1c1c;
      border: 1px solid #2c2c2c;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 13px;
      color: #f3f4f6;
      word-break: break-word;
    }
    .manage-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #1b1b1b;
      border: 1px solid #2c2c2c;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
    }
    .del-btn {
      background: #dc2626;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }
    input, select, button.form-btn {
      padding: 11px;
      border-radius: 8px;
      border: 1px solid #333;
      font-size: 14px;
    }
    input, select { background: #141414; color: #fff; }
    button.primary { background: #ffd43b; color: #000; border: none; font-weight: 700; cursor: pointer; }
    button.secondary { background: #222; color: #ddd; border: 1px solid #333; cursor: pointer; }
    .empty { height: 75vh; display: flex; align-items: center; justify-content: center; text-align: center; color: #aaa; padding: 20px; }
  </style>
</head>
<body>
  <button class="sound-banner" id="soundBanner" onclick="enableAudioGlobal()">Tap once for Sound</button>
  <section class="screen active" id="screenReels"><div class="feed" id="feed" onscroll="onFeedScroll()"></div></section>
  <section class="screen" id="screenHome"><div class="home-wrap"><div class="home-header">${APP_TITLE}</div><div id="homeSections"></div></div></section>
  <nav class="bottom-nav">
    <button class="nav-btn" id="navHome" onclick="switchTab('home')"><span>Home</span></button>
    <button class="nav-btn active" id="navReels" onclick="switchTab('reels')"><span>Reels</span></button>
    <button class="nav-btn" id="navProfilePanel" onclick="openPanel()"><span>Panel Menu</span></button>
  </nav>
  <div class="modal" id="commentModal">
    <div class="card">
      <h3 style="font-size:17px;">Comments</h3>
      <div class="emoji-bar">
        <button class="emoji-chip" onclick="addEmoji('🔥')">🔥</button>
        <button class="emoji-chip" onclick="addEmoji('😂')">😂</button>
        <button class="emoji-chip" onclick="addEmoji('❤️')">❤️</button>
        <button class="emoji-chip" onclick="addEmoji('👏')">👏</button>
        <button class="emoji-chip" onclick="addEmoji('😍')">😍</button>
        <button class="emoji-chip" onclick="addEmoji('💯')">💯</button>
      </div>
      <div class="comment-list" id="commentList"></div>
      <div style="display:flex; gap:8px;">
        <input type="text" id="commentInput" placeholder="Write a message or emoji..." style="flex:1;" />
        <button class="form-btn primary" onclick="sendComment()">Send</button>
      </div>
      <button class="form-btn secondary" onclick="closeComments()">Close</button>
    </div>
  </div>
  <div class="modal" id="shareModal">
    <div class="card">
      <h3 style="font-size:17px;">Share</h3>
      <div class="share-grid">
        <button class="share-item" onclick="shareTo('whatsapp')"><span>WhatsApp</span></button>
        <button class="share-item" onclick="shareTo('messenger')"><span>Messenger</span></button>
        <button class="share-item" onclick="shareTo('instagram')"><span>Instagram</span></button>
        <button class="share-item" onclick="shareTo('facebook')"><span>Facebook</span></button>
        <button class="share-item" onclick="shareTo('tiktok')" style="grid-column: span 2;"><span>TikTok</span></button>
      </div>
      <button class="form-btn secondary" onclick="closeShare()">Close</button>
    </div>
  </div>
  <div class="modal" id="panelModal">
    <div class="card">
      <h3 style="font-size:18px;">Panel Menu</h3>
      <div id="lockBox" style="display:flex; flex-direction:column; gap:10px;">
        <input type="password" id="panelPass" placeholder="Enter Panel Password" />
        <button class="form-btn primary" onclick="unlockPanel()">Unlock</button>
      </div>
      <div id="uploadBox" style="display:none; flex-direction:column; gap:10px;">
        <input type="text" id="seriesName" placeholder="Drama / Story Title" />
        <div style="display:flex; gap:8px;">
          <input type="number" id="partNum" placeholder="Part #" value="1" min="1" style="flex:1;" />
          <input type="number" id="totalParts" placeholder="Total Parts" value="1" min="1" style="flex:1;" />
        </div>
        <select id="sectionName">
          <option value="Top Picks For You">Top Picks For You</option>
          <option value="New Releases">New Releases</option>
          <option value="In The Spotlight">In The Spotlight</option>
        </select>
        <select id="dubbingTag"><option value="Hindi Dubbed">Hindi Dubbed</option></select>
        <input type="file" id="mediaFiles" accept="video/*,image/*" multiple onchange="onFilePicked()" />
        <div id="pickedInfo" style="font-size:12px; color:#fbbf24;"></div>
        <button class="form-btn primary" id="uploadBtn" onclick="uploadMedia()">Upload to Feed</button>
        <p id="statusMsg" style="font-size:12px; color:#4ade80;"></p>
        <div style="margin-top:8px; border-top:1px solid #2a2a2a; padding-top:10px;">
          <div style="font-size:13px; font-weight:700; margin-bottom:8px;">Manage / Delete Uploaded Media</div>
          <div id="ownerManageList" style="display:flex; flex-direction:column; gap:8px; max-height:190px; overflow-y:auto;"></div>
        </div>
      </div>
      <button class="form-btn secondary" onclick="closePanel()">Close</button>
    </div>
  </div>
  <script>
    let sessionPass = "";
    let items = [];
    let likedIds = new Set();
    let activeShareItem = null;
    let activeCommentItemId = null;
    let scrollTimer = null;
    let imageAutoTimer = null;
    let currentActiveIndex = 0;
    let audioUnlocked = false;
    function enableAudioGlobal() {
      audioUnlocked = true;
      const banner = document.getElementById('soundBanner');
      if (banner) banner.classList.add('hidden');
      const vid = document.getElementById('vid-' + currentActiveIndex);
      if (vid) { vid.muted = false; vid.play().catch(() => {}); }
    }
    document.addEventListener('pointerdown', () => { if (!audioUnlocked) enableAudioGlobal(); }, { once: true });
    function pauseEveryMedia() {
      clearTimeout(imageAutoTimer);
      document.querySelectorAll('#feed video').forEach(v => { v.pause(); v.muted = true; });
    }
    function activateSlide(index) {
      if (!items.length) return;
      if (index < 0 || index >= items.length) index = 0;
      currentActiveIndex = index;
      clearTimeout(imageAutoTimer);
      document.querySelectorAll('#feed video').forEach(v => {
        if (Number(v.dataset.idx) !== index) { v.pause(); v.muted = true; v.currentTime = 0; }
      });
      const currentItem = items[index];
      if (!currentItem) return;
      if (currentItem.mediaType === 'image') {
        imageAutoTimer = setTimeout(() => goToNextSlide(index), 4000);
        return;
      }
      const vid = document.getElementById('vid-' + index);
      if (!vid) return;
      vid.currentTime = 0;
      vid.muted = !audioUnlocked;
      vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
    }
    function goToNextSlide(fromIndex) {
      if (!items.length) return;
      const nextIndex = (fromIndex + 1) < items.length ? (fromIndex + 1) : 0;
      const feed = document.getElementById('feed');
      const targetReel = document.querySelector('.reel[data-index="' + nextIndex + '"]');
      if (feed && targetReel) feed.scrollTo({ top: targetReel.offsetTop, behavior: 'smooth' });
      setTimeout(() => activateSlide(nextIndex), 220);
    }
    function switchTab(tab) {
      document.getElementById('screenHome').classList.toggle('active', tab === 'home');
      document.getElementById('screenReels').classList.toggle('active', tab === 'reels');
      document.getElementById('navHome').classList.toggle('active', tab === 'home');
      document.getElementById('navReels').classList.toggle('active', tab === 'reels');
      if (tab !== 'reels') pauseEveryMedia();
      else activateSlide(currentActiveIndex);
    }
    function onFeedScroll() {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const feed = document.getElementById('feed');
        if (!feed) return;
        const h = feed.clientHeight || window.innerHeight;
        const activeIdx = Math.round(feed.scrollTop / h);
        if (activeIdx !== currentActiveIndex) activateSlide(activeIdx);
      }, 90);
    }
    function fmtTime(sec) {
      if (!sec || isNaN(sec)) return "00:00";
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }
    async function loadAll() {
      try {
        const res = await fetch('/api/videos');
        if (!res.ok) throw new Error('API error');
        items = await res.json();
      } catch (e) { items = []; }
      renderReels();
      renderHome();
      if (sessionPass) renderOwnerManageList();
      if (items.length && document.getElementById('screenReels').classList.contains('active')) {
        setTimeout(() => activateSlide(0), 100);
      }
    }
    function renderReels() {
      const feed = document.getElementById('feed');
      if (!items.length) {
        feed.innerHTML = '<div class="empty">No clips available yet.<br>Tap Panel Menu below to upload.</div>';
        return;
      }
      feed.innerHTML = items.map((item, i) => {
        const isLiked = likedIds.has(item.id);
        const commentCount = Array.isArray(item.comments) ? item.comments.length : 0;
        const mediaEl = item.mediaType === 'image'
          ? '<img class="feed-img" src="' + escapeHtml(item.url) + '" alt="' + escapeHtml(item.title) + '" />'
          : '<video id="vid-' + i + '" data-idx="' + i + '" src="' + escapeHtml(item.url) + '" playsinline autoplay muted preload="auto" onclick="toggleSoundOrPause(' + i + ')" ontimeupdate="updateBar(' + i + ')" onended="goToNextSlide(' + i + ')"></video>';
        return '<div class="reel" data-index="' + i + '">' + mediaEl +
          '<div class="right-rail">' +
          '<button class="rail-btn" onclick="toggleLike(' + item.id + ')"><span class="rail-count">Like ' + (item.likes || 0) + '</span></button>' +
          '<button class="rail-btn" onclick="openComments(' + item.id + ')"><span class="rail-count">Comments ' + commentCount + '</span></button>' +
          '<button class="rail-btn" onclick="openShare(' + i + ')"><span class="rail-count">Share</span></button>' +
          '</div>' +
          '<div class="bottom-meta">' +
          '<div class="creator-row"><span class="creator-name">mazaoriginals</span><span class="dub-pill">' + escapeHtml(item.dubbing || 'Hindi Dubbed') + '</span></div>' +
          '<div class="time-row" id="time-' + i + '">00:00 / 00:00</div>' +
          '<div class="progress-track"><div class="progress-fill" id="bar-' + i + '"></div></div>' +
          '<div class="part-bar" onclick="switchTab(\\'home\\')"><span>Part ' + (item.partNum || 1) + '/' + (item.totalParts || 1) + ' • ' + escapeHtml(item.seriesName || item.title) + '</span><span class="part-all">All Parts &gt;</span></div>' +
          '</div></div>';
      }).join('');
    }
    function renderHome() {
      const wrap = document.getElementById('homeSections');
      if (!items.length) {
        wrap.innerHTML = '<div class="empty">No titles yet. Upload from Panel Menu.</div>';
        return;
      }
      const sections = ["Top Picks For You", "New Releases", "In The Spotlight"];
      wrap.innerHTML = sections.map(sec => {
        const list = items.filter(x => (x.section || "Top Picks For You") === sec);
        if (!list.length) return "";
        const cards = list.map(item => {
          const idx = items.findIndex(x => x.id === item.id);
          const thumb = item.mediaType === 'image'
            ? '<img class="poster-thumb" src="' + escapeHtml(item.url) + '" />'
            : '<video class="poster-thumb" src="' + escapeHtml(item.url) + '" muted preload="metadata"></video>';
          return '<div class="poster-card" onclick="jumpToReel(' + idx + ')">' + thumb + '<div class="poster-caption">' + escapeHtml(item.seriesName || item.title) + '</div></div>';
        }).join('');
        return '<div class="sec-title">' + sec + '</div><div class="poster-grid">' + cards + '</div>';
      }).join('');
    }
    function jumpToReel(idx) {
      switchTab('reels');
      const feed = document.getElementById('feed');
      const reel = document.querySelector('.reel[data-index="' + idx + '"]');
      if (feed && reel) feed.scrollTo({ top: reel.offsetTop, behavior: 'auto' });
      setTimeout(() => activateSlide(idx), 60);
    }
    function toggleSoundOrPause(i) {
      const vid = document.getElementById('vid-' + i);
      if (!vid) return;
      if (vid.muted) { enableAudioGlobal(); return; }
      if (vid.paused) vid.play().catch(() => {}); else vid.pause();
    }
    function updateBar(i) {
      const vid = document.getElementById('vid-' + i);
      const bar = document.getElementById('bar-' + i);
      const timeEl = document.getElementById('time-' + i);
      if (!vid || !vid.duration) return;
      if (bar) bar.style.width = ((vid.currentTime / vid.duration) * 100) + '%';
      if (timeEl) timeEl.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(vid.duration);
    }
    async function toggleLike(id) {
      const already = likedIds.has(id);
      const delta = already ? -1 : 1;
      if (already) likedIds.delete(id); else likedIds.add(id);
      const res = await fetch('/api/like/' + id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta })
      });
      if (res.ok) {
        const data = await res.json();
        const item = items.find(x => x.id === id);
        if (item) item.likes = data.likes;
        renderReels();
        activateSlide(currentActiveIndex);
      }
    }
    function openComments(id) { pauseEveryMedia(); activeCommentItemId = id; renderCommentList(); document.getElementById('commentModal').classList.add('active'); }
    function closeComments() { activeCommentItemId = null; document.getElementById('commentModal').classList.remove('active'); activateSlide(currentActiveIndex); }
    function renderCommentList() {
      const item = items.find(x => x.id === activeCommentItemId);
      const listEl = document.getElementById('commentList');
      const comments = (item && Array.isArray(item.comments)) ? item.comments : [];
      listEl.innerHTML = comments.length
        ? comments.slice().reverse().map(c => '<div class="comment-item">' + escapeHtml(c.text) + '</div>').join('')
        : '<div style="color:#888; font-size:12px;">No comments yet.</div>';
    }
    function addEmoji(emoji) { const inp = document.getElementById('commentInput'); inp.value = (inp.value || '') + emoji; inp.focus(); }
    async function sendComment() {
      if (!activeCommentItemId) return;
      const inp = document.getElementById('commentInput');
      const text = inp.value.trim();
      if (!text) return;
      const res = await fetch('/api/comment/' + activeCommentItemId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      if (res.ok) {
        const data = await res.json();
        const item = items.find(x => x.id === activeCommentItemId);
        if (item) item.comments = data.comments;
        inp.value = '';
        renderCommentList();
        renderReels();
      }
    }
    function openShare(idx) { pauseEveryMedia(); activeShareItem = items[idx] || null; document.getElementById('shareModal').classList.add('active'); }
    function closeShare() { document.getElementById('shareModal').classList.remove('active'); activateSlide(currentActiveIndex); }
    function shareTo(platform) {
      const label = activeShareItem ? (activeShareItem.seriesName || activeShareItem.title) : '${APP_TITLE}';
      const fullText = encodeURIComponent(label + ' - ' + window.location.href);
      const encUrl = encodeURIComponent(window.location.href);
      if (platform === 'whatsapp') window.open('https://wa.me/?text=' + fullText, '_blank');
      else if (platform === 'messenger') window.open('https://www.facebook.com/dialog/send?link=' + encUrl + '&redirect_uri=' + encUrl, '_blank');
      else if (platform === 'instagram') window.open('https://www.instagram.com/', '_blank');
      else if (platform === 'facebook') window.open('https://www.facebook.com/sharer/sharer.php?u=' + encUrl, '_blank');
      else if (platform === 'tiktok') window.open('https://www.tiktok.com/', '_blank');
    }
    function openPanel() { pauseEveryMedia(); document.getElementById('panelModal').classList.add('active'); }
    function closePanel() { document.getElementById('panelModal').classList.remove('active'); activateSlide(currentActiveIndex); }
    function onFilePicked() {
      const files = document.getElementById('mediaFiles').files;
      document.getElementById('pickedInfo').textContent = (files && files.length) ? (files.length + ' file(s) ready to upload') : '';
      document.getElementById('statusMsg').textContent = '';
    }
    async function unlockPanel() {
      const pass = document.getElementById('panelPass').value.trim();
      if (!pass) return alert('Please enter password');
      const res = await fetch('/api/verify-panel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pass })
      });
      if (res.ok) {
        sessionPass = pass;
        document.getElementById('lockBox').style.display = 'none';
        document.getElementById('uploadBox').style.display = 'flex';
        renderOwnerManageList();
      } else alert('Invalid password');
    }
    function renderOwnerManageList() {
      const box = document.getElementById('ownerManageList');
      if (!box) return;
      box.innerHTML = items.length
        ? items.map(item => '<div class="manage-row"><span>' + escapeHtml(item.seriesName || item.title) + ' (Part ' + (item.partNum || 1) + ')</span><button class="del-btn" onclick="deleteItem(' + item.id + ')">Delete</button></div>').join('')
        : '<div style="color:#888; font-size:12px;">No uploaded items to delete.</div>';
    }
    async function deleteItem(id) {
      if (!sessionPass) return alert('Unlock Panel Menu first');
      const res = await fetch('/api/delete/' + id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: sessionPass })
      });
      if (res.ok) await loadAll();
      else alert('Delete failed');
    }
    async function uploadMedia() {
      const fileInput = document.getElementById('mediaFiles');
      const files = fileInput.files;
      const seriesName = document.getElementById('seriesName').value.trim() || '${APP_TITLE} Originals';
      let startPart = Number(document.getElementById('partNum').value) || 1;
      let totalParts = Number(document.getElementById('totalParts').value) || 1;
      const section = document.getElementById('sectionName').value;
      const dubbing = document.getElementById('dubbingTag').value;
      const status = document.getElementById('statusMsg');
      const btn = document.getElementById('uploadBtn');
      if (!sessionPass) { status.textContent = 'Unlock Panel Menu first.'; return; }
      if (!files || !files.length) { status.textContent = 'Choose a video/image first.'; return; }
      btn.disabled = true;
      try {
        for (let i = 0; i < files.length; i++) {
          const partVal = startPart + i;
          status.textContent = 'Uploading ' + (i + 1) + ' / ' + files.length + '...';
          const fd = new FormData();
          fd.append('password', sessionPass);
          fd.append('title', seriesName + ' - Part ' + partVal);
          fd.append('seriesName', seriesName);
          fd.append('partNum', String(partVal));
          fd.append('totalParts', String(Math.max(totalParts, partVal)));
          fd.append('section', section);
          fd.append('dubbing', dubbing);
          fd.append('media', files[i]);
          await fetch('/api/upload', { method: 'POST', body: fd });
        }
        const nextPart = startPart + files.length;
        document.getElementById('partNum').value = String(nextPart);
        if (totalParts < nextPart) document.getElementById('totalParts').value = String(nextPart);
        fileInput.value = '';
        document.getElementById('pickedInfo').textContent = '';
        status.textContent = 'Uploaded ' + files.length + ' item(s).';
        await loadAll();
      } finally { btn.disabled = false; }
    }
    loadAll();
  </script>
</body>
</html>`;

app.get('/', (req, res) => {
  res.type('html').send(INDEX_HTML);
});

app.post('/api/verify-panel', (req, res) => {
  const { password } = req.body || {};
  if (!isValidPass(password)) return res.status(401).json({ ok: false, message: 'Invalid password' });
  return res.json({ ok: true });
});

app.get('/api/videos', (req, res) => {
  res.json(videos);
});

app.post('/api/like/:id', (req, res) => {
  const id = Number(req.params.id);
  const item = videos.find(x => x.id === id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  const delta = Number(req.body?.delta) === -1 ? -1 : 1;
  item.likes = Math.max(0, (item.likes || 0) + delta);
  res.json({ likes: item.likes });
});

app.post('/api/comment/:id', (req, res) => {
  const id = Number(req.params.id);
  const item = videos.find(x => x.id === id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Empty comment' });
  item.comments = Array.isArray(item.comments) ? item.comments : [];
  item.comments.push({ id: Date.now(), text });
  res.json({ comments: item.comments });
});

app.post('/api/upload', upload.single('media'), (req, res) => {
  if (!isValidPass(req.body?.password)) {
    if (req.file?.path) fs.unlink(req.file.path, () => {});
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!req.file) return res.status(400).json({ error: 'No media file uploaded' });
  const isImage = req.file.mimetype.startsWith('image/');
  const seriesName = String(req.body.seriesName || `${APP_TITLE} Originals`).trim();
  const partNum = Math.max(1, Number(req.body.partNum) || 1);
  const totalParts = Math.max(partNum, Number(req.body.totalParts) || partNum);
  const section = String(req.body.section || 'Top Picks For You').trim();
  const dubbing = String(req.body.dubbing || 'Hindi Dubbed').trim();
  const title = String(req.body.title || `${seriesName} - Part ${partNum}`).trim();
  const newItem = {
    id: nextId++,
    title,
    seriesName,
    partNum,
    totalParts,
    section,
    dubbing,
    mediaType: isImage ? 'image' : 'video',
    url: `/uploads/${req.file.filename}`,
    filename: req.file.filename,
    likes: 0,
    comments: []
  };
  videos.unshift(newItem);
  res.json({ ok: true, item: newItem });
});

app.post('/api/delete/:id', (req, res) => {
  if (!isValidPass(req.body?.password)) return res.status(401).json({ error: 'Unauthorized' });
  const id = Number(req.params.id);
  const idx = videos.findIndex(x => x.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const [removed] = videos.splice(idx, 1);
  if (removed?.filename) fs.unlink(path.join(uploadDir, removed.filename), () => {});
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  res.status(400).json({ error: err.message || 'Request failed' });
});

app.listen(PORT, () => {
  console.log(`${APP_TITLE} server running on port ${PORT}`);
});
