const express = require('express');
const app = express();

const PORT = process.env.PORT || 3000;
const PANEL_PASS =
  process.env.PANEL_PASS ||
  'SWKHSMPQRVWXYZMAPKQRXTVWXMATR12345678910100010101025';

app.use(express.json({ limit: '250mb' }));

let posts = [
  {
    id: 1,
    type: 'Reel',
    title: 'Part 1 - Maza App Feed',
    caption: 'गैलरी से पार्ट 1, पार्ट 2 वीडियो चुनें, साउंड के साथ चलाएं या नीचे से डिलीट करें।',
    videoUrl: '',
    videoName: '',
    createdAt: new Date().toISOString()
  },
  {
    id: 2,
    type: 'Home',
    title: 'Part 2 - Social Share Ready',
    caption: 'WhatsApp, Messenger, Facebook, Instagram और TikTok लोगो से सीधे शेयर करें।',
    videoUrl: '',
    videoName: '',
    createdAt: new Date().toISOString()
  }
];

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, service: 'Maza-app' });
});

app.get('/api/posts', (req, res) => {
  res.json({ posts });
});

app.post('/api/posts', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'गलत Panel पासवर्ड है।' });
  }

  const title = String(req.body.title || '').trim();
  const caption = String(req.body.caption || '').trim();
  const type = req.body.type === 'Reel' ? 'Reel' : 'Home';
  const videoUrl = String(req.body.videoUrl || '').trim();
  const videoName = String(req.body.videoName || '').trim();

  if (!title && !caption && !videoUrl) {
    return res
      .status(400)
      .json({ error: 'कृपया शीर्षक, विवरण या गैलरी से वीडियो चुनें।' });
  }

  const newPost = {
    id: Date.now(),
    type,
    title: title || videoName || 'नया वीडियो पोस्ट',
    caption,
    videoUrl,
    videoName,
    createdAt: new Date().toISOString()
  };

  posts.unshift(newPost);
  return res.status(201).json({ post: newPost, posts });
});

app.delete('/api/posts/:id', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'गलत Panel पासवर्ड है।' });
  }

  const postId = Number(req.params.id);
  posts = posts.filter((item) => item.id !== postId);
  return res.json({ ok: true, posts });
});

app.get('/', (req, res) => {
  const initialPostsJson = JSON.stringify(posts).replace(/</g, '\\u003c');

  res.status(200).send(`<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Maza App</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: #0b0d13;
      color: #f9fafb;
      padding-bottom: 72px;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      background: #141824;
      border-bottom: 1px solid #252b3d;
    }
    .brand { font-size: 1.15rem; font-weight: 800; color: #ff4d8d; letter-spacing: 0.3px; }
    .header-actions { display: flex; gap: 8px; align-items: center; }
    .btn {
      border: none;
      border-radius: 9px;
      padding: 8px 12px;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-auto { background: #16a34a; color: #fff; }
    .btn-auto.off { background: #374151; color: #e5e7eb; }
    .btn-ghost { background: #23293a; color: #f3f4f6; }
    .btn-primary { background: #ff4d8d; color: #fff; width: 100%; padding: 11px 14px; }
    .btn-file {
      display: inline-block;
      width: 100%;
      text-align: center;
      background: #1e293b;
      border: 1px dashed #60a5fa;
      color: #93c5fd;
      border-radius: 9px;
      padding: 11px 12px;
      font-weight: 700;
      cursor: pointer;
      margin-top: 6px;
      margin-bottom: 10px;
    }
    .btn-delete-video {
      width: 100%;
      background: #dc2626;
      color: #fff;
      border-radius: 9px;
      padding: 9px 12px;
      font-size: 0.85rem;
      font-weight: 700;
      margin-top: 12px;
      cursor: pointer;
    }
    .container { max-width: 620px; margin: 0 auto; padding: 12px 14px; }
    .tabs { display: flex; gap: 8px; margin-bottom: 12px; }
    .tab {
      flex: 1;
      padding: 9px;
      border-radius: 9px;
      border: 1px solid #252b3d;
      background: #141824;
      color: #cbd5e1;
      font-weight: 700;
      cursor: pointer;
    }
    .tab.active {
      background: #221626;
      color: #fff;
      border-color: #ff4d8d;
    }
    .panel-box {
      display: none;
      background: #141824;
      border: 1px solid #333b52;
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 14px;
    }
    .panel-box.open { display: block; }
    input[type="password"], input[type="text"], textarea, select {
      width: 100%;
      margin-top: 8px;
      margin-bottom: 10px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #2e364d;
      background: #0d1018;
      color: #fff;
      font-size: 0.92rem;
    }
    .card {
      background: #141824;
      border: 1px solid #23293a;
      border-radius: 14px;
      padding: 16px;
      margin-bottom: 14px;
      transition: transform 0.25s ease, border-color 0.25s ease;
    }
    .card.active-auto {
      border-color: #ff4d8d;
      box-shadow: 0 0 0 1px rgba(255, 77, 141, 0.35);
    }
    .top-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      background: #261b2d;
      color: #ff85b3;
    }
    .file-label { font-size: 0.8rem; color: #9ca3af; margin-bottom: 8px; word-break: break-all; }
    h3 { margin: 10px 0 6px; font-size: 1.08rem; }
    p { margin: 0; color: #d1d5db; line-height: 1.48; }
    video {
      width: 100%;
      max-height: 420px;
      border-radius: 10px;
      margin-top: 12px;
      background: #000;
    }
    .share-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid #222838;
    }
    .share-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: none;
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 0.78rem;
      font-weight: 700;
      color: #fff;
      cursor: pointer;
    }
    .wa { background: #16a34a; }
    .msg { background: #0084ff; }
    .fb { background: #1877f2; }
    .ig { background: #d62976; }
    .tt { background: #111827; border: 1px solid #4b5563; }
    .cp { background: #374151; }
    .status { font-size: 0.84rem; margin-top: 8px; color: #93c5fd; }
  </style>
</head>
<body>
  <header>
    <div class="brand">Maza App</div>
    <div class="header-actions">
      <button class="btn btn-auto" id="autoSwipeBtn" type="button">Auto Scroll: ON</button>
      <button class="btn btn-ghost" id="togglePanelBtn" type="button">Panel Menu</button>
    </div>
  </header>

  <div class="container">
    <div class="panel-box" id="panelBox">
      <div class="top-row">
        <strong>Admin Panel (Unlimited Gallery Video)</strong>
        <button class="btn btn-ghost" id="closePanelBtn" type="button">बंद करें</button>
      </div>
      <input type="password" id="passInput" placeholder="PANEL_PASS डालें" autocomplete="off" />
      <select id="postType">
        <option value="Reel">Reel</option>
        <option value="Home">Home</option>
      </select>
      <input type="text" id="postTitle" placeholder="जैसे: Part 1, Part 2 या वीडियो का नाम" />
      <textarea id="postCaption" rows="2" placeholder="विवरण या मैसेज लिखें..."></textarea>

      <label class="btn-file" for="videoFileInput">फ़ाइल से गैलरी वीडियो चुनें (Select Video)</label>
      <input type="file" id="videoFileInput" accept="video/*" style="display:none;" />
      <div class="file-label" id="selectedFileLabel">कोई वीडियो फ़ाइल नहीं चुनी गई</div>

      <button class="btn btn-primary" id="publishBtn" type="button">वीडियो / पोस्ट अपलोड करें</button>
      <div class="status" id="panelStatus"></div>
    </div>

    <div class="tabs">
      <button class="tab active" data-tab="All" type="button">सभी (All)</button>
      <button class="tab" data-tab="Home" type="button">होम (Home)</button>
      <button class="tab" data-tab="Reel" type="button">रील्स (Reels)</button>
    </div>

    <div id="feedList"></div>
  </div>

  <script>
    let allPosts = ${initialPostsJson};
    let currentTab = 'All';
    let autoScrollEnabled = true;
    let activeIndex = 0;
    let autoTimer = null;
    let pickedVideoDataUrl = '';
    let pickedVideoName = '';

    const panelBox = document.getElementById('panelBox');
    const togglePanelBtn = document.getElementById('togglePanelBtn');
    const closePanelBtn = document.getElementById('closePanelBtn');
    const autoSwipeBtn = document.getElementById('autoSwipeBtn');
    const videoFileInput = document.getElementById('videoFileInput');
    const selectedFileLabel = document.getElementById('selectedFileLabel');
    const publishBtn = document.getElementById('publishBtn');
    const panelStatus = document.getElementById('panelStatus');
    const feedList = document.getElementById('feedList');

    togglePanelBtn.addEventListener('click', () => {
      panelBox.classList.toggle('open');
    });

    closePanelBtn.addEventListener('click', () => {
      panelBox.classList.remove('open');
    });

    autoSwipeBtn.addEventListener('click', () => {
      autoScrollEnabled = !autoScrollEnabled;
      autoSwipeBtn.textContent = autoScrollEnabled ? 'Auto Scroll: ON' : 'Auto Scroll: OFF';
      autoSwipeBtn.classList.toggle('off', !autoScrollEnabled);
      restartAutoScroll();
    });

    videoFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) {
        pickedVideoDataUrl = '';
        pickedVideoName = '';
        selectedFileLabel.textContent = 'कोई वीडियो फ़ाइल नहीं चुनी गई';
        return;
      }

      pickedVideoName = file.name;
      selectedFileLabel.textContent = 'चुनी गई फ़ाइल: ' + file.name;
      panelStatus.textContent = 'गैलरी वीडियो पढ़ा जा रहा है...';

      const reader = new FileReader();
      reader.onload = function () {
        pickedVideoDataUrl = String(reader.result || '');
        panelStatus.textContent = 'वीडियो तैयार है — अब अपलोड दबाएं।';
      };
      reader.onerror = function () {
        panelStatus.textContent = 'वीडियो फ़ाइल पढ़ने में दिक्कत आई।';
      };
      reader.readAsDataURL(file);
    });

    document.querySelectorAll('.tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        currentTab = tabBtn.dataset.tab;
        activeIndex = 0;
        document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
        tabBtn.classList.add('active');
        renderFeed();
        restartAutoScroll();
      });
    });

    function escapeClientText(value) {
      const div = document.createElement('div');
      div.textContent = value == null ? '' : String(value);
      return div.innerHTML;
    }

    function safeVideoSrc(url) {
      const val = String(url || '').trim();
      if (val.startsWith('data:video/') || val.startsWith('https://') || val.startsWith('http://')) {
        return val;
      }
      return '';
    }

    function getFilteredPosts() {
      return currentTab === 'All'
        ? allPosts
        : allPosts.filter((p) => p.type === currentTab);
    }

    function logoSvg(kind) {
      if (kind === 'wa') {
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12l2.5 2.5L16 9"/></svg>';
      }
      if (kind === 'msg') {
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.15 2 11.27c0 2.91 1.45 5.5 3.72 7.2V22l3.43-1.88c.9.25 1.86.39 2.85.39 5.52 0 10-4.15 10-9.27S17.52 2 12 2z"/></svg>';
      }
      if (kind === 'fb') {
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>';
      }
      if (kind === 'ig') {
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>';
      }
      if (kind === 'tt') {
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M16 3v11a4 4 0 1 1-4-4c.34 0 .68.04 1 .12V7.05A7 7 0 1 0 19 14V7.5a5.5 5.5 0 0 0 3 1.4V5.8A3.8 3.8 0 0 1 16 3z"/></svg>';
      }
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    }

    function sharePost(platform, id) {
      const post = allPosts.find((p) => Number(p.id) === Number(id));
      const pageUrl = window.location.href;
      const shareText = post
        ? post.title + ' - ' + post.caption + ' ' + pageUrl
        : pageUrl;
      const encodedText = encodeURIComponent(shareText);
      const encodedUrl = encodeURIComponent(pageUrl);

      if (platform === 'wa') {
        window.open('https://wa.me/?text=' + encodedText, '_blank', 'noopener');
        return;
      }
      if (platform === 'msg') {
        window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodedUrl, '_blank', 'noopener');
        return;
      }
      if (platform === 'fb') {
        window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodedUrl + '&quote=' + encodedText, '_blank', 'noopener');
        return;
      }
      if (platform === 'ig') {
        if (navigator.clipboard) navigator.clipboard.writeText(shareText).catch(() => {});
        window.open('https://www.instagram.com/', '_blank', 'noopener');
        return;
      }
      if (platform === 'tt') {
        if (navigator.clipboard) navigator.clipboard.writeText(shareText).catch(() => {});
        window.open('https://www.tiktok.com/', '_blank', 'noopener');
        return;
      }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareText).then(() => {
          alert('लिंक और पोस्ट कॉपी हो गया है!');
        }).catch(() => {});
      }
    }

    function renderFeed() {
      const filtered = getFilteredPosts();
      if (!filtered.length) {
        feedList.innerHTML = '<div class="card"><p>अभी यहाँ कोई वीडियो या पोस्ट नहीं है।</p></div>';
        return;
      }

      if (activeIndex >= filtered.length) activeIndex = 0;

      feedList.innerHTML = filtered
        .map((item, idx) => {
          const isActive = autoScrollEnabled && idx === activeIndex;
          const vSrc = safeVideoSrc(item.videoUrl);
          return (
            '<div class="card ' + (isActive ? 'active-auto' : '') + '" id="post-card-' + idx + '">' +
              '<div class="top-row">' +
                '<span class="badge">' + escapeClientText(item.type) + '</span>' +
              '</div>' +
              '<h3>' + escapeClientText(item.title) + '</h3>' +
              (item.caption ? '<p>' + escapeClientText(item.caption) + '</p>' : '') +
              (vSrc
                ? '<video controls playsinline preload="metadata" src="' + vSrc + '"></video>'
                : '') +
              '<div class="share-bar">' +
                '<button class="share-btn wa" type="button" onclick="sharePost(\\'wa\\', ' + Number(item.id) + ')">' + logoSvg('wa') + ' WhatsApp</button>' +
                '<button class="share-btn msg" type="button" onclick="sharePost(\\'msg\\', ' + Number(item.id) + ')">' + logoSvg('msg') + ' Messenger</button>' +
                '<button class="share-btn fb" type="button" onclick="sharePost(\\'fb\\', ' + Number(item.id) + ')">' + logoSvg('fb') + ' Facebook</button>' +
                '<button class="share-btn ig" type="button" onclick="sharePost(\\'ig\\', ' + Number(item.id) + ')">' + logoSvg('ig') + ' Instagram</button>' +
                '<button class="share-btn tt" type="button" onclick="sharePost(\\'tt\\', ' + Number(item.id) + ')">' + logoSvg('tt') + ' TikTok</button>' +
                '<button class="share-btn cp" type="button" onclick="sharePost(\\'cp\\', ' + Number(item.id) + ')">' + logoSvg('cp') + ' Copy</button>' +
              '</div>' +
              '<button class="btn-delete-video" type="button" onclick="deletePost(' + Number(item.id) + ')">वीडियो डिलीट करें (Delete)</button>' +
            '</div>'
          );
        })
        .join('');
    }

    function scrollToActivePost() {
      const filtered = getFilteredPosts();
      if (!filtered.length) return;
      const el = document.getElementById('post-card-' + activeIndex);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      renderFeed();
    }

    function restartAutoScroll() {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
      if (!autoScrollEnabled) return;
      autoTimer = setInterval(() => {
        const filtered = getFilteredPosts();
        if (!filtered.length) return;
        activeIndex = (activeIndex + 1) % filtered.length;
        scrollToActivePost();
      }, 5500);
    }

    publishBtn.addEventListener('click', async () => {
      const pass = document.getElementById('passInput').value.trim();
      const type = document.getElementById('postType').value;
      const title = document.getElementById('postTitle').value.trim();
      const caption = document.getElementById('postCaption').value.trim();

      if (!pass) {
        panelStatus.textContent = 'पहले Panel Menu में PANEL_PASS डालें।';
        return;
      }

      panelStatus.textContent = 'अपलोड हो रहा है...';

      try {
        const res = await fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-panel-pass': pass
          },
          body: JSON.stringify({
            type,
            title,
            caption,
            videoUrl: pickedVideoDataUrl,
            videoName: pickedVideoName
          })
        });
        const data = await res.json();
        if (!res.ok) {
          panelStatus.textContent = data.error || 'अपलोड नहीं हो पाया।';
          return;
        }
        allPosts = data.posts;
        activeIndex = 0;
        pickedVideoDataUrl = '';
        pickedVideoName = '';
        videoFileInput.value = '';
        selectedFileLabel.textContent = 'कोई वीडियो फ़ाइल नहीं चुनी गई';
        document.getElementById('postTitle').value = '';
        document.getElementById('postCaption').value = '';
        panelStatus.textContent = 'वीडियो / पोस्ट सफलतापूर्वक जुड़ गया!';
        renderFeed();
        restartAutoScroll();
      } catch (err) {
        panelStatus.textContent = 'फ़ाइल बड़ी होने या नेटवर्क के कारण अपलोड रुक गया।';
      }
    });

    window.deletePost = async function (id) {
      const pass = document.getElementById('passInput').value.trim();
      if (!pass) {
        panelBox.classList.add('open');
        panelStatus.textContent = 'वीडियो डिलीट करने के लिए ऊपर PANEL_PASS डालें।';
        panelBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      try {
        const res = await fetch('/api/posts/' + id, {
          method: 'DELETE',
          headers: { 'x-panel-pass': pass }
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.posts)) {
          allPosts = data.posts;
          panelStatus.textContent = 'वीडियो / पोस्ट डिलीट हो गया!';
          renderFeed();
        } else {
          panelBox.classList.add('open');
          panelStatus.textContent = data.error || 'डिलीट नहीं हो पाया।';
        }
      } catch (err) {
        panelStatus.textContent = 'डिलीट करने में समस्या आई।';
      }
    };

    window.sharePost = sharePost;

    renderFeed();
    restartAutoScroll();
  </script>
</body>
</html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('Maza App server running on port ' + PORT);
});
