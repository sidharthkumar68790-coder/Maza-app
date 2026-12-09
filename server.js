const express = require('express');
const app = express();

const PORT = process.env.PORT || 3000;
const PANEL_PASS =
  process.env.PANEL_PASS ||
  'SWKHSMPQRVWXYZMAPKQRXTVWXMATR12345678910100010101025';

app.use(express.json({ limit: '5mb' }));

let posts = [
  {
    id: 1,
    type: 'Reel',
    title: 'Maza App Live Feed',
    caption: 'Render $0/month प्लान पर सफलतापूर्वक लाइव हो गया है!',
    createdAt: new Date().toISOString()
  },
  {
    id: 2,
    type: 'Home',
    title: 'Welcome to Maza App',
    caption: 'नया पोस्ट जोड़ने के लिए Panel Menu में पासवर्ड डालें।',
    createdAt: new Date().toISOString()
  }
];

function escapeText(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

  if (!title && !caption) {
    return res
      .status(400)
      .json({ error: 'कृपया शीर्षक या विवरण लिखें।' });
  }

  const newPost = {
    id: Date.now(),
    type,
    title: title || 'नया अपडेट',
    caption,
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
      background: #0f1117;
      color: #f3f4f6;
      padding-bottom: 48px;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 14px 16px;
      background: #181b24;
      border-bottom: 1px solid #282d3d;
    }
    .brand { font-size: 1.15rem; font-weight: 700; color: #ff5c8a; }
    .btn {
      border: none;
      border-radius: 8px;
      padding: 9px 14px;
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary { background: #ff5c8a; color: #fff; }
    .btn-ghost { background: #262b3b; color: #e5e7eb; }
    .btn-danger { background: #dc2626; color: #fff; padding: 6px 10px; font-size: 0.8rem; }
    .tabs {
      display: flex;
      gap: 8px;
      padding: 12px 16px 0;
    }
    .tab {
      flex: 1;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid #282d3d;
      background: #161922;
      color: #cbd5e1;
      font-weight: 600;
      cursor: pointer;
    }
    .tab.active {
      background: #232838;
      color: #fff;
      border-color: #ff5c8a;
    }
    .container { max-width: 640px; margin: 0 auto; padding: 14px 16px; }
    .card {
      background: #181b24;
      border: 1px solid #262b3b;
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 12px;
    }
    .badge {
      display: inline-block;
      font-size: 0.75rem;
      padding: 3px 8px;
      border-radius: 999px;
      background: #262b3b;
      color: #ff85a8;
      margin-bottom: 8px;
    }
    h3 { margin: 4px 0 6px; font-size: 1.05rem; }
    p { margin: 0; color: #cbd5e1; line-height: 1.45; }
    .panel-box {
      display: none;
      background: #181b24;
      border: 1px solid #374151;
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 16px;
    }
    .panel-box.open { display: block; }
    input, textarea, select {
      width: 100%;
      margin-top: 8px;
      margin-bottom: 12px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #333a4f;
      background: #10131a;
      color: #fff;
      font-size: 0.95rem;
    }
    .row { display: flex; gap: 8px; align-items: center; justify-content: space-between; }
    .status { font-size: 0.85rem; margin-top: 8px; color: #93c5fd; }
  </style>
</head>
<body>
  <header>
    <div class="brand">Maza App</div>
    <button class="btn btn-ghost" id="togglePanelBtn" type="button">Panel Menu</button>
  </header>

  <div class="container">
    <div class="panel-box" id="panelBox">
      <div class="row">
        <strong>Admin Panel</strong>
        <button class="btn btn-ghost" id="closePanelBtn" type="button">बंद करें</button>
      </div>
      <input type="password" id="passInput" placeholder="PANEL_PASS डालें" autocomplete="off" />
      <select id="postType">
        <option value="Home">Home</option>
        <option value="Reel">Reel</option>
      </select>
      <input type="text" id="postTitle" placeholder="पोस्ट का शीर्षक" />
      <textarea id="postCaption" rows="3" placeholder="विवरण या मैसेज लिखें..."></textarea>
      <button class="btn btn-primary" id="publishBtn" type="button">पोस्ट पब्लिश करें</button>
      <div class="status" id="panelStatus"></div>
    </div>

    <div class="tabs">
      <button class="tab active" data-tab="All" type="button">सभी (All)</button>
      <button class="tab" data-tab="Home" type="button">होम (Home)</button>
      <button class="tab" data-tab="Reel" type="button">रील्स (Reels)</button>
    </div>
  </div>

  <div class="container" id="feedList"></div>

  <script>
    let allPosts = ${initialPostsJson};
    let currentTab = 'All';

    const panelBox = document.getElementById('panelBox');
    const togglePanelBtn = document.getElementById('togglePanelBtn');
    const closePanelBtn = document.getElementById('closePanelBtn');
    const publishBtn = document.getElementById('publishBtn');
    const panelStatus = document.getElementById('panelStatus');
    const feedList = document.getElementById('feedList');

    togglePanelBtn.addEventListener('click', () => {
      panelBox.classList.toggle('open');
    });

    closePanelBtn.addEventListener('click', () => {
      panelBox.classList.remove('open');
    });

    document.querySelectorAll('.tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        currentTab = tabBtn.dataset.tab;
        document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
        tabBtn.classList.add('active');
        renderFeed();
      });
    });

    function renderFeed() {
      const filtered =
        currentTab === 'All'
          ? allPosts
          : allPosts.filter((p) => p.type === currentTab);

      if (!filtered.length) {
        feedList.innerHTML = '<div class="card"><p>अभी यहाँ कोई पोस्ट नहीं है।</p></div>';
        return;
      }

      const passVal = document.getElementById('passInput').value;

      feedList.innerHTML = filtered
        .map(function (item) {
          return (
            '<div class="card">' +
              '<div class="row">' +
                '<span class="badge">' + escapeClientText(item.type) + '</span>' +
                (passVal
                  ? '<button class="btn btn-danger" onclick="deletePost(' + Number(item.id) + ')">हटाएं</button>'
                  : '') +
              '</div>' +
              '<h3>' + escapeClientText(item.title) + '</h3>' +
              '<p>' + escapeClientText(item.caption) + '</p>' +
            '</div>'
          );
        })
        .join('');
    }

    function escapeClientText(value) {
      const div = document.createElement('div');
      div.textContent = value == null ? '' : String(value);
      return div.innerHTML;
    }

    publishBtn.addEventListener('click', async () => {
      const pass = document.getElementById('passInput').value.trim();
      const type = document.getElementById('postType').value;
      const title = document.getElementById('postTitle').value.trim();
      const caption = document.getElementById('postCaption').value.trim();

      if (!pass) {
        panelStatus.textContent = 'पहले PANEL_PASS डालें।';
        return;
      }

      panelStatus.textContent = 'पब्लिश हो रहा है...';

      try {
        const res = await fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-panel-pass': pass
          },
          body: JSON.stringify({ type, title, caption })
        });
        const data = await res.json();
        if (!res.ok) {
          panelStatus.textContent = data.error || 'पोस्ट नहीं हो पाया।';
          return;
        }
        allPosts = data.posts;
        document.getElementById('postTitle').value = '';
        document.getElementById('postCaption').value = '';
        panelStatus.textContent = 'पोस्ट सफलतापूर्वक जुड़ गया!';
        renderFeed();
      } catch (err) {
        panelStatus.textContent = 'नेटवर्क या सर्वर में समस्या आई।';
      }
    });

    window.deletePost = async function (id) {
      const pass = document.getElementById('passInput').value.trim();
      if (!pass) {
        panelStatus.textContent = 'हटाने के लिए PANEL_PASS डालें।';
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
          renderFeed();
        }
      } catch (err) {
        panelStatus.textContent = 'हटाने में समस्या आई।';
      }
    };

    renderFeed();
  </script>
</body>
</html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('Maza App server running on port ' + PORT);
});
