const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();

const PORT = process.env.PORT || 3000;
const PANEL_PASS =
  process.env.PANEL_PASS ||
  'SWKHSMPQRVWXYZMAPKQRXTVWXMATR12345678910100010101025';

const DATA_FILE = path.join(__dirname, 'posts-data.json');

app.use(express.json({ limit: '100mb' }));

const defaultPosts = [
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

function loadPosts() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(function (item) {
          return Object.assign({}, item, { id: String(item.id) });
        });
      }
    }
  } catch (err) {
    console.error('Error reading posts-data.json:', err.message);
  }
  return defaultPosts.map(function (item) {
    return Object.assign({}, item);
  });
}

function savePosts(list) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(list), 'utf8');
  } catch (err) {
    console.error('Error writing posts-data.json:', err.message);
  }
}

let posts = loadPosts();

app.get('/health', function (req, res) {
  res.status(200).json({ ok: true, service: 'Maza-app' });
});

app.get('/api/posts', function (req, res) {
  res.json({ posts: posts });
});

app.post('/api/posts', function (req, res) {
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

  if (videoUrl.length > 45000000) {
    return res.status(413).json({
      error: 'Video too large for free server memory. Use a smaller video (under ~6-7 MB).'
    });
  }

  const newPost = {
    id: String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7),
    creator: creator,
    tag: tag,
    title: title || 'New Reel',
    caption: caption,
    videoUrl: videoUrl,
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  };

  posts.unshift(newPost);
  savePosts(posts);
  return res.status(201).json({ post: newPost, posts: posts });
});

app.post('/api/posts/:id/like', function (req, res) {
  const postId = String(req.params.id || '');
  const post = posts.find(function (item) {
    return String(item.id) === postId;
  });
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  post.likes = Number(post.likes || 0) + 1;
  savePosts(posts);
  return res.json({ ok: true, likes: post.likes, posts: posts });
});

app.post('/api/posts/:id/comment', function (req, res) {
  const postId = String(req.params.id || '');
  const post = posts.find(function (item) {
    return String(item.id) === postId;
  });
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  const text = String(req.body.text || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Comment cannot be empty.' });
  }
  post.comments = Array.isArray(post.comments) ? post.comments : [];
  post.comments.push({ id: String(Date.now()), text: text });
  savePosts(posts);
  return res.status(201).json({ ok: true, comments: post.comments, posts: posts });
});

app.delete('/api/posts/:id', function (req, res) {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Invalid password.' });
  }

  const postId = String(req.params.id || '');
  const beforeLen = posts.length;
  posts = posts.filter(function (item) {
    return String(item.id) !== postId;
  });
  savePosts(posts);
  return res.json({ ok: true, deleted: posts.length < beforeLen, posts: posts });
});

app.use(function (err, req, res, next) {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'File payload too large for free server. Choose a smaller video.'
    });
  }
  return res.status(500).json({ error: 'Server error while processing request.' });
});

const PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Maza App</title>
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
      background: #7ea8cc;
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
      background: linear-gradient(180deg, #8db4d4 0%, #7197b8 68%, #3f464d 100%);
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
      background: rgba(15, 23, 42, 0.55);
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
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.7);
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
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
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
        <button class="share-option-btn" type="button" onclick="doShare('whatsapp')">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="12" fill="#25D366"/>
            <path fill="#fff" d="M17.2 6.8A7.2 7.2 0 0 0 5.6 15.4L4.6 19.4l4.1-1.1a7.2 7.2 0 0 0 8.5-11.5zm-5.2 11.1a5.9 5.9 0 0 1-3-.8l-.2-.1-2.4.6.6-2.3-.1-.2a5.9 5.9 0 1 1 5.1 2.9zm3.2-4.4c-.2-.1-1-.5-1.2-.6-.2-.1-.3-.1-.4.1-.1.2-.5.6-.6.7-.1.1-.2.1-.4 0a4.8 4.8 0 0 1-1.4-.9 5.3 5.3 0 0 1-1-1.2c-.1-.2 0-.3.1-.4l.3-.3.2-.3c.1-.1.1-.2 0-.4-.1-.1-.4-1-.6-1.4-.1-.3-.3-.3-.4-.3h-.4c-.1 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.1 1.6 2.5 3.9 3.4.5.2 1 .4 1.3.5.6.2 1.1.1 1.5.1.5-.1 1.4-.6 1.6-1.1.2-.6.2-1.1.1-1.2-.1-.1-.2-.1-.4-.2z"/>
          </svg>
          <span>WhatsApp</span>
        </button>

        <button class="share-option-btn" type="button" onclick="doShare('messenger')">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="12" fill="#0084FF"/>
            <path fill="#fff" d="M12 5.5c-3.7 0-6.5 2.7-6.5 6.2 0 2 1 3.8 2.5 5v2.3l2.3-1.3c.6.2 1.1.3 1.7.3 3.7 0 6.5-2.7 6.5-6.2S15.7 5.5 12 5.5zm.7 8.4l-1.7-1.8-3.3 1.8 3.6-3.8 1.7 1.8 3.3-1.8-3.6 3.8z"/>
          </svg>
          <span>Messenger</span>
        </button>
      </div>

      <div class="share-two-col">
        <button class="share-option-btn" type="button" onclick="doShare('instagram')">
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

        <button class="share-option-btn" type="button" onclick="doShare('facebook')">
          <svg width="28" height="28" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="12" fill="#1877F2"/>
            <path fill="#fff" d="M13.6 18.5v-5.9h2l.3-2.3h-2.3V8.8c0-.7.2-1.1 1.2-1.1h1.2V5.6c-.2 0-.9-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.7H8v2.3h2v5.9h3.6z"/>
          </svg>
          <span>Facebook</span>
        </button>
      </div>

      <button class="share-full-btn" type="button" onclick="doShare('tiktok')">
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
        <button class="upload-submit-btn" id="uploadReelBtn" type="button">Upload Video</button>
        <div class="status-line" id="uploadStatusText"></div>

        <div class="uploaded-list-box">
          <div class="modal-title" style="font-size:0.95rem;">Uploaded Videos</div>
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

  <script id="initialPostsData" type="application/json">__INITIAL_POSTS__</script>
  <script>
    (function () {
      var dataEl = document.getElementById('initialPostsData');
      var posts = [];
      try {
        posts = JSON.parse(dataEl ? dataEl.textContent : '[]');
        if (!Array.isArray(posts)) posts = [];
      } catch (e) {
        posts = [];
      }

      var currentIndex = 0;
      var panelUnlocked = false;
      var activeSharePostId = null;
      var activeCommentPostId = null;
      var pickedVideoBase64 = '';
      var pickedVideoName = '';
      var fallbackNextTimer = null;

      var feedStage = document.getElementById('feedStage');
      var shareModal = document.getElementById('shareModal');
      var panelModal = document.getElementById('panelModal');
      var commentModal = document.getElementById('commentModal');
      var navHomeBtn = document.getElementById('navHomeBtn');
      var navReelsBtn = document.getElementById('navReelsBtn');
      var navPanelBtn = document.getElementById('navPanelBtn');

      function esc(str) {
        var div = document.createElement('div');
        div.textContent = str == null ? '' : String(str);
        return div.innerHTML;
      }

      function safeSrc(url) {
        var val = String(url || '').trim();
        if (val.indexOf('data:video/') === 0 || val.indexOf('https://') === 0 || val.indexOf('http://') === 0) {
          return val;
        }
        return '';
      }

      function fmtTime(sec) {
        var s = Math.max(0, Math.floor(Number(sec) || 0));
        var m = Math.floor(s / 60);
        var rem = s % 60;
        return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
      }

      function playActiveVideoWithSound() {
        if (fallbackNextTimer) {
          clearTimeout(fallbackNextTimer);
          fallbackNextTimer = null;
        }

        var vids = feedStage.querySelectorAll('video');
        for (var i = 0; i < vids.length; i++) {
          vids[i].muted = false;
          vids[i].volume = 1;
          if (i === currentIndex) {
            vids[i].play().catch(function () {});
          } else {
            vids[i].pause();
          }
        }

        var currentPost = posts[currentIndex];
        if (currentPost && !safeSrc(currentPost.videoUrl) && posts.length > 1) {
          fallbackNextTimer = setTimeout(function () {
            goToSlide(currentIndex + 1);
          }, 6000);
        }
      }

      document.addEventListener('pointerdown', function () {
        var currentPost = posts[currentIndex];
        var activeVid = currentPost ? document.getElementById('vid-' + currentPost.id) : null;
        if (activeVid) {
          activeVid.muted = false;
          activeVid.volume = 1;
          activeVid.play().catch(function () {});
        }
      }, { passive: true });

      function renderUploadedList() {
        var box = document.getElementById('uploadedVideosList');
        if (!box) return;
        if (!posts.length) {
          box.innerHTML = '<div class="comment-box">No videos uploaded yet.</div>';
          return;
        }
        var html = '';
        for (var i = 0; i < posts.length; i++) {
          var item = posts[i];
          html +=
            '<div class="uploaded-item">' +
              '<div class="uploaded-title">' + esc(item.title || 'Untitled Video') + ' (' + esc(item.tag || 'Hindi Dubbed') + ')</div>' +
              '<button class="uploaded-del-btn" type="button" onclick="deleteVideoItem(\'' + esc(item.id) + '\')">Delete Video</button>' +
            '</div>';
        }
        box.innerHTML = html;
      }

      function renderSlides() {
        if (!posts.length) {
          feedStage.innerHTML = '<div class="reel-slide"><div class="placeholder-box"><h3>No Reels</h3><p>Open Panel Menu to upload videos.</p></div></div>';
          renderUploadedList();
          return;
        }

        if (currentIndex >= posts.length) currentIndex = 0;

        var slidesHtml = '';
        for (var idx = 0; idx < posts.length; idx++) {
          var item = posts[idx];
          var src = safeSrc(item.videoUrl);
          var cCount = Array.isArray(item.comments) ? item.comments.length : 0;

          slidesHtml +=
            '<div class="reel-slide" data-index="' + idx + '">' +
              (src
                ? '<video id="vid-' + esc(item.id) + '" src="' + src + '" playsinline preload="auto"></video>'
                : '<div class="placeholder-scene"><div class="placeholder-box"><h3>' + esc(item.title) + '</h3><p>' + esc(item.caption || '') + '</p></div></div>') +

              '<div class="right-rail">' +
                '<button class="rail-btn" type="button" onclick="likePost(\'' + esc(item.id) + '\')">' +
                  '<svg width="32" height="32" viewBox="0 0 24 24" fill="#ffffff"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>' +
                  '<span class="rail-count">' + Number(item.likes || 0) + '</span>' +
                '</button>' +

                '<button class="rail-btn" type="button" onclick="openComments(\'' + esc(item.id) + '\')">' +
                  '<svg width="30" height="30" viewBox="0 0 24 24" fill="#ffffff"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>' +
                  '<span class="rail-count">' + cCount + '</span>' +
                '</button>' +

                '<button class="rail-btn" type="button" onclick="openShareModal(\'' + esc(item.id) + '\')">' +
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
            '</div>';
        }

        feedStage.innerHTML = slidesHtml;

        for (var j = 0; j < posts.length; j++) {
          (function (postItem, slideIdx) {
            var vid = document.getElementById('vid-' + postItem.id);
            var tEl = document.getElementById('time-' + postItem.id);
            if (vid && tEl) {
              vid.muted = false;
              vid.volume = 1;
              vid.addEventListener('timeupdate', function () {
                var dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 23;
                tEl.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(dur);
              });
              vid.addEventListener('loadedmetadata', function () {
                var dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 23;
                tEl.textContent = '00:00 / ' + fmtTime(dur);
              });
              vid.addEventListener('ended', function () {
                if (slideIdx === currentIndex && posts.length > 1) {
                  goToSlide(currentIndex + 1);
                } else {
                  vid.currentTime = 0;
                  vid.play().catch(function () {});
                }
              });
            }
          })(posts[j], j);
        }

        renderUploadedList();
        playActiveVideoWithSound();
      }

      function goToSlide(idx) {
        if (!posts.length) return;
        currentIndex = ((idx % posts.length) + posts.length) % posts.length;
        var slide = feedStage.querySelector('.reel-slide[data-index="' + currentIndex + '"]');
        if (slide) {
          slide.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        playActiveVideoWithSound();
      }

      feedStage.addEventListener('scroll', function () {
        var h = feedStage.clientHeight || 1;
        var idx = Math.round(feedStage.scrollTop / h);
        if (idx !== currentIndex && idx >= 0 && idx < posts.length) {
          currentIndex = idx;
          playActiveVideoWithSound();
        }
      });

      navHomeBtn.addEventListener('click', function () {
        navHomeBtn.classList.add('active');
        navReelsBtn.classList.remove('active');
        goToSlide(0);
      });

      navReelsBtn.addEventListener('click', function () {
        navReelsBtn.classList.add('active');
        navHomeBtn.classList.remove('active');
        goToSlide(currentIndex + 1);
      });

      navPanelBtn.addEventListener('click', function () {
        document.getElementById('panelAuthStatus').textContent = '';
        renderUploadedList();
        panelModal.classList.add('open');
      });

      document.getElementById('closePanelModalBtn').addEventListener('click', function () {
        panelModal.classList.remove('open');
      });

      document.getElementById('unlockPanelBtn').addEventListener('click', function () {
        var pass = document.getElementById('panelPassInput').value.trim();
        var authStatus = document.getElementById('panelAuthStatus');
        if (!pass) {
          authStatus.textContent = 'Please enter password.';
          return;
        }
        fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-panel-pass': pass
          },
          body: JSON.stringify({ title: '', caption: '', videoUrl: '' })
        })
          .then(function (res) {
            if (res.status === 401) {
              panelUnlocked = false;
              document.getElementById('adminUploadArea').classList.remove('unlocked');
              authStatus.textContent = 'Wrong password.';
              return null;
            }
            panelUnlocked = true;
            document.getElementById('adminUploadArea').classList.add('unlocked');
            authStatus.textContent = 'Unlocked! Delete is available only here in Panel Menu.';
            renderUploadedList();
            return res.json().catch(function () { return null; });
          })
          .catch(function () {
            authStatus.textContent = 'Connection error.';
          });
      });

      document.getElementById('galleryVideoInput').addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) {
          pickedVideoBase64 = '';
          pickedVideoName = '';
          document.getElementById('pickedVideoText').textContent = 'No video selected';
          return;
        }

        var mb = (file.size / (1024 * 1024)).toFixed(1);
        pickedVideoName = file.name;
        document.getElementById('pickedVideoText').textContent = 'Selected: ' + file.name + ' (' + mb + ' MB)';

        if (file.size > 12 * 1024 * 1024) {
          document.getElementById('uploadStatusText').textContent = 'Warning: ' + mb + ' MB video may fail on free server memory.';
        } else {
          document.getElementById('uploadStatusText').textContent = 'Reading video...';
        }

        var reader = new FileReader();
        reader.onload = function () {
          pickedVideoBase64 = String(reader.result || '');
          document.getElementById('uploadStatusText').textContent = 'Ready to upload (' + mb + ' MB).';
        };
        reader.onerror = function () {
          document.getElementById('uploadStatusText').textContent = 'Could not read video file.';
        };
        reader.readAsDataURL(file);
      });

      document.getElementById('uploadReelBtn').addEventListener('click', function () {
        var pass = document.getElementById('panelPassInput').value.trim();
        var creator = document.getElementById('creatorInput').value.trim();
        var tag = document.getElementById('tagInput').value.trim();
        var title = document.getElementById('titleInput').value.trim();
        var caption = document.getElementById('captionInput').value.trim();
        var statusEl = document.getElementById('uploadStatusText');
        var uploadBtn = document.getElementById('uploadReelBtn');

        if (!panelUnlocked || !pass) {
          statusEl.textContent = 'Unlock panel first.';
          return;
        }

        uploadBtn.disabled = true;
        statusEl.textContent = 'Uploading...';

        var controller = new AbortController();
        var timeoutId = setTimeout(function () { controller.abort(); }, 30000);

        fetch('/api/posts', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-panel-pass': pass
          },
          body: JSON.stringify({
            creator: creator,
            tag: tag,
            title: title || pickedVideoName,
            caption: caption,
            videoUrl: pickedVideoBase64
          })
        })
          .then(function (res) {
            clearTimeout(timeoutId);
            return res.text().then(function (rawText) {
              var data = {};
              try { data = JSON.parse(rawText); } catch (e) {}
              return { ok: res.ok, status: res.status, data: data };
            });
          })
          .then(function (result) {
            uploadBtn.disabled = false;
            if (!result.ok) {
              statusEl.textContent = (result.data.error || 'Upload failed') + ' (HTTP ' + result.status + ')';
              return;
            }
            posts = result.data.posts || posts;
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
          })
          .catch(function (err) {
            clearTimeout(timeoutId);
            uploadBtn.disabled = false;
            if (err && err.name === 'AbortError') {
              statusEl.textContent = 'Timed out after 30s. Video size is too heavy for free tier.';
            } else {
              statusEl.textContent = 'Upload error: ' + (err && err.message ? err.message : 'Network/memory limit');
            }
          });
      });

      window.openShareModal = function (id) {
        activeSharePostId = String(id);
        shareModal.classList.add('open');
      };

      document.getElementById('closeShareModalBtn').addEventListener('click', function () {
        activeSharePostId = null;
        shareModal.classList.remove('open');
      });

      window.doShare = function (platform) {
        var post = posts.find(function (p) { return String(p.id) === String(activeSharePostId); });
        var url = window.location.href;
        var text = post ? (post.title + ' - ' + url) : url;
        var encText = encodeURIComponent(text);
        var encUrl = encodeURIComponent(url);

        if (platform === 'whatsapp') {
          window.open('https://wa.me/?text=' + encText, '_blank', 'noopener');
        } else if (platform === 'messenger') {
          window.open('https://www.facebook.com/sharer/sharer.php?u=' + encUrl, '_blank', 'noopener');
        } else if (platform === 'facebook') {
          window.open('https://www.facebook.com/sharer/sharer.php?u=' + encUrl + '&quote=' + encText, '_blank', 'noopener');
        } else if (platform === 'instagram') {
          if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
          window.open('https://www.instagram.com/', '_blank', 'noopener');
        } else if (platform === 'tiktok') {
          if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
          window.open('https://www.tiktok.com/', '_blank', 'noopener');
        }

        activeSharePostId = null;
        shareModal.classList.remove('open');
      };

      window.likePost = function (id) {
        fetch('/api/posts/' + encodeURIComponent(String(id)) + '/like', { method: 'POST' })
          .then(function (res) { return res.json(); })
          .then(function (data) {
            if (data && Array.isArray(data.posts)) {
              posts = data.posts;
              renderSlides();
            }
          })
          .catch(function () {});
      };

      window.openComments = function (id) {
        activeCommentPostId = String(id);
        var post = posts.find(function (p) { return String(p.id) === String(activeCommentPostId); });
        var list = Array.isArray(post && post.comments) ? post.comments : [];
        document.getElementById('commentsContainer').innerHTML = list.length
          ? list.map(function (c) { return '<div class="comment-box">' + esc(c.text) + '</div>'; }).join('')
          : '<div class="comment-box">No comments yet.</div>';
        commentModal.classList.add('open');
      };

      document.getElementById('closeCommentModalBtn').addEventListener('click', function () {
        commentModal.classList.remove('open');
      });

      document.getElementById('postCommentBtn').addEventListener('click', function () {
        var input = document.getElementById('newCommentInput');
        var text = input.value.trim();
        if (!text || !activeCommentPostId) return;
        fetch('/api/posts/' + encodeURIComponent(activeCommentPostId) + '/comment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text })
        })
          .then(function (res) { return res.json(); })
          .then(function (data) {
            if (data && Array.isArray(data.posts)) {
              posts = data.posts;
              input.value = '';
              window.openComments(activeCommentPostId);
              renderSlides();
            }
          })
          .catch(function () {});
      });

      window.deleteVideoItem = function (id) {
        var pass = document.getElementById('panelPassInput').value.trim();
        if (!pass || !panelUnlocked) {
          panelModal.classList.add('open');
          document.getElementById('panelAuthStatus').textContent = 'Enter password and click Unlock in Panel Menu first.';
          return;
        }
        fetch('/api/posts/' + encodeURIComponent(String(id)), {
          method: 'DELETE',
          headers: { 'x-panel-pass': pass }
        })
          .then(function (res) { return res.json(); })
          .then(function (data) {
            if (data && Array.isArray(data.posts)) {
              posts = data.posts;
              if (currentIndex >= posts.length) currentIndex = Math.max(0, posts.length - 1);
              document.getElementById('panelAuthStatus').textContent = 'Video deleted permanently!';
              renderSlides();
            } else {
              document.getElementById('panelAuthStatus').textContent = (data && data.error) || 'Delete failed.';
            }
          })
          .catch(function () {
            document.getElementById('panelAuthStatus').textContent = 'Delete error.';
          });
      };

      renderSlides();
    })();
  </script>
</body>
</html>`;

app.get('/', function (req, res) {
  const safeJson = JSON.stringify(posts).replace(/</g, '\\u003c');
  res.status(200).send(PAGE_HTML.replace('__INITIAL_POSTS__', safeJson));
});

app.listen(PORT, '0.0.0.0', function () {
  console.log('Maza App server running on port ' + PORT);
});
