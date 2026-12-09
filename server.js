const express = require('express');
const zlib = require('zlib');
const app = express();

const PORT = process.env.PORT || 3000;
const PANEL_PASS =
  process.env.PANEL_PASS ||
  'SWKHSMPQRVWXYZMAPKQRXTVWXMATR12345678910100010101025';

app.use(express.json({ limit: '300mb' }));

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function createSolidPng(size, r, g, b) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowLen = 1 + size * 3;
  const raw = Buffer.alloc(rowLen * size);
  for (let y = 0; y < size; y++) {
    const start = y * rowLen;
    raw[start] = 0;
    for (let x = 0; x < size; x++) {
      const idx = start + 1 + x * 3;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

const icon192Buffer = createSolidPng(192, 16, 15, 29);
const icon512Buffer = createSolidPng(512, 16, 15, 29);

let posts = [
  {
    id: '1',
    creator: 'mazaoriginals',
    tag: 'Hindi Dubbed',
    title: 'Part 1 - Reel Clip',
    caption: 'Auto-next video and phone volume control enabled.',
    videoUrl: '',
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  },
  {
    id: '2',
    creator: 'mazaoriginals',
    tag: 'Hindi Dubbed',
    title: 'Part 2 - Next Reel',
    caption: 'Automatically moves to the next video when current finishes.',
    videoUrl: '',
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  }
];

const uploadSessions = new Map();

function findPostById(id) {
  const target = String(id == null ? '' : id).trim();
  if (!target) return null;
  return posts.find((item) => String(item.id).trim() === target) || null;
}

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, service: 'Maza-app' });
});

app.get('/icon-192.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).send(icon192Buffer);
});

app.get('/icon-512.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).send(icon512Buffer);
});

app.get('/manifest.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.json({
    name: 'MAZA',
    short_name: 'MAZA',
    description: 'MAZA video reels feed',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png'
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png'
      }
    ]
  });
});

app.get('/api/posts', (req, res) => {
  res.json({ posts });
});

app.post('/api/posts', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Invalid password.' });
  }

  const title = String(req.body.title || '').trim();
  const caption = String(req.body.caption || '').trim();
  const tag = String(req.body.tag || 'Hindi Dubbed').trim() || 'Hindi Dubbed';
  const creator = String(req.body.creator || 'mazaoriginals').trim() || 'mazaoriginals';
  const videoUrl = String(req.body.videoUrl || '').trim();

  if (!title && !caption && !videoUrl) {
    return res.status(400).json({ error: 'Please select a video or enter details.' });
  }

  if (videoUrl.length > 260000000) {
    return res.status(413).json({
      error: 'Video too large even for extended upload limit.'
    });
  }

  const newPost = {
    id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
    creator,
    tag,
    title: title || 'New Reel',
    caption,
    videoUrl,
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  };

  posts.unshift(newPost);
  return res.status(201).json({ post: newPost, posts });
});

app.post('/api/uploads/init', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Invalid password.' });
  }

  const uploadId = 'up_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const totalChunks = Math.max(1, Number(req.body.totalChunks) || 1);
  uploadSessions.set(uploadId, {
    creator: String(req.body.creator || 'mazaoriginals').trim() || 'mazaoriginals',
    tag: String(req.body.tag || 'Hindi Dubbed').trim() || 'Hindi Dubbed',
    title: String(req.body.title || 'New Reel').trim() || 'New Reel',
    caption: String(req.body.caption || '').trim(),
    mimeType: String(req.body.mimeType || 'video/mp4').trim() || 'video/mp4',
    totalChunks,
    chunks: new Array(totalChunks).fill('')
  });

  return res.status(201).json({ uploadId, totalChunks });
});

app.post('/api/uploads/chunk', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Invalid password.' });
  }

  const uploadId = String(req.body.uploadId || '').trim();
  const index = Number(req.body.index);
  const chunk = String(req.body.chunk || '');
  const session = uploadSessions.get(uploadId);

  if (!session) {
    return res.status(404).json({ error: 'Upload session not found.' });
  }
  if (!Number.isInteger(index) || index < 0 || index >= session.totalChunks) {
    return res.status(400).json({ error: 'Invalid chunk index.' });
  }

  session.chunks[index] = chunk;
  const received = session.chunks.filter((c) => c.length > 0).length;
  return res.json({ ok: true, received, totalChunks: session.totalChunks });
});

app.post('/api/uploads/complete', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Invalid password.' });
  }

  const uploadId = String(req.body.uploadId || '').trim();
  const session = uploadSessions.get(uploadId);
  if (!session) {
    return res.status(404).json({ error: 'Upload session not found.' });
  }

  const missingIndex = session.chunks.findIndex((c) => !c);
  if (missingIndex !== -1) {
    return res.status(400).json({ error: 'Missing chunk #' + (missingIndex + 1) });
  }

  const base64Data = session.chunks.join('');
  uploadSessions.delete(uploadId);

  const videoUrl = 'data:' + session.mimeType + ';base64,' + base64Data;
  const newPost = {
    id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
    creator: session.creator,
    tag: session.tag,
    title: session.title,
    caption: session.caption,
    videoUrl,
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  };

  posts.unshift(newPost);
  return res.status(201).json({ post: newPost, posts });
});

app.post('/api/posts/:id/like', (req, res) => {
  const post = findPostById(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  post.likes = Number(post.likes || 0) + 1;
  return res.json({ ok: true, id: post.id, likes: post.likes, posts });
});

app.post('/api/posts/:id/comment', (req, res) => {
  const post = findPostById(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  const text = String(req.body.text || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Comment cannot be empty.' });
  }
  post.comments = Array.isArray(post.comments) ? post.comments : [];
  post.comments.push({ id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6), text });
  return res.status(201).json({ ok: true, id: post.id, comments: post.comments, posts });
});

app.delete('/api/posts/:id', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Only admin can delete videos.' });
  }

  const target = String(req.params.id || '').trim();
  const beforeLen = posts.length;
  posts = posts.filter((item) => String(item.id).trim() !== target);
  if (posts.length === beforeLen) {
    return res.status(404).json({ error: 'Video not found.', posts });
  }
  return res.json({ ok: true, deletedId: target, posts });
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'File payload too large for server.'
    });
  }
  return res.status(500).json({ error: 'Server error while processing request.' });
});

app.get('/', (req, res) => {
  const initialPostsJson = JSON.stringify(posts).replace(/</g, '\\u003c');

  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>MAZA</title>
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <meta name="theme-color" content="#000000" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #000;
      color: #fff;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
      overflow: hidden;
    }
    .splash-screen {
      position: fixed;
      inset: 0;
      z-index: 90;
      background: #000;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 24px;
      text-align: center;
      transition: none;
    }
    .splash-screen.hidden {
      opacity: 0 !important;
      pointer-events: none !important;
      display: none !important;
      visibility: hidden !important;
    }
    .maza-logo-card {
      width: 190px;
      height: 190px;
      border-radius: 36px;
      padding: 3px;
      background: linear-gradient(135deg, #22d3ee 0%, #3b82f6 32%, #a855f7 66%, #ec4899 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.85);
    }
    .maza-logo-inner {
      width: 100%;
      height: 100%;
      border-radius: 33px;
      background: #0d0c1d;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 14px 12px 12px;
    }
    .maza-wordmark {
      margin-top: 6px;
      font-size: 1.55rem;
      font-weight: 900;
      letter-spacing: 2.2px;
      color: #ffffff;
      line-height: 1;
    }
    .app-shell {
      position: relative;
      width: 100%;
      height: 100dvh;
      display: flex;
      flex-direction: column;
      background: #000;
    }
    .feed-stage {
      position: relative;
      flex: 1;
      width: 100%;
      overflow-y: auto;
      scroll-snap-type: y mandatory;
      background: #000;
    }
    .reel-slide {
      position: relative;
      width: 100%;
      height: 100%;
      scroll-snap-align: start;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: #000;
    }
    .reel-slide video {
      width: 100%;
      height: 100%;
      object-fit: cover;
      background: #000;
    }
    .placeholder-scene {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      text-align: center;
    }
    .placeholder-box {
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 16px;
      padding: 18px 20px;
      max-width: 340px;
    }
    .right-rail {
      position: absolute;
      right: 14px;
      bottom: 84px;
      z-index: 20;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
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
      padding: 0;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
    }
    .rail-count {
      font-size: 0.86rem;
      font-weight: 700;
      line-height: 1.1;
    }
    .rail-label {
      font-size: 0.86rem;
      font-weight: 600;
      line-height: 1.1;
    }
    .bottom-meta {
      position: absolute;
      left: 14px;
      right: 72px;
      bottom: 14px;
      z-index: 20;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.8);
    }
    .meta-line {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .creator-name {
      font-size: 1.05rem;
      font-weight: 800;
      color: #fff;
    }
    .dub-badge {
      background: #eab308;
      color: #111827;
      font-size: 0.78rem;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 5px;
    }
    .time-readout {
      font-size: 0.88rem;
      color: #f3f4f6;
      font-weight: 600;
    }
    .bottom-nav {
      height: 62px;
      background: #09090b;
      border-top: 1px solid #1f2229;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      align-items: center;
      z-index: 35;
    }
    .nav-item {
      background: transparent;
      border: none;
      color: #d4d4d8;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
      padding: 6px 0;
    }
    .nav-item.active {
      color: #fff;
      font-weight: 700;
    }

    .modal-backdrop {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 50;
      background: rgba(0, 0, 0, 0.62);
      align-items: center;
      justify-content: center;
      padding: 18px;
    }
    .modal-backdrop.open { display: flex; }

    .share-modal-card, .panel-modal-card {
      width: 100%;
      max-width: 390px;
      max-height: 88dvh;
      overflow-y: auto;
      background: #1c1d20;
      border: 1px solid #2b2d32;
      border-radius: 16px;
      padding: 20px 16px 16px;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.65);
    }
    .modal-title {
      font-size: 1.05rem;
      font-weight: 700;
      color: #fff;
      margin: 0 0 14px 2px;
    }
    .share-two-col {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-bottom: 10px;
    }
    .share-option-btn {
      background: #25262a;
      border: 1px solid #303238;
      border-radius: 10px;
      padding: 14px 10px;
      color: #fff;
      font-size: 0.88rem;
      font-weight: 700;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
    }
    .share-full-btn {
      width: 100%;
      background: #25262a;
      border: 1px solid #303238;
      border-radius: 10px;
      padding: 14px 10px;
      color: #fff;
      font-size: 0.88rem;
      font-weight: 700;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 7px;
      cursor: pointer;
      margin-bottom: 10px;
    }
    .dark-input, .dark-textarea {
      width: 100%;
      background: #242529;
      border: 1px solid #34363c;
      border-radius: 9px;
      padding: 12px;
      color: #fff;
      font-size: 0.9rem;
      margin-bottom: 11px;
      outline: none;
    }
    .unlock-btn {
      width: 100%;
      background: #f5b800;
      color: #111827;
      border: none;
      border-radius: 9px;
      padding: 12px 14px;
      font-size: 0.92rem;
      font-weight: 700;
      cursor: pointer;
      margin-bottom: 10px;
    }
    .dark-close-btn {
      width: 100%;
      background: #242529;
      color: #fff;
      border: 1px solid #34363c;
      border-radius: 9px;
      padding: 12px 14px;
      font-size: 0.92rem;
      font-weight: 600;
      cursor: pointer;
    }
    .admin-upload-area {
      display: none;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid #2d3037;
    }
    .admin-upload-area.unlocked {
      display: block;
    }
    .pick-file-btn {
      display: block;
      width: 100%;
      text-align: center;
      background: #242529;
      border: 1px dashed #60a5fa;
      color: #93c5fd;
      border-radius: 9px;
      padding: 10px;
      font-size: 0.86rem;
      font-weight: 700;
      cursor: pointer;
      margin-bottom: 8px;
    }
    .progress-wrap {
      width: 100%;
      background: #242529;
      border: 1px solid #34363c;
      border-radius: 999px;
      height: 11px;
      overflow: hidden;
      margin-top: 6px;
      margin-bottom: 4px;
    }
    .progress-bar-fill {
      height: 100%;
      width: 0%;
      background: #f5b800;
      transition: width 0.1s ease;
    }
    .upload-submit-btn {
      width: 100%;
      background: #16a34a;
      color: #fff;
      border: none;
      border-radius: 9px;
      padding: 11px;
      font-size: 0.9rem;
      font-weight: 700;
      cursor: pointer;
    }
    .upload-submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .uploaded-list-box {
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid #2d3037;
    }
    .uploaded-item {
      background: #242529;
      border: 1px solid #32343a;
      border-radius: 10px;
      padding: 10px;
      margin-bottom: 10px;
    }
    .uploaded-title {
      font-size: 0.9rem;
      font-weight: 700;
      margin-bottom: 6px;
      word-break: break-word;
    }
    .uploaded-del-btn {
      width: 100%;
      background: #dc2626;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
    }
    .uploaded-del-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .status-line {
      font-size: 0.82rem;
      color: #93c5fd;
      margin-top: 6px;
      min-height: 18px;
      word-break: break-word;
    }
    .comment-box {
      background: #242529;
      border: 1px solid #32343a;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 8px;
      font-size: 0.86rem;
    }
  </style>
</head>
<body>
  <div class="splash-screen" id="splashScreen">
    <div class="maza-logo-card">
      <div class="maza-logo-inner">
        <svg width="112" height="106" viewBox="0 0 120 112" xmlns="http://www.w3.org/2000/svg" aria-label="MAZA Logo">
          <defs>
            <linearGradient id="mazaLeftGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#facc15"/>
              <stop offset="50%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#ec4899"/>
            </linearGradient>
            <linearGradient id="mazaRightGrad" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#22d3ee"/>
              <stop offset="48%" stop-color="#8b5cf6"/>
              <stop offset="100%" stop-color="#ec4899"/>
            </linearGradient>
          </defs>
          <path d="M18 96 V22 C18 14 28 11 33 17 L60 49 L49 62 L32 42 V96 Z" fill="url(#mazaLeftGrad)"/>
          <path d="M102 96 V22 C102 14 92 11 87 17 L52 58 L63 70 L88 41 V96 Z" fill="url(#mazaRightGrad)"/>
          <polygon points="52,44 74,58 52,72" fill="#f43f5e" opacity="0.92"/>
          <polygon points="55,49 69,58 55,67" fill="#ffffff"/>
        </svg>
        <div class="maza-wordmark">MAZA</div>
      </div>
    </div>
  </div>

  <div class="app-shell">
    <div class="feed-stage" id="feedStage"></div>

    <nav class="bottom-nav">
      <button class="nav-item" id="navHomeBtn" type="button">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>
        </svg>
        <span>Home</span>
      </button>

      <button class="nav-item active" id="navReelsBtn" type="button">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="3" width="18" height="18" rx="4"/>
          <polygon points="10,8.5 16,12 10,15.5" fill="currentColor"/>
        </svg>
        <span>Reels</span>
      </button>

      <button class="nav-item" id="navPanelBtn" type="button">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="8" r="4"/>
          <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6"/>
        </svg>
        <span>Panel Menu</span>
      </button>
    </nav>
  </div>

  <!-- Share Modal -->
  <div class="modal-backdrop" id="shareModal">
    <div class="share-modal-card">
      <div class="modal-title">Share</div>

      <div class="share-two-col">
        <button class="share-option-btn" type="button" data-share="whatsapp">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="12" fill="#25D366"/>
            <path fill="#fff" d="M17.2 6.8A7.2 7.2 0 0 0 5.6 15.4L4.6 19.4l4.1-1.1a7.2 7.2 0 0 0 8.5-11.5zm-5.2 11.1a5.9 5.9 0 0 1-3-.8l-.2-.1-2.4.6.6-2.3-.1-.2a5.9 5.9 0 1 1 5.1 2.9zm3.2-4.4c-.2-.1-1-.5-1.2-.6-.2-.1-.3-.1-.4.1-.1.2-.5.6-.6.7-.1.1-.2.1-.4 0a4.8 4.8 0 0 1-1.4-.9 5.3 5.3 0 0 1-1-1.2c-.1-.2 0-.3.1-.4l.3-.3.2-.3c.1-.1.1-.2 0-.4-.1-.1-.4-1-.6-1.4-.1-.3-.3-.3-.4-.3h-.4c-.1 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.1 1.6 2.5 3.9 3.4.5.2 1 .4 1.3.5.6.2 1.1.1 1.5.1.5-.1 1.4-.6 1.6-1.1.2-.6.2-1.1.1-1.2-.1-.1-.2-.1-.4-.2z"/>
          </svg>
          <span>WhatsApp</span>
        </button>

        <button class="share-option-btn" type="button" data-share="messenger">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="12" fill="#0084FF"/>
            <path fill="#fff" d="M12 5.5c-3.7 0-6.5 2.7-6.5 6.2 0 2 1 3.8 2.5 5v2.3l2.3-1.3c.6.2 1.1.3 1.7.3 3.7 0 6.5-2.7 6.5-6.2S15.7 5.5 12 5.5zm.7 8.4l-1.7-1.8-3.3 1.8 3.6-3.8 1.7 1.8 3.3-1.8-3.6 3.8z"/>
          </svg>
          <span>Messenger</span>
        </button>
      </div>

      <div class="share-two-col">
        <button class="share-option-btn" type="button" data-share="instagram">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <defs>
              <linearGradient id="igGrad" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stop-color="#f58529"/>
                <stop offset="50%" stop-color="#dd2a7b"/>
                <stop offset="100%" stop-color="#8134af"/>
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#igGrad)"/>
            <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" stroke-width="2"/>
            <circle cx="17.2" cy="6.8" r="1.3" fill="#fff"/>
          </svg>
          <span>Instagram</span>
        </button>

        <button class="share-option-btn" type="button" data-share="facebook">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="12" fill="#1877F2"/>
            <path fill="#fff" d="M13.6 18.5v-5.9h2l.3-2.3h-2.3V8.8c0-.7.2-1.1 1.2-1.1h1.2V5.6c-.2 0-.9-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.7H8v2.3h2v5.9h3.6z"/>
          </svg>
          <span>Facebook</span>
        </button>
      </div>

      <button class="share-full-btn" type="button" data-share="tiktok">
        <svg width="26" height="26" viewBox="0 0 24 24">
          <path fill="#25F4EE" d="M16.6 5.4a4.2 4.2 0 0 0 2.6 1.1v2.6a6.8 6.8 0 0 1-2.6-.6v5.2a5.4 5.4 0 1 1-5.4-5.4c.3 0 .6 0 .9.1v2.7a2.8 2.8 0 1 0 1.9 2.7V4h2.7z"/>
          <path fill="#FE2C55" d="M15.8 4.6a4.2 4.2 0 0 0 2.6 1.1v2.6a6.8 6.8 0 0 1-2.6-.6v5.2a5.4 5.4 0 1 1-5.4-5.4c.3 0 .6 0 .9.1v2.7a2.8 2.8 0 1 0 1.9 2.7V3.2h2.7z"/>
          <path fill="#fff" d="M16.2 5a4.2 4.2 0 0 0 2.6 1.1v2.6a6.8 6.8 0 0 1-2.6-.6v5.2a5.4 5.4 0 1 1-5.4-5.4c.3 0 .6 0 .9.1v2.7a2.8 2.8 0 1 0 1.9 2.7V3.6h2.7z"/>
        </svg>
        <span>TikTok</span>
      </button>

      <button class="dark-close-btn" id="closeShareModalBtn" type="button">Close</button>
    </div>
  </div>

  <!-- Panel Menu Modal -->
  <div class="modal-backdrop" id="panelModal">
    <div class="panel-modal-card">
      <div class="modal-title">Panel Menu</div>
      <input class="dark-input" type="password" id="panelPassInput" placeholder="Enter Password" autocomplete="off" />
      <button class="unlock-btn" id="unlockPanelBtn" type="button">Unlock</button>
      <button class="dark-close-btn" id="closePanelModalBtn" type="button">Close</button>
      <div class="status-line" id="panelAuthStatus"></div>

      <div class="admin-upload-area" id="adminUploadArea">
        <input class="dark-input" type="text" id="creatorInput" placeholder="Creator (e.g. mazaoriginals)" />
        <input class="dark-input" type="text" id="tagInput" placeholder="Badge (e.g. Hindi Dubbed)" />
        <input class="dark-input" type="text" id="titleInput" placeholder="Title / Part (e.g. Part 1, Part 2)" />
        <textarea class="dark-textarea" id="captionInput" rows="2" placeholder="Description..."></textarea>
        <label class="pick-file-btn" for="galleryVideoInput">Choose Video from Gallery</label>
        <input type="file" id="galleryVideoInput" accept="video/*" style="display:none;" />
        <div class="status-line" id="pickedVideoText">No video selected</div>
        <div class="progress-wrap" id="uploadProgressWrap" style="display:none;">
          <div class="progress-bar-fill" id="uploadProgressFill"></div>
        </div>
        <div class="status-line" id="uploadPercentText"></div>
        <button class="upload-submit-btn" id="uploadReelBtn" type="button">Upload Video</button>
        <div class="status-line" id="uploadStatusText"></div>

        <div class="uploaded-list-box">
          <div class="modal-title" style="font-size:0.95rem;">Uploaded Videos (Admin Only)</div>
          <div id="uploadedVideosList"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Comments Modal -->
  <div class="modal-backdrop" id="commentModal">
    <div class="panel-modal-card">
      <div class="modal-title">Comments</div>
      <div id="commentsContainer"></div>
      <input class="dark-input" type="text" id="newCommentInput" placeholder="Write a comment..." />
      <button class="unlock-btn" id="postCommentBtn" type="button">Post Comment</button>
      <button class="dark-close-btn" id="closeCommentModalBtn" type="button">Close</button>
    </div>
  </div>

  <script>
    let posts = ${initialPostsJson};
    let currentIndex = 0;
    let panelUnlocked = false;
    let verifiedAdminPass = '';
    let activeSharePostId = null;
    let activeCommentPostId = null;
    let pickedVideoBase64 = '';
    let pickedVideoMime = 'video/mp4';
    let pickedVideoName = '';
    let fallbackNextTimer = null;
    let isSplashActive = true;

    const splashScreen = document.getElementById('splashScreen');
    const feedStage = document.getElementById('feedStage');
    const shareModal = document.getElementById('shareModal');
    const panelModal = document.getElementById('panelModal');
    const commentModal = document.getElementById('commentModal');
    const navHomeBtn = document.getElementById('navHomeBtn');
    const navReelsBtn = document.getElementById('navReelsBtn');
    const navPanelBtn = document.getElementById('navPanelBtn');

    function esc(str) {
      const div = document.createElement('div');
      div.textContent = str == null ? '' : String(str);
      return div.innerHTML;
    }

    function safeSrc(url) {
      const val = String(url || '').trim();
      if (val.startsWith('data:video/') || val.startsWith('https://') || val.startsWith('http://')) {
        return val;
      }
      return '';
    }

    function fmtTime(sec) {
      const s = Math.max(0, Math.floor(Number(sec) || 0));
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
    }

    function getPostById(id) {
      const target = String(id == null ? '' : id).trim();
      if (!target) return null;
      return posts.find((p) => String(p.id).trim() === target) || null;
    }

    function unloadAllVideos() {
      if (fallbackNextTimer) {
        clearTimeout(fallbackNextTimer);
        fallbackNextTimer = null;
      }
      feedStage.querySelectorAll('video').forEach((v) => {
        v.pause();
        v.muted = true;
        if (v.getAttribute('src')) {
          v.removeAttribute('src');
          v.load();
        }
      });
    }

    function dismissSplashAndPlay() {
      isSplashActive = false;
      if (splashScreen) {
        splashScreen.classList.add('hidden');
        splashScreen.style.display = 'none';
      }
      playActiveVideoWithSound();
    }

    function playActiveVideoWithSound() {
      if (fallbackNextTimer) {
        clearTimeout(fallbackNextTimer);
        fallbackNextTimer = null;
      }

      if (isSplashActive) {
        unloadAllVideos();
        return;
      }

      const vids = feedStage.querySelectorAll('video');
      vids.forEach((v, i) => {
        const desiredSrc = v.getAttribute('data-src') || '';
        if (i === currentIndex && desiredSrc) {
          if (v.getAttribute('src') !== desiredSrc) {
            v.setAttribute('src', desiredSrc);
            v.load();
          }
          v.muted = false;
          v.volume = 1;
          v.play().catch(() => {});
        } else {
          v.pause();
          v.muted = true;
          if (v.getAttribute('src')) {
            v.removeAttribute('src');
            v.load();
          }
        }
      });

      const currentPost = posts[currentIndex];
      if (currentPost && !safeSrc(currentPost.videoUrl) && posts.length > 1) {
        fallbackNextTimer = setTimeout(() => {
          goToSlide(currentIndex + 1);
        }, 6000);
      }
    }

    document.addEventListener('pointerdown', (e) => {
      if (isSplashActive || e.target.closest('#splashScreen')) return;
      const activePost = posts[currentIndex];
      const activeVid = activePost ? document.getElementById('vid-' + activePost.id) : null;
      if (activeVid) {
        const desiredSrc = activeVid.getAttribute('data-src') || '';
        if (desiredSrc && activeVid.getAttribute('src') !== desiredSrc) {
          activeVid.setAttribute('src', desiredSrc);
          activeVid.load();
        }
        activeVid.muted = false;
        activeVid.volume = 1;
        activeVid.play().catch(() => {});
      }
    }, { passive: true });

    function renderUploadedList() {
      const box = document.getElementById('uploadedVideosList');
      if (!box) return;
      if (!panelUnlocked || !verifiedAdminPass) {
        box.innerHTML = '';
        return;
      }
      if (!posts.length) {
        box.innerHTML = '<div class="comment-box">No videos uploaded yet.</div>';
        return;
      }
      box.innerHTML = posts
        .map((item) => (
          '<div class="uploaded-item">' +
            '<div class="uploaded-title">' + esc(item.title || 'Untitled Video') + ' (' + esc(item.tag || 'Hindi Dubbed') + ')</div>' +
            '<button class="uploaded-del-btn" type="button" data-action="delete" data-post-id="' + esc(item.id) + '">Delete Video</button>' +
          '</div>'
        ))
        .join('');
    }

    function renderSlides() {
      if (!posts.length) {
        feedStage.innerHTML = '<div class="reel-slide"><div class="placeholder-box"><h3>No Reels</h3><p>Watch-only mode for users. Admin can upload in Panel Menu.</p></div></div>';
        renderUploadedList();
        return;
      }

      if (currentIndex >= posts.length) currentIndex = 0;

      feedStage.innerHTML = posts
        .map((item, idx) => {
          const src = safeSrc(item.videoUrl);
          const cCount = Array.isArray(item.comments) ? item.comments.length : 0;

          return (
            '<div class="reel-slide" data-index="' + idx + '">' +
              (src
                ? '<video id="vid-' + esc(item.id) + '" data-src="' + src + '" playsinline preload="none"></video>'
                : '<div class="placeholder-scene"><div class="placeholder-box"><h3>' + esc(item.title) + '</h3><p>' + esc(item.caption || '') + '</p></div></div>') +

              '<div class="right-rail">' +
                '<button class="rail-btn" type="button" data-action="like" data-post-id="' + esc(item.id) + '">' +
                  '<svg width="32" height="32" viewBox="0 0 24 24" fill="#ffffff"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>' +
                  '<span class="rail-count" id="like-count-' + esc(item.id) + '">' + Number(item.likes || 0) + '</span>' +
                '</button>' +

                '<button class="rail-btn" type="button" data-action="comment" data-post-id="' + esc(item.id) + '">' +
                  '<svg width="30" height="30" viewBox="0 0 24 24" fill="#ffffff"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>' +
                  '<span class="rail-count" id="comment-count-' + esc(item.id) + '">' + cCount + '</span>' +
                '</button>' +

                '<button class="rail-btn" type="button" data-action="share" data-post-id="' + esc(item.id) + '">' +
                  '<svg width="30" height="30" viewBox="0 0 24 24" fill="#ffffff"><path d="M13 5v-4l8 7-8 7v-4c-5 0-8.5 1.6-11 5 1-5 4-10 11-11z"/></svg>' +
                  '<span class="rail-label">Share</span>' +
                '</button>' +
              '</div>' +

              '<div class="bottom-meta">' +
                '<div class="meta-line">' +
                  '<span class="creator-name">' + esc(item.creator || 'mazaoriginals') + '</span>' +
                  '<span class="dub-badge">' + esc(item.tag || 'Hindi Dubbed') + '</span>' +
                '</div>' +
                '<div class="time-readout" id="time-' + esc(item.id) + '">00:00 / 00:23</div>' +
              '</div>' +
            '</div>'
          );
        })
        .join('');

      posts.forEach((item, idx) => {
        const vid = document.getElementById('vid-' + item.id);
        const tEl = document.getElementById('time-' + item.id);
        if (vid && tEl) {
          vid.muted = true;
          vid.addEventListener('timeupdate', () => {
            const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 23;
            tEl.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(dur);
          });
          vid.addEventListener('loadedmetadata', () => {
            const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 23;
            tEl.textContent = '00:00 / ' + fmtTime(dur);
          });
          vid.addEventListener('canplay', () => {
            if (!isSplashActive && idx === currentIndex) {
              vid.muted = false;
              vid.volume = 1;
              vid.play().catch(() => {});
            }
          });
          vid.addEventListener('ended', () => {
            if (idx === currentIndex && posts.length > 1) {
              goToSlide(currentIndex + 1);
            } else {
              vid.currentTime = 0;
              vid.play().catch(() => {});
            }
          });
        }
      });

      renderUploadedList();
      playActiveVideoWithSound();
    }

    async function syncPostsFromServer() {
      dismissSplashAndPlay();
      try {
        const res = await fetch('/api/posts', { cache: 'no-store' });
        const data = await res.json();
        if (res.ok && Array.isArray(data.posts)) {
          posts = data.posts;
          renderSlides();
        }
      } catch (e) {}
      dismissSplashAndPlay();
    }

    function goToSlide(idx) {
      if (!posts.length) return;
      currentIndex = ((idx % posts.length) + posts.length) % posts.length;
      const slide = feedStage.querySelector('.reel-slide[data-index="' + currentIndex + '"]');
      if (slide) {
        slide.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      playActiveVideoWithSound();
    }

    feedStage.addEventListener('scroll', () => {
      const h = feedStage.clientHeight || 1;
      const idx = Math.round(feedStage.scrollTop / h);
      if (idx !== currentIndex && idx >= 0 && idx < posts.length) {
        currentIndex = idx;
        playActiveVideoWithSound();
      }
    });

    feedStage.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action][data-post-id]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const postId = btn.getAttribute('data-post-id');
      if (action === 'like') likePost(postId);
      if (action === 'comment') openComments(postId);
      if (action === 'share') openShareModal(postId);
    });

    document.getElementById('uploadedVideosList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action="delete"][data-post-id]');
      if (!btn) return;
      deleteVideoItem(btn.getAttribute('data-post-id'), btn);
    });

    navHomeBtn.addEventListener('click', () => {
      navHomeBtn.classList.add('active');
      navReelsBtn.classList.remove('active');
      goToSlide(0);
    });

    navReelsBtn.addEventListener('click', () => {
      navReelsBtn.classList.add('active');
      navHomeBtn.classList.remove('active');
      goToSlide(currentIndex + 1);
    });

    navPanelBtn.addEventListener('click', () => {
      document.getElementById('panelAuthStatus').textContent = '';
      renderUploadedList();
      panelModal.classList.add('open');
    });

    document.getElementById('closePanelModalBtn').addEventListener('click', () => {
      panelModal.classList.remove('open');
    });

    document.getElementById('unlockPanelBtn').addEventListener('click', async () => {
      const pass = document.getElementById('panelPassInput').value.trim();
      const authStatus = document.getElementById('panelAuthStatus');
      if (!pass) {
        authStatus.textContent = 'Please enter password.';
        return;
      }
      try {
        const res = await fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-panel-pass': pass
          },
          body: JSON.stringify({ title: '', caption: '', videoUrl: '' })
        });
        if (res.status === 401) {
          panelUnlocked = false;
          verifiedAdminPass = '';
          document.getElementById('adminUploadArea').classList.remove('unlocked');
          renderUploadedList();
          authStatus.textContent = 'Wrong password. Users can only watch videos.';
          return;
        }
        panelUnlocked = true;
        verifiedAdminPass = pass;
        document.getElementById('adminUploadArea').classList.add('unlocked');
        authStatus.textContent = 'Unlocked!';
        renderUploadedList();
      } catch (err) {
        authStatus.textContent = 'Connection error.';
      }
    });

    function setUploadProgress(percent, labelText) {
      const wrap = document.getElementById('uploadProgressWrap');
      const fill = document.getElementById('uploadProgressFill');
      const pctEl = document.getElementById('uploadPercentText');
      if (wrap) wrap.style.display = 'block';
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      if (fill) fill.style.width = clamped + '%';
      if (pctEl) pctEl.textContent = labelText || (clamped + '% uploaded');
    }

    document.getElementById('galleryVideoInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) {
        pickedVideoBase64 = '';
        pickedVideoMime = 'video/mp4';
        pickedVideoName = '';
        document.getElementById('pickedVideoText').textContent = 'No video selected';
        return;
      }

      const mb = (file.size / (1024 * 1024)).toFixed(1);
      pickedVideoName = file.name;
      pickedVideoMime = file.type && file.type.startsWith('video/') ? file.type : 'video/mp4';
      document.getElementById('pickedVideoText').textContent = 'Selected: ' + file.name + ' (' + mb + ' MB)';
      document.getElementById('uploadStatusText').textContent = 'Reading video...';

      const reader = new FileReader();
      reader.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const readPct = Math.round((ev.loaded / ev.total) * 10);
          setUploadProgress(readPct, 'Preparing video: ' + readPct + '%');
        }
      };
      reader.onload = () => {
        const rawResult = String(reader.result || '');
        const commaIdx = rawResult.indexOf(',');
        pickedVideoBase64 = commaIdx !== -1 ? rawResult.slice(commaIdx + 1) : rawResult;
        setUploadProgress(0, '0% ready to upload (' + mb + ' MB)');
        document.getElementById('uploadStatusText').textContent = 'Ready to upload (' + mb + ' MB).';
      };
      reader.onerror = () => {
        document.getElementById('uploadStatusText').textContent = 'Could not read video file.';
      };
      reader.readAsDataURL(file);
    });

    function postJsonWithRetry(url, bodyObj, pass, timeoutMs, retriesLeft) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url, true);
        xhr.timeout = timeoutMs || 60000;
        xhr.setRequestHeader('Content-Type', 'application/json');
        if (pass) {
          xhr.setRequestHeader('x-panel-pass', pass);
        }
        xhr.onload = () => {
          let data = {};
          try {
            data = JSON.parse(xhr.responseText || '{}');
          } catch (e) {
            data = {};
          }
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error((data.error || 'Request failed') + ' (HTTP ' + xhr.status + ')'));
          }
        };
        xhr.onerror = () => {
          if (retriesLeft > 0) {
            setTimeout(() => {
              postJsonWithRetry(url, bodyObj, pass, timeoutMs, retriesLeft - 1).then(resolve, reject);
            }, 800);
          } else {
            reject(new Error('Network error during upload.'));
          }
        };
        xhr.ontimeout = () => {
          if (retriesLeft > 0) {
            setTimeout(() => {
              postJsonWithRetry(url, bodyObj, pass, timeoutMs, retriesLeft - 1).then(resolve, reject);
            }, 800);
          } else {
            reject(new Error('Connection timed out on slow network.'));
          }
        };
        xhr.send(JSON.stringify(bodyObj));
      });
    }

    document.getElementById('uploadReelBtn').addEventListener('click', async () => {
      const creator = document.getElementById('creatorInput').value.trim() || 'mazaoriginals';
      const tag = document.getElementById('tagInput').value.trim() || 'Hindi Dubbed';
      const title = document.getElementById('titleInput').value.trim();
      const caption = document.getElementById('captionInput').value.trim();
      const statusEl = document.getElementById('uploadStatusText');
      const uploadBtn = document.getElementById('uploadReelBtn');

      if (!panelUnlocked || !verifiedAdminPass) {
        statusEl.textContent = 'Unlock panel first.';
        return;
      }

      if (!pickedVideoBase64 && !title && !caption) {
        statusEl.textContent = 'Please choose a video or enter details.';
        return;
      }

      uploadBtn.disabled = true;
      setUploadProgress(1, 'Uploading: 1%');
      statusEl.textContent = 'Uploading in chunks...';

      try {
        if (!pickedVideoBase64) {
          const data = await postJsonWithRetry(
            '/api/posts',
            { creator, tag, title: title || 'New Reel', caption, videoUrl: '' },
            verifiedAdminPass,
            60000,
            2
          );
          setUploadProgress(100, 'Uploaded: 100%');
          posts = Array.isArray(data.posts) ? data.posts : posts;
        } else {
          const chunkSize = 1500000;
          const totalChunks = Math.max(1, Math.ceil(pickedVideoBase64.length / chunkSize));
          const initData = await postJsonWithRetry(
            '/api/uploads/init',
            {
              creator,
              tag,
              title: title || pickedVideoName || 'New Reel',
              caption,
              mimeType: pickedVideoMime,
              totalChunks
            },
            verifiedAdminPass,
            45000,
            2
          );

          const uploadId = initData.uploadId;
          for (let i = 0; i < totalChunks; i++) {
            const start = i * chunkSize;
            const chunk = pickedVideoBase64.slice(start, start + chunkSize);
            await postJsonWithRetry(
              '/api/uploads/chunk',
              { uploadId, index: i, chunk },
              verifiedAdminPass,
              60000,
              3
            );
            const pct = Math.max(1, Math.min(99, Math.round(((i + 1) / totalChunks) * 98)));
            setUploadProgress(pct, 'Uploading: ' + pct + '%');
          }

          setUploadProgress(99, 'Uploading: 99%');
          const doneData = await postJsonWithRetry(
            '/api/uploads/complete',
            { uploadId },
            verifiedAdminPass,
            90000,
            2
          );
          setUploadProgress(100, 'Uploaded: 100%');
          if (Array.isArray(doneData.posts)) {
            posts = doneData.posts;
          } else if (doneData.post) {
            posts.unshift(doneData.post);
          }
        }

        currentIndex = 0;
        pickedVideoBase64 = '';
        pickedVideoName = '';
        document.getElementById('galleryVideoInput').value = '';
        document.getElementById('titleInput').value = '';
        document.getElementById('captionInput').value = '';
        document.getElementById('pickedVideoText').textContent = 'No video selected';
        statusEl.textContent = 'Uploaded!';
        renderSlides();
        feedStage.scrollTop = 0;
        panelModal.classList.remove('open');
        syncPostsFromServer();
      } catch (err) {
        statusEl.textContent = err && err.message ? err.message : 'Upload failed.';
      } finally {
        uploadBtn.disabled = false;
      }
    });

    function openShareModal(id) {
      const target = getPostById(id);
      activeSharePostId = target ? target.id : id;
      shareModal.classList.add('open');
    }

    document.getElementById('closeShareModalBtn').addEventListener('click', () => {
      activeSharePostId = null;
      shareModal.classList.remove('open');
    });

    shareModal.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-share]');
      if (!btn) return;
      doShare(btn.getAttribute('data-share'));
    });

    function doShare(platform) {
      const post = getPostById(activeSharePostId);
      const url = window.location.href;
      const text = post ? (post.title + ' - ' + url) : url;
      const encText = encodeURIComponent(text);
      const encUrl = encodeURIComponent(url);

      if (platform === 'whatsapp') {
        window.open('https://wa.me/?text=' + encText, '_blank', 'noopener');
      } else if (platform === 'messenger') {
        window.open('https://www.facebook.com/sharer/sharer.php?u=' + encUrl, '_blank', 'noopener');
      } else if (platform === 'facebook') {
        window.open('https://www.facebook.com/sharer/sharer.php?u=' + encUrl + '&quote=' + encText, '_blank', 'noopener');
      } else if (platform === 'instagram') {
        if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
        window.open('https://www.instagram.com/', '_blank', 'noopener');
      } else if (platform === 'tiktok') {
        if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
        window.open('https://www.tiktok.com/', '_blank', 'noopener');
      }

      activeSharePostId = null;
      shareModal.classList.remove('open');
    }

    async function likePost(id) {
      const target = getPostById(id);
      const postId = target ? target.id : id;
      if (target) {
        target.likes = Number(target.likes || 0) + 1;
        const countEl = document.getElementById('like-count-' + target.id);
        if (countEl) countEl.textContent = String(target.likes);
      }

      try {
        const res = await fetch('/api/posts/' + encodeURIComponent(String(postId)) + '/like', { method: 'POST' });
        const data = await res.json();
        if (res.ok && Array.isArray(data.posts)) {
          posts = data.posts;
          const updated = getPostById(postId);
          const countEl = updated ? document.getElementById('like-count-' + updated.id) : null;
          if (updated && countEl) countEl.textContent = String(updated.likes);
        }
      } catch (e) {}
    }

    function openComments(id) {
      const post = getPostById(id);
      activeCommentPostId = post ? post.id : id;
      const list = Array.isArray(post && post.comments) ? post.comments : [];
      document.getElementById('commentsContainer').innerHTML = list.length
        ? list.map((c) => '<div class="comment-box">' + esc(c.text) + '</div>').join('')
        : '<div class="comment-box">No comments yet.</div>';
      commentModal.classList.add('open');
    }

    document.getElementById('closeCommentModalBtn').addEventListener('click', () => {
      commentModal.classList.remove('open');
    });

    document.getElementById('postCommentBtn').addEventListener('click', async () => {
      const input = document.getElementById('newCommentInput');
      const text = input.value.trim();
      if (!text || !activeCommentPostId) return;
      try {
        const res = await fetch('/api/posts/' + encodeURIComponent(String(activeCommentPostId)) + '/comment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text })
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.posts)) {
          posts = data.posts;
          input.value = '';
          openComments(activeCommentPostId);
          const updated = getPostById(activeCommentPostId);
          const countEl = updated ? document.getElementById('comment-count-' + updated.id) : null;
          if (updated && countEl) {
            countEl.textContent = String(Array.isArray(updated.comments) ? updated.comments.length : 0);
          }
          renderUploadedList();
        }
      } catch (e) {}
    });

    async function deleteVideoItem(id, btnEl) {
      const authStatus = document.getElementById('panelAuthStatus');
      if (!panelUnlocked || !verifiedAdminPass) {
        panelModal.classList.add('open');
        if (authStatus) authStatus.textContent = 'Admin password required to delete videos.';
        return;
      }
      const target = getPostById(id);
      const postId = target ? target.id : id;
      if (btnEl) btnEl.disabled = true;
      if (authStatus) authStatus.textContent = 'Deleting video...';

      try {
        const res = await fetch('/api/posts/' + encodeURIComponent(String(postId)), {
          method: 'DELETE',
          headers: { 'x-panel-pass': verifiedAdminPass }
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.posts)) {
          posts = data.posts;
          if (currentIndex >= posts.length) {
            currentIndex = Math.max(0, posts.length - 1);
          }
          if (authStatus) authStatus.textContent = 'Video deleted.';
          renderSlides();
          feedStage.scrollTop = currentIndex * (feedStage.clientHeight || 1);
        } else {
          if (btnEl) btnEl.disabled = false;
          if (authStatus) authStatus.textContent = data.error || 'Could not delete video.';
        }
      } catch (e) {
        if (btnEl) btnEl.disabled = false;
        if (authStatus) authStatus.textContent = 'Delete error.';
      }
    }

    renderSlides();
    unloadAllVideos();
    setTimeout(dismissSplashAndPlay, 100);
    setTimeout(dismissSplashAndPlay, 150);
    setTimeout(syncPostsFromServer, 120);
  </script>
</body>
</html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('Maza App server running on port ' + PORT);
});
