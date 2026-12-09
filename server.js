const express = require('express');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const app = express();

const PORT = process.env.PORT || 3000;
const PANEL_PASS =
  process.env.PANEL_PASS ||
  'SWKHSMPQRVWXYZMAPKQRXTVWXMATR12345678910100010101025';

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const POSTS_FILE = path.join(DATA_DIR, 'posts.json');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

ensureDirs();

app.use(express.json({ limit: '500mb' }));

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

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t))
  ];
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

const GLYPHS = {
  M: [
    '10001',
    '11011',
    '10101',
    '10001',
    '10001',
    '10001',
    '10001'
  ],
  A: [
    '01110',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001'
  ],
  Z: [
    '11111',
    '00001',
    '00010',
    '00100',
    '01000',
    '10000',
    '11111'
  ]
};

function createMazaLogoPng(size) {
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

  const strokeW = size * 0.082;
  const leftX = size * 0.21;
  const rightX = size * 0.79;
  const topY = size * 0.18;
  const botY = size * 0.68;
  const midX = size * 0.50;
  const midY = size * 0.45;

  const word = ['M', 'A', 'Z', 'A'];
  const cell = Math.max(2, Math.floor(size * 0.022));
  const gap = Math.max(1, Math.floor(size * 0.012));
  const glyphW = 5 * cell;
  const totalWordW = word.length * glyphW + (word.length - 1) * gap;
  const wordStartX = Math.floor((size - totalWordW) / 2);
  const wordStartY = Math.floor(size * 0.75);

  for (let y = 0; y < size; y++) {
    const start = y * rowLen;
    raw[start] = 0;
    const ny = y / size;

    for (let x = 0; x < size; x++) {
      const nx = x / size;
      let rgb = [13, 12, 29];

      const edgeDist = Math.min(nx, ny, 1 - nx, 1 - ny);
      if (edgeDist < 0.035) {
        const borderCol = mixColor(
          mixColor([34, 211, 238], [168, 85, 247], nx),
          [236, 72, 153],
          ny
        );
        const alpha = 1 - edgeDist / 0.035;
        rgb = mixColor(rgb, borderCol, alpha * 0.85);
      }

      const s1 = distToSegment(x, y, leftX, botY, leftX, topY);
      const s2 = distToSegment(x, y, leftX, topY, midX, midY);
      const s3 = distToSegment(x, y, rightX, topY, midX, midY);
      const s4 = distToSegment(x, y, rightX, topY, rightX, botY);

      const minDist = Math.min(s1.dist, s2.dist, s3.dist, s4.dist);
      if (minDist <= strokeW) {
        const tGrad = Math.max(0, Math.min(1, (nx + ny) * 0.55));
        const leftCol = mixColor([250, 204, 21], [236, 72, 153], tGrad);
        const rightCol = mixColor([34, 211, 238], [168, 85, 247], 1 - tGrad);
        const mCol = nx < 0.52 ? leftCol : rightCol;
        const aa = Math.max(0, Math.min(1, (strokeW - minDist) / 1.5));
        rgb = mixColor(rgb, mCol, aa);
      }

      if (
        y >= wordStartY &&
        y < wordStartY + 7 * cell &&
        x >= wordStartX &&
        x < wordStartX + totalWordW
      ) {
        const relX = x - wordStartX;
        const relY = y - wordStartY;
        const charIdx = Math.floor(relX / (glyphW + gap));
        const inCharX = relX % (glyphW + gap);
        if (charIdx >= 0 && charIdx < word.length && inCharX < glyphW) {
          const gx = Math.floor(inCharX / cell);
          const gy = Math.floor(relY / cell);
          const ch = word[charIdx];
          if (GLYPHS[ch] && GLYPHS[ch][gy] && GLYPHS[ch][gy][gx] === '1') {
            rgb = [255, 255, 255];
          }
        }
      }

      const idx = start + 1 + x * 3;
      raw[idx] = rgb[0];
      raw[idx + 1] = rgb[1];
      raw[idx + 2] = rgb[2];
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

const icon192Buffer = createMazaLogoPng(192);
const icon512Buffer = createMazaLogoPng(512);

const DEFAULT_POSTS = [
  {
    id: '1',
    creator: 'mazaoriginals',
    tag: 'Hindi Dubbed',
    title: 'Part 1 - Reel Clip',
    caption: 'Auto-swipe and tap pause enabled.',
    videoUrl: '',
    videoFile: '',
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
    videoFile: '',
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  }
];

function recoverOrphanVideoPosts(existingList) {
  ensureDirs();
  const list = Array.isArray(existingList) ? [...existingList] : [];
  const knownFiles = new Set(
    list.map((p) => String(p.videoFile || '').trim()).filter(Boolean)
  );
  let files = [];
  try {
    files = fs.readdirSync(UPLOADS_DIR).filter((f) => !f.startsWith('.'));
  } catch (e) {
    files = [];
  }
  for (const fname of files) {
    if (!knownFiles.has(fname)) {
      const full = path.join(UPLOADS_DIR, fname);
      try {
        const stat = fs.statSync(full);
        if (stat.isFile() && stat.size > 0) {
          list.unshift({
            id: 'rec_' + fname.replace(/[^a-zA-Z0-9_-]/g, '_'),
            creator: 'mazaoriginals',
            tag: 'Hindi Dubbed',
            title: fname,
            caption: '',
            videoUrl: '/videos/' + encodeURIComponent(fname),
            videoFile: fname,
            likes: 0,
            comments: [],
            createdAt: new Date(stat.mtimeMs || Date.now()).toISOString()
          });
        }
      } catch (e) {}
    }
  }
  return list;
}

function loadSavedPosts() {
  ensureDirs();
  let parsedList = null;
  try {
    if (fs.existsSync(POSTS_FILE)) {
      const raw = fs.readFileSync(POSTS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsedList = parsed.map((p) => {
          const fname = String(p.videoFile || '').trim();
          const url = fname ? '/videos/' + encodeURIComponent(fname) : String(p.videoUrl || '').trim();
          return {
            ...p,
            videoFile: fname,
            videoUrl: url,
            likes: Number(p.likes || 0),
            comments: Array.isArray(p.comments) ? p.comments : []
          };
        });
      }
    }
  } catch (err) {}

  if (!parsedList) {
    parsedList = DEFAULT_POSTS.map((p) => ({ ...p, comments: [] }));
  }

  return recoverOrphanVideoPosts(parsedList);
}

function savePostsToDisk(list) {
  ensureDirs();
  try {
    const safeList = Array.isArray(list) ? list : [];
    const tmpFile = POSTS_FILE + '.tmp';
    fs.writeFileSync(tmpFile, JSON.stringify(safeList, null, 2), 'utf8');
    fs.renameSync(tmpFile, POSTS_FILE);
  } catch (err) {}
}

let posts = loadSavedPosts();
savePostsToDisk(posts);

function findPostById(id) {
  const target = String(id == null ? '' : id).trim();
  if (!target) return null;
  return posts.find((item) => String(item.id).trim() === target) || null;
}

function extFromMimeOrName(mime, fileName) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('quicktime') || String(fileName || '').toLowerCase().endsWith('.mov')) return '.mov';
  if (m.includes('webm') || String(fileName || '').toLowerCase().endsWith('.webm')) return '.webm';
  if (m.includes('3gpp') || String(fileName || '').toLowerCase().endsWith('.3gp')) return '.3gp';
  if (m.includes('x-matroska') || String(fileName || '').toLowerCase().endsWith('.mkv')) return '.mkv';
  return '.mp4';
}

function contentTypeForExt(ext) {
  const e = String(ext || '').toLowerCase();
  if (e === '.mov') return 'video/quicktime';
  if (e === '.webm') return 'video/webm';
  if (e === '.3gp') return 'video/3gpp';
  if (e === '.mkv') return 'video/x-matroska';
  return 'video/mp4';
}

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, service: 'Maza-app' });
});

app.get('/icon-192.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(icon192Buffer);
});

app.get('/icon-512.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(icon512Buffer);
});

app.get('/manifest.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'no-store');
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
        type: 'image/png',
        purpose: 'any maskable'
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable'
      }
    ]
  });
});

app.get('/videos/:filename', (req, res) => {
  const rawName = decodeURIComponent(String(req.params.filename || ''));
  const safeName = path.basename(rawName);
  const filePath = path.join(UPLOADS_DIR, safeName);

  if (!safeName || !fs.existsSync(filePath)) {
    return res.status(404).send('Video not found');
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (e) {
    return res.status(404).send('Video not found');
  }

  const fileSize = stat.size;
  const ext = path.extname(safeName) || '.mp4';
  const mimeType = contentTypeForExt(ext);
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (isNaN(start) || isNaN(end) || start > end || start >= fileSize) {
      res.setHeader('Content-Range', 'bytes */' + fileSize);
      return res.status(416).end();
    }

    const clampedEnd = Math.min(end, fileSize - 1);
    const chunkSize = clampedEnd - start + 1;

    res.writeHead(206, {
      'Content-Range': 'bytes ' + start + '-' + clampedEnd + '/' + fileSize,
      'Content-Length': chunkSize,
      'Content-Type': mimeType
    });

    const stream = fs.createReadStream(filePath, { start, end: clampedEnd });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimeType
    });
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  }
});

app.post('/api/video-upload', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Invalid password.' });
  }

  ensureDirs();

  const creator = decodeURIComponent(String(req.headers['x-creator'] || 'mazaoriginals')).trim() || 'mazaoriginals';
  const tag = decodeURIComponent(String(req.headers['x-tag'] || 'Hindi Dubbed')).trim() || 'Hindi Dubbed';
  const origName = decodeURIComponent(String(req.headers['x-file-name'] || 'reel.mp4')).trim() || 'reel.mp4';
  const titleHeader = decodeURIComponent(String(req.headers['x-title'] || '')).trim();
  const captionHeader = decodeURIComponent(String(req.headers['x-caption'] || '')).trim();
  const mimeType = String(req.headers['content-type'] || 'video/mp4');

  const ext = extFromMimeOrName(mimeType, origName);
  const storedName = 'reel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + ext;
  const tempPath = path.join(UPLOADS_DIR, '.tmp_' + storedName);
  const finalPath = path.join(UPLOADS_DIR, storedName);

  const writeStream = fs.createWriteStream(tempPath);
  let bytesWritten = 0;
  let aborted = false;

  req.on('data', (chunk) => {
    bytesWritten += chunk.length;
  });

  req.on('aborted', () => {
    aborted = true;
    writeStream.destroy();
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (e) {}
  });

  writeStream.on('error', () => {
    if (!aborted) {
      try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (e) {}
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to save video file.' });
      }
    }
  });

  writeStream.on('finish', () => {
    if (aborted) return;
    if (bytesWritten <= 0) {
      try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (e) {}
      return res.status(400).json({ error: 'Empty video file.' });
    }

    try {
      fs.renameSync(tempPath, finalPath);
    } catch (e) {
      return res.status(500).json({ error: 'Failed to finalize video file.' });
    }

    posts = loadSavedPosts();

    const newPost = {
      id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
      creator,
      tag,
      title: titleHeader || origName || 'New Reel',
      caption: captionHeader,
      videoUrl: '/videos/' + encodeURIComponent(storedName),
      videoFile: storedName,
      likes: 0,
      comments: [],
      createdAt: new Date().toISOString()
    };

    posts.unshift(newPost);
    savePostsToDisk(posts);

    return res.status(201).json({ post: newPost, posts });
  });

  req.pipe(writeStream);
});

app.get('/api/posts', (req, res) => {
  posts = loadSavedPosts();
  savePostsToDisk(posts);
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

  posts = loadSavedPosts();

  const newPost = {
    id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
    creator,
    tag,
    title: title || 'New Reel',
    caption,
    videoUrl,
    videoFile: '',
    likes: 0,
    comments: [],
    createdAt: new Date().toISOString()
  };

  posts.unshift(newPost);
  savePostsToDisk(posts);
  return res.status(201).json({ post: newPost, posts });
});

app.post('/api/posts/:id/like', (req, res) => {
  posts = loadSavedPosts();
  const post = findPostById(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  post.likes = Number(post.likes || 0) + 1;
  savePostsToDisk(posts);
  return res.json({ ok: true, id: post.id, likes: post.likes, posts });
});

app.post('/api/posts/:id/comment', (req, res) => {
  posts = loadSavedPosts();
  const post = findPostById(req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  const text = String(req.body.text || '').trim();
  const handleRaw = String(req.body.handle || '@maza_viewer').trim() || '@maza_viewer';
  const handle = handleRaw.startsWith('@') ? handleRaw : '@' + handleRaw;
  if (!text) {
    return res.status(400).json({ error: 'Comment cannot be empty.' });
  }
  post.comments = Array.isArray(post.comments) ? post.comments : [];
  post.comments.push({
    id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
    handle,
    text,
    likes: 0
  });
  savePostsToDisk(posts);
  return res.status(201).json({ ok: true, id: post.id, comments: post.comments, posts });
});

app.post('/api/posts/:id/comment/:commentId/like', (req, res) => {
  posts = loadSavedPosts();
  const post = findPostById(req.params.id);
  if (!post || !Array.isArray(post.comments)) {
    return res.status(404).json({ error: 'Comment not found.' });
  }
  const targetComment = post.comments.find((c) => String(c.id) === String(req.params.commentId));
  if (!targetComment) {
    return res.status(404).json({ error: 'Comment not found.' });
  }
  targetComment.likes = Number(targetComment.likes || 0) + 1;
  savePostsToDisk(posts);
  return res.json({ ok: true, id: post.id, comments: post.comments, posts });
});

app.delete('/api/posts/:id', (req, res) => {
  const providedPass = String(req.headers['x-panel-pass'] || '');
  if (!providedPass || providedPass !== PANEL_PASS) {
    return res.status(401).json({ error: 'Only admin can delete videos.' });
  }

  posts = loadSavedPosts();
  const target = String(req.params.id || '').trim();
  const toDelete = posts.find((item) => String(item.id).trim() === target);
  const beforeLen = posts.length;
  posts = posts.filter((item) => String(item.id).trim() !== target);

  if (posts.length === beforeLen) {
    return res.status(404).json({ error: 'Video not found.', posts });
  }

  if (toDelete && toDelete.videoFile) {
    const fileToRemove = path.join(UPLOADS_DIR, path.basename(String(toDelete.videoFile)));
    try {
      if (fs.existsSync(fileToRemove)) {
        fs.unlinkSync(fileToRemove);
      }
    } catch (e) {}
  }

  savePostsToDisk(posts);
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
  const currentPosts = loadSavedPosts();
  posts = currentPosts;
  savePostsToDisk(posts);
  const initialPostsJson = JSON.stringify(currentPosts).replace(/</g, '\\u003c');

  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>MAZA</title>
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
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
      pointer-events: none;
    }
    .splash-screen.done {
      display: none !important;
    }
    .maza-logo-card {
      width: 190px;
      height: 190px;
      border-radius: 38px;
      padding: 4px;
      background: linear-gradient(135deg, #22d3ee 0%, #3b82f6 32%, #a855f7 66%, #ec4899 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 20px 46px rgba(0, 0, 0, 0.9);
    }
    .maza-logo-inner {
      width: 100%;
      height: 100%;
      border-radius: 34px;
      background: #0d0c1d;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 14px 12px 12px;
    }
    .maza-wordmark {
      margin-top: 6px;
      font-size: 1.65rem;
      font-weight: 900;
      letter-spacing: 2.5px;
      color: #ffffff;
      line-height: 1;
    }
    .home-screen {
      display: none !important;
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
      cursor: pointer;
    }
    .pause-pill {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 25;
      background: rgba(15, 15, 18, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.25);
      color: #fff;
      padding: 10px 18px;
      border-radius: 999px;
      font-size: 0.92rem;
      font-weight: 700;
      pointer-events: none;
      display: none;
    }
    .pause-pill.visible {
      display: block;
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

    .comments-sheet-backdrop {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 52;
      background: rgba(0, 0, 0, 0.35);
      align-items: flex-end;
      justify-content: center;
    }
    .comments-sheet-backdrop.open { display: flex; }

    .comments-sheet-card {
      width: 100%;
      max-width: 520px;
      height: 66dvh;
      background: #141414;
      border-top-left-radius: 18px;
      border-top-right-radius: 18px;
      border-top: 1px solid #2b2b2b;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 -12px 32px rgba(0, 0, 0, 0.75);
    }
    .comments-sheet-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 16px;
      border-bottom: 1px solid #262626;
    }
    .comments-sheet-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .comments-sheet-title {
      font-size: 1.05rem;
      font-weight: 700;
      color: #fff;
    }
    .comments-sheet-count {
      font-size: 0.92rem;
      color: #b3b3b3;
      font-weight: 600;
    }
    .comments-close-x {
      background: transparent;
      border: none;
      color: #fff;
      font-size: 1.3rem;
      line-height: 1;
      cursor: pointer;
      padding: 4px 8px;
    }
    .comments-scroll-list {
      flex: 1;
      overflow-y: auto;
      padding: 12px 16px;
    }
    .comment-profile-row {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 16px;
    }
    .comment-avatar-badge {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #0d9488;
      color: #fff;
      font-size: 0.92rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .comment-profile-body {
      flex: 1;
      min-width: 0;
    }
    .comment-profile-handle {
      font-size: 0.84rem;
      font-weight: 600;
      color: #cfcfcf;
      margin-bottom: 3px;
    }
    .comment-profile-text {
      font-size: 0.94rem;
      color: #ffffff;
      line-height: 1.35;
      word-break: break-word;
    }
    .comment-profile-actions {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-top: 6px;
    }
    .comment-like-btn {
      background: transparent;
      border: none;
      color: #b3b3b3;
      font-size: 0.8rem;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      padding: 0;
    }
    .comments-composer {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      background: #1a1a1a;
      border-top: 1px solid #2a2a2a;
    }
    .composer-avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #2563eb;
      color: #fff;
      font-size: 0.9rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .composer-input-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .composer-handle-input {
      width: 100%;
      background: #242424;
      border: 1px solid #333;
      border-radius: 8px;
      padding: 6px 10px;
      color: #e5e7eb;
      font-size: 0.78rem;
      outline: none;
    }
    .composer-text-input {
      width: 100%;
      background: #2a2a2a;
      border: 1px solid #3a3a3a;
      border-radius: 18px;
      padding: 9px 14px;
      color: #fff;
      font-size: 0.88rem;
      outline: none;
    }
    .composer-send-btn {
      background: #f5b800;
      color: #111827;
      border: none;
      border-radius: 16px;
      padding: 9px 14px;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }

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
        <svg width="112" height="104" viewBox="0 0 120 112" xmlns="http://www.w3.org/2000/svg" aria-label="MAZA Loading Logo">
          <defs>
            <linearGradient id="mazaLeftGradLoad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#facc15"/>
              <stop offset="50%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#ec4899"/>
            </linearGradient>
            <linearGradient id="mazaRightGradLoad" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#22d3ee"/>
              <stop offset="48%" stop-color="#8b5cf6"/>
              <stop offset="100%" stop-color="#ec4899"/>
            </linearGradient>
          </defs>
          <path d="M18 96 V22 C18 14 28 11 33 17 L60 49 L49 62 L32 42 V96 Z" fill="url(#mazaLeftGradLoad)"/>
          <path d="M102 96 V22 C102 14 92 11 87 17 L52 58 L63 70 L88 41 V96 Z" fill="url(#mazaRightGradLoad)"/>
          <polygon points="52,44 74,58 52,72" fill="#f43f5e" opacity="0.92"/>
          <polygon points="55,49 69,58 55,67" fill="#ffffff"/>
        </svg>
        <div class="maza-wordmark">MAZA</div>
      </div>
    </div>
  </div>

  <div class="home-screen" id="homeScreen"></div>

  <div class="app-shell">
    <div class="feed-stage" id="feedStage"></div>

    <nav class="bottom-nav">
      <button class="nav-item active" id="navHomeBtn" type="button">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>
        </svg>
        <span>Home</span>
      </button>

      <button class="nav-item" id="navReelsBtn" type="button">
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
        <label class="pick-file-btn" for="galleryVideoInput">Select Video from Gallery</label>
        <input type="file" id="galleryVideoInput" accept="video/*" style="display:none;" />
        <div class="status-line" id="pickedVideoText">No video selected</div>
        <button class="upload-submit-btn" id="uploadReelBtn" type="button">Upload Video</button>
        <div class="status-line" id="uploadStatusText"></div>

        <div class="uploaded-list-box">
          <div class="modal-title" style="font-size:0.95rem;">Uploaded Videos (Admin Only)</div>
          <div id="uploadedVideosList"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Comments Bottom Sheet Modal -->
  <div class="comments-sheet-backdrop" id="commentModal">
    <div class="comments-sheet-card" id="commentsSheetCard">
      <div class="comments-sheet-header">
        <div class="comments-sheet-title-wrap">
          <span class="comments-sheet-title">Comments</span>
          <span class="comments-sheet-count" id="commentsSheetCount">0</span>
        </div>
        <button class="comments-close-x" id="closeCommentModalBtn" type="button" aria-label="Close Comments">✕</button>
      </div>

      <div class="comments-scroll-list" id="commentsContainer"></div>

      <div class="comments-composer">
        <div class="composer-avatar" id="composerAvatar">M</div>
        <div class="composer-input-wrap">
          <input class="composer-handle-input" type="text" id="commentHandleInput" placeholder="@your_username" value="@maza_viewer" />
          <input class="composer-text-input" type="text" id="newCommentInput" placeholder="Comment..." />
        </div>
        <button class="composer-send-btn" id="postCommentBtn" type="button">Post</button>
      </div>
    </div>
  </div>

  <script>
    let posts = ${initialPostsJson};
    let currentIndex = 0;
    let panelUnlocked = false;
    let verifiedAdminPass = '';
    let activeSharePostId = null;
    let activeCommentPostId = null;
    let pickedVideoFile = null;
    let pickedVideoName = '';
    let fallbackNextTimer = null;

    const splashScreen = document.getElementById('splashScreen');
    const feedStage = document.getElementById('feedStage');
    const shareModal = document.getElementById('shareModal');
    const panelModal = document.getElementById('panelModal');
    const commentModal = document.getElementById('commentModal');
    const navHomeBtn = document.getElementById('navHomeBtn');
    const navReelsBtn = document.getElementById('navReelsBtn');
    const navPanelBtn = document.getElementById('navPanelBtn');

    function hideLoadingSplash() {
      if (splashScreen) {
        splashScreen.classList.add('done');
        splashScreen.style.display = 'none';
      }
    }

    function esc(str) {
      const div = document.createElement('div');
      div.textContent = str == null ? '' : String(str);
      return div.innerHTML;
    }

    function safeSrc(url) {
      const val = String(url || '').trim();
      if (
        val.startsWith('/videos/') ||
        val.startsWith('https://') ||
        val.startsWith('http://')
      ) {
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

    function mergePostsPreservingLocal(serverList) {
      const incoming = Array.isArray(serverList) ? serverList : [];
      const byId = new Map();
      for (const item of incoming) {
        if (item && item.id != null) {
          byId.set(String(item.id).trim(), item);
        }
      }
      for (const localItem of posts) {
        if (localItem && localItem.id != null) {
          const key = String(localItem.id).trim();
          if (!byId.has(key) && safeSrc(localItem.videoUrl)) {
            byId.set(key, localItem);
          }
        }
      }
      return Array.from(byId.values());
    }

    function setPauseIndicator(postId, paused) {
      const pill = document.getElementById('pause-pill-' + postId);
      if (pill) {
        if (paused) pill.classList.add('visible');
        else pill.classList.remove('visible');
      }
    }

    function enableSoundOnVideo(vid) {
      if (!vid) return;
      vid.muted = false;
      vid.defaultMuted = false;
      vid.volume = 1.0;
    }

    function playActiveVideo() {
      if (fallbackNextTimer) {
        clearTimeout(fallbackNextTimer);
        fallbackNextTimer = null;
      }

      const vids = feedStage.querySelectorAll('video');
      vids.forEach((v, i) => {
        const postItem = posts[i];
        const postId = postItem ? postItem.id : '';
        const desiredSrc = v.getAttribute('data-src') || '';
        if (i === currentIndex && desiredSrc) {
          if (v.getAttribute('src') !== desiredSrc) {
            v.setAttribute('src', desiredSrc);
            v.load();
          }
          enableSoundOnVideo(v);
          v.play().catch(() => {});
          setPauseIndicator(postId, false);
        } else {
          v.pause();
          if (postId) setPauseIndicator(postId, false);
        }
      });

      const currentPost = posts[currentIndex];
      if (currentPost && !safeSrc(currentPost.videoUrl) && posts.length > 1) {
        fallbackNextTimer = setTimeout(() => {
          goToSlide(currentIndex + 1);
        }, 6000);
      }
    }

    function toggleVideoPause(postId) {
      const vid = document.getElementById('vid-' + postId);
      if (!vid) return;
      const desiredSrc = vid.getAttribute('data-src') || '';
      if (desiredSrc && vid.getAttribute('src') !== desiredSrc) {
        vid.setAttribute('src', desiredSrc);
        vid.load();
      }
      enableSoundOnVideo(vid);
      if (vid.paused) {
        vid.play().catch(() => {});
        setPauseIndicator(postId, false);
      } else {
        vid.pause();
        setPauseIndicator(postId, true);
      }
    }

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
            '<div class="reel-slide" data-index="' + idx + '" data-post-id="' + esc(item.id) + '">' +
              (src
                ? '<video id="vid-' + esc(item.id) + '" data-post-id="' + esc(item.id) + '" data-src="' + src + '" playsinline preload="metadata"></video>'
                : '<div class="placeholder-scene" data-post-id="' + esc(item.id) + '"><div class="placeholder-box"><h3>' + esc(item.title) + '</h3><p>' + esc(item.caption || '') + '</p></div></div>') +
              '<div class="pause-pill" id="pause-pill-' + esc(item.id) + '">Paused</div>' +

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
          enableSoundOnVideo(vid);
          vid.addEventListener('timeupdate', () => {
            const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 23;
            tEl.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(dur);
          });
          vid.addEventListener('loadedmetadata', () => {
            const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 23;
            tEl.textContent = '00:00 / ' + fmtTime(dur);
          });
          vid.addEventListener('canplay', () => {
            if (idx === currentIndex) {
              enableSoundOnVideo(vid);
              if (!vid.paused) {
                vid.play().catch(() => {});
              }
            }
          });
          vid.addEventListener('ended', () => {
            if (idx === currentIndex && posts.length > 1) {
              goToSlide(currentIndex + 1);
            } else {
              vid.currentTime = 0;
              enableSoundOnVideo(vid);
              vid.play().catch(() => {});
            }
          });
        }
      });

      renderUploadedList();
      playActiveVideo();
    }

    async function syncPostsFromServer() {
      try {
        const res = await fetch('/api/posts', { cache: 'no-store' });
        const data = await res.json();
        if (res.ok && Array.isArray(data.posts)) {
          posts = mergePostsPreservingLocal(data.posts);
          renderSlides();
        }
      } catch (e) {}
      hideLoadingSplash();
    }

    function goToSlide(idx) {
      if (!posts.length) return;
      currentIndex = ((idx % posts.length) + posts.length) % posts.length;
      const slide = feedStage.querySelector('.reel-slide[data-index="' + currentIndex + '"]');
      if (slide) {
        slide.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      playActiveVideo();
    }

    feedStage.addEventListener('scroll', () => {
      const h = feedStage.clientHeight || 1;
      const idx = Math.round(feedStage.scrollTop / h);
      if (idx !== currentIndex && idx >= 0 && idx < posts.length) {
        currentIndex = idx;
        playActiveVideo();
      }
    });

    feedStage.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action][data-post-id]');
      if (btn) {
        const action = btn.getAttribute('data-action');
        const postId = btn.getAttribute('data-post-id');
        if (action === 'like') likePost(postId);
        if (action === 'comment') openComments(postId);
        if (action === 'share') openShareModal(postId);
        return;
      }

      const vid = e.target.closest('video[data-post-id]');
      if (vid) {
        toggleVideoPause(vid.getAttribute('data-post-id'));
        return;
      }

      const slide = e.target.closest('.reel-slide[data-post-id]');
      if (slide && !e.target.closest('.right-rail') && !e.target.closest('.bottom-meta')) {
        toggleVideoPause(slide.getAttribute('data-post-id'));
      }
    });

    document.body.addEventListener('pointerdown', () => {
      const activePost = posts[currentIndex];
      if (!activePost) return;
      const activeVid = document.getElementById('vid-' + activePost.id);
      if (activeVid) {
        enableSoundOnVideo(activeVid);
        if (activeVid.paused && !activeVid.classList.contains('user-paused')) {
          activeVid.play().catch(() => {});
        }
      }
    }, { passive: true });

    document.getElementById('uploadedVideosList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action="delete"][data-post-id]');
      if (!btn) return;
      deleteVideoItem(btn.getAttribute('data-post-id'), btn);
    });

    function openReelsFeed() {
      hideLoadingSplash();
      navReelsBtn.classList.add('active');
      navHomeBtn.classList.remove('active');
      navPanelBtn.classList.remove('active');
      playActiveVideo();
    }

    navHomeBtn.addEventListener('click', openReelsFeed);
    navReelsBtn.addEventListener('click', openReelsFeed);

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

    document.getElementById('galleryVideoInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) {
        pickedVideoFile = null;
        pickedVideoName = '';
        document.getElementById('pickedVideoText').textContent = 'No video selected';
        return;
      }

      pickedVideoFile = file;
      pickedVideoName = file.name;
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      document.getElementById('pickedVideoText').textContent = 'Selected: ' + file.name + ' (' + mb + ' MB) - Ready';
      document.getElementById('uploadStatusText').textContent = '';
    });

    function uploadBinaryFile(file, headersMap) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/video-upload', true);
        xhr.timeout = 240000;
        Object.keys(headersMap).forEach((k) => {
          xhr.setRequestHeader(k, headersMap[k]);
        });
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
            reject(new Error((data.error || 'Upload failed') + ' (HTTP ' + xhr.status + ')'));
          }
        };
        xhr.onerror = () => reject(new Error('Network error while uploading video.'));
        xhr.ontimeout = () => reject(new Error('Upload timed out.'));
        xhr.send(file);
      });
    }

    document.getElementById('uploadReelBtn').addEventListener('click', async () => {
      const creator = document.getElementById('creatorInput').value.trim() || 'mazaoriginals';
      const tag = document.getElementById('tagInput').value.trim() || 'Hindi Dubbed';
      const titleInputEl = document.getElementById('titleInput');
      const captionInputEl = document.getElementById('captionInput');
      const title = titleInputEl.value.trim() || pickedVideoName || 'New Reel';
      const caption = captionInputEl.value.trim();
      const statusEl = document.getElementById('uploadStatusText');
      const uploadBtn = document.getElementById('uploadReelBtn');

      if (!panelUnlocked || !verifiedAdminPass) {
        statusEl.textContent = 'Unlock panel first.';
        return;
      }

      if (!pickedVideoFile && !titleInputEl.value.trim() && !caption) {
        statusEl.textContent = 'Select a video first.';
        return;
      }

      uploadBtn.disabled = true;
      statusEl.textContent = 'Uploading video...';

      try {
        if (pickedVideoFile) {
          const data = await uploadBinaryFile(pickedVideoFile, {
            'Content-Type': pickedVideoFile.type || 'video/mp4',
            'x-panel-pass': verifiedAdminPass,
            'x-creator': encodeURIComponent(creator),
            'x-tag': encodeURIComponent(tag),
            'x-file-name': encodeURIComponent(pickedVideoFile.name || 'reel.mp4'),
            'x-title': encodeURIComponent(title),
            'x-caption': encodeURIComponent(caption)
          });

          if (Array.isArray(data.posts)) {
            posts = data.posts;
          } else if (data.post) {
            posts.unshift(data.post);
          }
        } else {
          const res = await fetch('/api/posts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-panel-pass': verifiedAdminPass
            },
            body: JSON.stringify({
              creator,
              tag,
              title,
              caption,
              videoUrl: ''
            })
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Upload failed');
          }
          if (Array.isArray(data.posts)) {
            posts = data.posts;
          } else if (data.post) {
            posts.unshift(data.post);
          }
        }

        pickedVideoFile = null;
        pickedVideoName = '';
        currentIndex = 0;
        document.getElementById('galleryVideoInput').value = '';
        titleInputEl.value = '';
        captionInputEl.value = '';
        document.getElementById('pickedVideoText').textContent = 'No video selected';
        statusEl.textContent = 'Uploaded & saved!';
        renderSlides();
        feedStage.scrollTop = 0;
        panelModal.classList.remove('open');
        openReelsFeed();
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
        if (res.ok && data && typeof data.likes === 'number' && target) {
          target.likes = data.likes;
          const countEl = document.getElementById('like-count-' + target.id);
          if (countEl) countEl.textContent = String(target.likes);
        }
      } catch (e) {}
    }

    function avatarLetter(handle) {
      const clean = String(handle || '@maza_viewer').replace(/^@+/, '').trim();
      return (clean[0] || 'M').toUpperCase();
    }

    function renderCommentsSheet(post) {
      const list = Array.isArray(post && post.comments) ? post.comments : [];
      const countSpan = document.getElementById('commentsSheetCount');
      if (countSpan) countSpan.textContent = String(list.length);

      const container = document.getElementById('commentsContainer');
      if (!container) return;

      if (!list.length) {
        container.innerHTML = '<div class="comment-box">No comments yet. Write the first comment below.</div>';
        return;
      }

      container.innerHTML = list
        .map((c) => {
          const handle = c.handle || '@maza_viewer';
          const initial = avatarLetter(handle);
          const cLikes = Number(c.likes || 0);
          return (
            '<div class="comment-profile-row">' +
              '<div class="comment-avatar-badge">' + esc(initial) + '</div>' +
              '<div class="comment-profile-body">' +
                '<div class="comment-profile-handle">' + esc(handle) + '</div>' +
                '<div class="comment-profile-text">' + esc(c.text) + '</div>' +
                '<div class="comment-profile-actions">' +
                  '<button class="comment-like-btn" type="button" data-comment-like="' + esc(c.id || '') + '">👍 <span>' + cLikes + '</span></button>' +
                '</div>' +
              '</div>' +
            '</div>'
          );
        })
        .join('');
    }

    function openComments(id) {
      const post = getPostById(id);
      activeCommentPostId = post ? post.id : id;
      renderCommentsSheet(post);
      commentModal.classList.add('open');
    }

    document.getElementById('commentHandleInput').addEventListener('input', (e) => {
      const av = document.getElementById('composerAvatar');
      if (av) av.textContent = avatarLetter(e.target.value);
    });

    document.getElementById('commentsContainer').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-comment-like]');
      if (!btn || !activeCommentPostId) return;
      const commentId = btn.getAttribute('data-comment-like');
      const post = getPostById(activeCommentPostId);
      if (post && Array.isArray(post.comments)) {
        const found = post.comments.find((c) => String(c.id) === String(commentId));
        if (found) found.likes = Number(found.likes || 0) + 1;
        renderCommentsSheet(post);
      }
      try {
        await fetch(
          '/api/posts/' + encodeURIComponent(String(activeCommentPostId)) + '/comment/' + encodeURIComponent(String(commentId)) + '/like',
          { method: 'POST' }
        );
      } catch (err) {}
    });

    commentModal.addEventListener('click', (e) => {
      if (e.target === commentModal) {
        commentModal.classList.remove('open');
      }
    });

    document.getElementById('closeCommentModalBtn').addEventListener('click', () => {
      commentModal.classList.remove('open');
    });

    async function submitNewComment() {
      const input = document.getElementById('newCommentInput');
      const handleInput = document.getElementById('commentHandleInput');
      const text = input.value.trim();
      const handleRaw = (handleInput && handleInput.value.trim()) || '@maza_viewer';
      const handle = handleRaw.startsWith('@') ? handleRaw : '@' + handleRaw;
      if (!text || !activeCommentPostId) return;

      const post = getPostById(activeCommentPostId);
      if (post) {
        post.comments = Array.isArray(post.comments) ? post.comments : [];
        post.comments.push({
          id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
          handle,
          text,
          likes: 0
        });
        input.value = '';
        renderCommentsSheet(post);
        const countEl = document.getElementById('comment-count-' + post.id);
        if (countEl) countEl.textContent = String(post.comments.length);
      }

      try {
        await fetch('/api/posts/' + encodeURIComponent(String(activeCommentPostId)) + '/comment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, handle })
        });
      } catch (e) {}
    }

    document.getElementById('postCommentBtn').addEventListener('click', submitNewComment);
    document.getElementById('newCommentInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitNewComment();
      }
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

      posts = posts.filter((item) => String(item.id).trim() !== String(postId).trim());
      if (currentIndex >= posts.length) {
        currentIndex = Math.max(0, posts.length - 1);
      }
      renderSlides();
      feedStage.scrollTop = currentIndex * (feedStage.clientHeight || 1);
      if (authStatus) authStatus.textContent = 'Video deleted.';

      try {
        await fetch('/api/posts/' + encodeURIComponent(String(postId)), {
          method: 'DELETE',
          headers: { 'x-panel-pass': verifiedAdminPass }
        });
      } catch (e) {}
    }

    renderSlides();
    hideLoadingSplash();
    syncPostsFromServer();
  </script>
</body>
</html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('Maza App server running on port ' + PORT);
});
