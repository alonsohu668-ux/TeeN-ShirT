const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const sharp = require('sharp');
const fs = require('fs');

const app = express();
const PORT = 8899;

// ── Paths ──────────────────────────────────────────────────────────────
const SITE_DIR = __dirname;
const PUBLIC_DIR = path.join(SITE_DIR, 'public');
const IMAGES_DIR = path.join(SITE_DIR, 'images');
const UPLOADS_DIR = path.join(SITE_DIR, 'uploads');
const GENERATED_DIR = path.join(SITE_DIR, 'generated');
const I18N_PATH = path.join(SITE_DIR, 'i18n.js');
const GEN_SCRIPT = '/workspace/projects/extensions/coze-openclaw-plugin/skills/coze-image-gen/scripts/gen.mjs';

// Ensure directories exist
[UPLOADS_DIR, GENERATED_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ── Middleware ──────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// Static file serving
app.use(express.static(PUBLIC_DIR));
app.use('/images', express.static(IMAGES_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/generated', express.static(GENERATED_DIR));

// ── Multer config ──────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, name);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|bmp/;
    const extOk = allowed.test(path.extname(file.originalname).toLowerCase().replace('.', ''));
    const mimeOk = allowed.test(file.mimetype.split('/')[1]);
    cb(null, extOk || mimeOk);
  },
});

// ── Product data ───────────────────────────────────────────────────────
const PRODUCT_NAMES = [
  '懒蛙咖啡', '肌肉企鹅', '弹吉他恐龙', '吃披萨树懒', '愤怒牛油果',
  '忍者猫', '毕业猫头鹰', '骑自行车老虎', '土豆点赞', '吃拉面幽灵',
  '武士柯基', '墨镜太阳', '击掌螃蟹', '做饭机器人', '看书狐狸',
  '抛接章鱼', '瑜伽熊猫', '皇冠公鸡', '逃跑寿司', '飞天鲸鱼',
  '惊恐香蕉', '小火龙', '马拉松咖啡杯', '上班猫', '跳舞蘑菇',
  '西装鲨鱼', '滑冰企鹅', '肌肉汉堡', '秋天狐狸', '乌云',
  '猫咪宇航员', '震惊小鸡', '冲浪西瓜', '泡澡熊', '逃跑披萨',
  '浣熊棉花糖', '萌虎', '吃奶酪月亮', '仙人掌拥抱',
  '溜冰乌龟',
];

// Seed-based random so products are stable across restarts
function seededRandom(seed) {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function buildProducts() {
  return Array.from({ length: 40 }, (_, i) => {
    const n = i + 1;
    const r = seededRandom(n);
    const r2 = seededRandom(n + 100);
    return {
      id: n,
      name: PRODUCT_NAMES[i],
      price: parseFloat((19.99 + r * 15).toFixed(2)),
      image: `/images/tshirt_${n}.jpg`,
      stock: r2 > 0.3,
    };
  });
}

// ── i18n cache ─────────────────────────────────────────────────────────
let i18nCache = null;
function loadI18n() {
  if (i18nCache) return i18nCache;
  try {
    // i18n.js should export module.exports = { zh: {...}, en: {...} }
    delete require.cache[require.resolve(I18N_PATH)];
    i18nCache = require(I18N_PATH).translations || require(I18N_PATH);
  } catch {
    i18nCache = {};
  }
  return i18nCache;
}

// ── Watermark helper ───────────────────────────────────────────────────
async function addWatermark(inputPath) {
  const outName = `gen_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.png`;
  const outPath = path.join(GENERATED_DIR, outName);

  const image = sharp(inputPath);
  const meta = await image.metadata();

  const svgWatermark = Buffer.from(
    `<svg width="${meta.width}" height="${meta.height}">
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central"
            font-family="Arial, sans-serif" font-size="48" font-weight="bold"
            fill="rgba(255,255,255,0.15)" transform="rotate(-25,${meta.width / 2},${meta.height / 2})">
        TeeN-ShirT
      </text>
    </svg>`
  );

  await image
    .composite([{ input: svgWatermark, blend: 'over' }])
    .png()
    .toFile(outPath);

  return `/generated/${outName}`;
}

// ── API Routes ─────────────────────────────────────────────────────────

// GET /api/products
app.get('/api/products', (req, res) => {
  try {
    res.json({ products: buildProducts() });
  } catch (err) {
    console.error('[GET /api/products]', err);
    res.status(500).json({ error: 'Failed to load products' });
  }
});

// POST /api/upload
app.post('/api/upload', upload.single('image'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const fileId = req.file.filename.replace(/\.[^.]+$/, '');
    const serverPath = `/uploads/${req.file.filename}`;
    res.json({ fileId, path: serverPath });
  } catch (err) {
    console.error('[POST /api/upload]', err);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// POST /api/generate
app.post('/api/generate', async (req, res) => {
  try {
    const { style, imageRef } = req.body;

    if (!style) {
      return res.status(400).json({ error: 'Missing "style" field' });
    }

    const prompt = `Anime style portrait in ${style} art style, preserve background details, vibrant colors, clean line art, high quality anime illustration`;

    let generatedImageUrl = null;
    let seed = null;
    let isMock = false;

    // Try the real Coze CLI
    try {
      const args = [
        'node', GEN_SCRIPT,
        '--prompt', JSON.stringify(prompt),
        '--response-format', 'url',
      ];
      if (imageRef) {
        args.push('--image', JSON.stringify(imageRef));
      }
      const cmd = args.join(' ');
      console.log(`[generate] Running CLI: ${cmd}`);
      const output = execSync(cmd, {
        timeout: 60_000,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      }).trim();

      // Parse first URL from output
      const urlMatch = output.match(/https?:\/\/\S+/);
      if (urlMatch) {
        generatedImageUrl = urlMatch[0];
        seed = crypto.randomBytes(4).toString('hex');
      }
    } catch (cliErr) {
      console.warn('[generate] CLI failed, returning mock response:', cliErr.message);
      isMock = true;
    }

    // Fallback: generate a placeholder image locally if CLI failed
    if (!generatedImageUrl) {
      isMock = true;
      const placeholderPath = path.join(GENERATED_DIR, `placeholder_${Date.now()}.png`);
      await sharp({
        create: {
          width: 512,
          height: 512,
          channels: 3,
          background: { r: 40, g: 40, b: 50 },
        },
      })
        .png()
        .toFile(placeholderPath);
      generatedImageUrl = `/generated/${path.basename(placeholderPath)}`;
      seed = crypto.randomBytes(4).toString('hex');
    }

    // Add watermark
    let watermarkedPath;
    if (generatedImageUrl.startsWith('/')) {
      const localFile = path.join(SITE_DIR, generatedImageUrl);
      if (fs.existsSync(localFile)) {
        watermarkedPath = await addWatermark(localFile);
      } else {
        watermarkedPath = generatedImageUrl;
      }
    } else {
      // Remote URL — download first
      try {
        const http = generatedImageUrl.startsWith('https') ? require('https') : require('http');
        const tmpPath = path.join(GENERATED_DIR, `tmp_${Date.now()}.png`);
        await new Promise((resolve, reject) => {
          http.get(generatedImageUrl, (stream) => {
            const write = fs.createWriteStream(tmpPath);
            stream.pipe(write).on('finish', resolve).on('error', reject);
          }).on('error', reject);
        });
        watermarkedPath = await addWatermark(tmpPath);
        // Clean up temp
        try { fs.unlinkSync(tmpPath); } catch {}
      } catch (dlErr) {
        console.warn('[generate] Could not download for watermark:', dlErr.message);
        watermarkedPath = generatedImageUrl;
      }
    }

    res.json({
      imageUrl: watermarkedPath,
      originalUrl: generatedImageUrl,
      seed,
      mock: isMock,
    });
  } catch (err) {
    console.error('[POST /api/generate]', err);
    res.status(500).json({ error: 'Generation failed', detail: err.message });
  }
});

// POST /api/cart (mock)
app.post('/api/cart', (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required' });
    }
    res.json({ success: true, message: 'Cart updated' });
  } catch (err) {
    console.error('[POST /api/cart]', err);
    res.status(500).json({ error: 'Cart operation failed' });
  }
});

// POST /api/checkout (mock)
app.post('/api/checkout', (req, res) => {
  try {
    const { shipping, payment, items } = req.body;
    const orderId = 'TN-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    res.json({ orderId, status: 'success', message: 'Order placed successfully' });
  } catch (err) {
    console.error('[POST /api/checkout]', err);
    res.status(500).json({ error: 'Checkout failed' });
  }
});

// GET /api/lang/:code
app.get('/api/lang/:code', (req, res) => {
  try {
    const { code } = req.params;
    const i18n = loadI18n();
    if (i18n[code]) {
      res.json(i18n[code]);
    } else {
      res.status(404).json({ error: `Language "${code}" not found` });
    }
  } catch (err) {
    console.error('[GET /api/lang/:code]', err);
    res.status(500).json({ error: 'Failed to load translations' });
  }
});

// ── Global error handler ───────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('[Unhandled error]', err);
  // Handle multer errors
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start server ───────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🛍️  TeeN-ShirT server running at http://localhost:${PORT}`);
  console.log(`   Static:  ${PUBLIC_DIR}`);
  console.log(`   Images:  ${IMAGES_DIR}`);
  console.log(`   Uploads: ${UPLOADS_DIR}`);
});
