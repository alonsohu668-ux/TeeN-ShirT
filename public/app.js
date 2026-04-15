/* ============================================================
   TeeN-ShirT — Complete SPA Frontend (vanilla ES6+)
   ============================================================ */

(() => {
  'use strict';

  // ──────────────────────────────────────────────
  // i18n
  // ──────────────────────────────────────────────
  const SUPPORTED_LANGS = [
    { code: 'en', flag: '🇬🇧', label: 'English' },
    { code: 'es', flag: '🇪🇸', label: 'Español' },
    { code: 'fr', flag: '🇫🇷', label: 'Français' },
    { code: 'de', flag: '🇩🇪', label: 'Deutsch' },
    { code: 'pt', flag: '🇵🇹', label: 'Português' },
    { code: 'it', flag: '🇮🇹', label: 'Italiano' },
    { code: 'ja', flag: '🇯🇵', label: '日本語' },
  ];

  let translations = {};
  let currentLang = localStorage.getItem('tns_lang') || 'en';

  const t = (key) => {
    const lang = translations[currentLang];
    if (!lang) return key;
    // Support dot notation: "customize.upload_title" -> lang["customize.upload_title"] || lang["upload_title"]
    if (lang[key] !== undefined) return lang[key];
    const parts = key.split('.');
    // Try nested access first
    let val = lang;
    for (const p of parts) {
      if (val && typeof val === 'object' && val[p] !== undefined) val = val[p];
      else { val = undefined; break; }
    }
    if (val !== undefined) return val;
    // Fallback: try the last segment as flat key
    const flatKey = parts[parts.length - 1];
    if (lang[flatKey] !== undefined) return lang[flatKey];
    // Try style keys: "style.naruto" -> look for "style_naruto"
    const underscoreKey = key.replace(/\./g, '_');
    if (lang[underscoreKey] !== undefined) return lang[underscoreKey];
    return key;
  };

  const applyLang = async (lang) => {
    currentLang = lang;
    localStorage.setItem('tns_lang', lang);
    if (!translations[lang]) {
      try {
        const res = await fetch(`/api/lang/${lang}`);
        if (res.ok) translations[lang] = await res.json();
      } catch { /* offline / fallback */ }
    }
    renderAll();
    updateNavActive();
    document.querySelectorAll('.lang-option').forEach(el => {
      el.classList.toggle('active', el.dataset.lang === lang);
    });
    const cur = SUPPORTED_LANGS.find(l => l.code === lang);
    const flagEl = document.querySelector('.lang-flag');
    const labelEl = document.querySelector('.lang-label');
    if (flagEl) flagEl.textContent = cur ? cur.flag : '🌐';
    if (labelEl) labelEl.textContent = cur ? cur.code.toUpperCase() : '';
  };

  // ──────────────────────────────────────────────
  // Cart (localStorage)
  // ──────────────────────────────────────────────
  const CART_KEY = 'tns_cart';

  const getCart = () => {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
    catch { return []; }
  };

  const saveCart = (cart) => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartBadge();
  };

  const addToCart = (item) => {
    const cart = getCart();
    const existing = cart.find(c => c.id === item.id && c.size === item.size);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({ ...item, qty: 1 });
    }
    saveCart(cart);
    toast(t('cart.added'), 'success');
  };

  const removeFromCart = (id, size) => {
    saveCart(getCart().filter(c => !(c.id === id && c.size === size)));
    renderCart();
  };

  const updateQty = (id, size, qty) => {
    const cart = getCart();
    const item = cart.find(c => c.id === id && c.size === size);
    if (item) {
      item.qty = Math.max(1, qty);
      saveCart(cart);
      renderCart();
    }
  };

  const clearCart = () => saveCart([]);

  const updateCartBadge = () => {
    const badge = document.querySelector('.cart-badge');
    if (badge) {
      const count = getCart().reduce((s, c) => s + c.qty, 0);
      badge.textContent = count > 0 ? count : '';
    }
  };

  // ──────────────────────────────────────────────
  // Toast
  // ──────────────────────────────────────────────
  let toastContainer = null;

  const toast = (message, type = 'info') => {
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.className = 'toast-container';
      document.body.appendChild(toastContainer);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const icons = { success: '✓', error: '✕', info: 'ℹ' };
    el.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.animation = 'toast-out .3s ease forwards';
      el.addEventListener('animationend', () => el.remove());
    }, 3000);
  };

  // ──────────────────────────────────────────────
  // State
  // ──────────────────────────────────────────────
  let currentPage = null;
  let uploadedFile = null;       // { fileId, path, dataUrl }
  let selectedStyle = 'naruto';
  let generatedVariations = [];  // [{ imageUrl, seed }]
  let selectedVariationIdx = -1;
  let refreshesLeft = 5;
  let isGenerating = false;
  let currentStep = 1;
  let products = [];
  let shopSort = 'newest';
  let paymentMethod = 'card';

  const ANIME_STYLES = [
    { key: 'naruto', icon: '🍥', label: 'Naruto' },
    { key: 'onepiece', icon: '🏴‍☠️', label: 'One Piece' },
    { key: 'demonslayer', icon: '⚔️', label: 'Demon Slayer' },
    { key: 'dragonball', icon: '🐉', label: 'Dragon Ball' },
    { key: 'conan', icon: '🔍', label: 'Detective Conan' },
    { key: 'jujutsu', icon: '👁️', label: 'Jujutsu Kaisen' },
    { key: 'chainsaw', icon: '🪚', label: 'Chainsaw Man' },
    { key: 'aot', icon: '⚔️', label: 'Attack on Titan' },
    { key: 'spyfamily', icon: '🕵️', label: 'Spy × Family' },
    { key: 'bocchi', icon: '🎸', label: 'Bocchi the Rock!' },
  ];

  // ──────────────────────────────────────────────
  // Router
  // ──────────────────────────────────────────────
  const routes = {
    '/': 'customize',
    '/customize': 'customize',
    '/shop': 'shop',
    '/cart': 'cart',
    '/checkout': 'checkout',
    '/order-success': 'order-success',
  };

  const navigateTo = (hash) => {
    window.location.hash = hash;
  };

  const handleRoute = () => {
    const hash = (window.location.hash || '#/').replace('#', '') || '/';
    const page = routes[hash] || 'customize';
    if (page !== currentPage) {
      const old = document.querySelector(`.page.active`);
      if (old) {
        old.classList.remove('visible');
        setTimeout(() => {
          old.classList.remove('active');
          showPage(page);
        }, 150);
      } else {
        showPage(page);
      }
    }
    updateNavActive();
  };

  const showPage = (page) => {
    currentPage = page;
    const el = document.getElementById(`page-${page}`);
    if (!el) return;
    el.classList.add('active');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => el.classList.add('visible'));
    });
    renderPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const updateNavActive = () => {
    document.querySelectorAll('.nav-links a[data-route]').forEach(a => {
      const route = a.dataset.route;
      const isActive = (currentPage === 'customize' && (route === '/' || route === '/customize'))
        || (currentPage === route.replace('/', ''));
      a.classList.toggle('active', isActive);
    });
  };

  // ──────────────────────────────────────────────
  // API helpers
  // ──────────────────────────────────────────────
  const apiUpload = async (file) => {
    const fd = new FormData();
    fd.append('photo', file);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    if (!res.ok) throw new Error('Upload failed');
    return res.json();
  };

  const apiGenerate = async (fileId, style, imageRef = null) => {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, style, imageRef }),
    });
    if (!res.ok) throw new Error('Generation failed');
    return res.json();
  };

  const apiGetProducts = async () => {
    try {
      const res = await fetch('/api/products');
      if (res.ok) {
        const data = await res.json();
        // API may return { products: [...] } or plain array
        return Array.isArray(data) ? data : (data.products || []);
      }
    } catch {}
    // Fallback demo products
    return generateDemoProducts();
  };

  const apiPlaceOrder = async (order) => {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });
    if (!res.ok) throw new Error('Order failed');
    return res.json();
  };

  const generateDemoProducts = () => {
    const names = [
      'Naruto Sage Mode Tee', 'Luffy Gear 5 Premium', 'Tanjiro Nichirin Blade',
      'Goku Ultra Instinct', 'Conan Detective Badge', 'Gojo Infinity Tee',
      'Denji Chainsaw Logo', 'Eren Titan Shift', 'Anya Spy Family', 'Bocchi Rock Star',
      'Akatsuki Cloud Hoodie', 'Straw Hat Crew Tee', 'Hashira Pillars Edition',
      'Vegeta Prince Pride', 'KID Phantom Thief', 'Sukuna Finger Tee',
      'Power Blood Fiend', 'Levi Ackerman Elite', 'Bond Forger Agent', 'Kessoku Band Logo',
    ];
    const prices = [29.99, 34.99, 32.99, 27.99, 31.99, 35.99, 28.99, 33.99, 30.99, 26.99, 39.99, 34.99, 37.99, 29.99, 32.99, 31.99, 28.99, 33.99, 30.99, 27.99];
    return names.map((name, i) => ({
      id: `prod-${i + 1}`,
      name,
      price: prices[i],
      image: `/images/tshirt_${(i % 12) + 1}.jpg`,
      stock: Math.floor(Math.random() * 50) + 1,
    }));
  };

  // ──────────────────────────────────────────────
  // Upload & Generate Logic
  // ──────────────────────────────────────────────
  const handleFileUpload = async (file) => {
    if (!file || !file.type.startsWith('image/')) {
      toast(t('customize.invalid_file'), 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast(t('customize.file_too_large'), 'error');
      return;
    }
    try {
      toast(t('customize.uploading'), 'info');
      const data = await apiUpload(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        uploadedFile = { ...data, dataUrl: e.target.result };
        renderUploadPanel();
        updateStep();
        tryAutoGenerate();
      };
      reader.readAsDataURL(file);
    } catch (err) {
      toast(t('customize.upload_error'), 'error');
    }
  };

  const tryAutoGenerate = () => {
    if (uploadedFile && selectedStyle && !isGenerating) {
      generateImage();
    }
  };

  const generateImage = async (useSeed = null) => {
    if (!uploadedFile || isGenerating) return;
    isGenerating = true;
    renderResultPanel();
    try {
      const payload = {
        fileId: uploadedFile.fileId,
        style: selectedStyle,
      };
      if (useSeed) payload.imageRef = useSeed;
      const data = await apiGenerate(payload.fileId, payload.style, payload.imageRef);
      generatedVariations.unshift({ imageUrl: data.imageUrl, seed: data.seed });
      if (generatedVariations.length > 5) generatedVariations.pop();
      selectedVariationIdx = 0;
      refreshesLeft = Math.max(0, refreshesLeft - 1);
      renderResultPanel();
      renderVariations();
      updateStep();
      toast(t('customize.generated'), 'success');
    } catch (err) {
      toast(t('customize.generate_error'), 'error');
    } finally {
      isGenerating = false;
    }
  };

  const handleRefresh = () => {
    if (refreshesLeft <= 0 || isGenerating || !uploadedFile) return;
    generateImage();
  };

  const updateStep = () => {
    if (!uploadedFile) currentStep = 1;
    else if (!generatedVariations.length) currentStep = 2;
    else if (selectedVariationIdx < 0) currentStep = 2;
    else currentStep = 4;
    renderSteps();
  };

  // ──────────────────────────────────────────────
  // Render Functions
  // ──────────────────────────────────────────────
  const renderAll = () => {
    renderNav();
    renderSteps();
    renderUploadPanel();
    renderResultPanel();
    renderStyleSelector();
    renderVariations();
    renderNextStep();
    updateCartBadge();
    if (currentPage === 'shop') renderShop();
    if (currentPage === 'cart') renderCart();
    if (currentPage === 'checkout') renderCheckout();
    if (currentPage === 'order-success') renderOrderSuccess();
  };

  const renderPage = (page) => {
    switch (page) {
      case 'customize':
        renderSteps(); renderUploadPanel(); renderResultPanel();
        renderStyleSelector(); renderVariations(); renderNextStep();
        break;
      case 'shop': loadProducts(); break;
      case 'cart': renderCart(); break;
      case 'checkout': renderCheckout(); break;
      case 'order-success': renderOrderSuccess(); break;
    }
    updateCartBadge();
  };

  // -- Nav --
  const renderNav = () => {
    // Nav is in HTML, we just update text via data-i18n
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      el.textContent = t(key);
    });
  };

  // -- Step indicator --
  const renderSteps = () => {
    const container = document.getElementById('steps');
    if (!container) return;
    const steps = [
      { num: 1, label: t('steps.upload'), done: !!uploadedFile },
      { num: 2, label: t('steps.style'), done: generatedVariations.length > 0 },
      { num: 3, label: t('steps.select'), done: selectedVariationIdx >= 0 },
      { num: 4, label: t('steps.order'), done: false },
    ];
    let html = '';
    steps.forEach((s, i) => {
      const cls = s.num < currentStep ? 'completed' : s.num === currentStep ? 'active' : '';
      html += `<div class="step ${cls}">
        <div class="step-number">${s.num < currentStep ? '✓' : s.num}</div>
        <span class="step-label">${s.label}</span>
      </div>`;
      if (i < steps.length - 1) {
        html += `<div class="step-line ${s.num < currentStep ? 'completed' : ''}"></div>`;
      }
    });
    container.innerHTML = html;
  };

  // -- Upload Panel --
  const renderUploadPanel = () => {
    const container = document.getElementById('upload-panel');
    if (!container) return;
    container.innerHTML = `
      <div class="panel-title">${t('customize.upload_title')}</div>
      <div class="panel-subtitle">${t('customize.upload_subtitle')}</div>
      ${uploadedFile ? `
        <div class="upload-preview">
          <img src="${uploadedFile.dataUrl}" alt="Uploaded photo" />
          <button class="upload-remove" onclick="window._tns.removeUpload()" title="Remove">✕</button>
        </div>
      ` : `
        <div class="dropzone" id="dropzone">
          <div class="dropzone-icon">📤</div>
          <div class="dropzone-text">${t('customize.drop_text')}</div>
          <div class="dropzone-btn">📁 ${t('customize.choose_photo')}</div>
          <input type="file" id="file-input" accept="image/*" style="display:none" />
        </div>
      `}
    `;
    bindDropzone();
  };

  const bindDropzone = () => {
    const dz = document.getElementById('dropzone');
    const fi = document.getElementById('file-input');
    if (!dz || !fi) return;

    dz.addEventListener('click', () => fi.click());
    fi.addEventListener('change', (e) => {
      if (e.target.files[0]) handleFileUpload(e.target.files[0]);
    });

    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag-over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('drag-over');
      if (e.dataTransfer.files[0]) handleFileUpload(e.dataTransfer.files[0]);
    });
  };

  // -- Result Panel --
  const renderResultPanel = () => {
    const container = document.getElementById('result-panel');
    if (!container) return;
    const currentImg = selectedVariationIdx >= 0 && generatedVariations[selectedVariationIdx]
      ? generatedVariations[selectedVariationIdx].imageUrl
      : generatedVariations[0]?.imageUrl || null;

    container.innerHTML = `
      <div class="panel-title">${t('customize.result_title')}</div>
      <div class="panel-subtitle">${t('customize.result_subtitle')}</div>
      <div class="result-area">
        ${isGenerating ? `
          <div class="spinner"></div>
        ` : currentImg ? `
          <div class="result-image">
            <img src="${currentImg}" alt="Anime style result" />
            <div class="watermark-overlay">
              <span class="watermark-text">TeeN-ShirT</span>
            </div>
          </div>
          <button class="refresh-btn" ${refreshesLeft <= 0 ? 'disabled' : ''} onclick="window._tns.refresh()" title="${t('customize.refresh')}">
            🔄
          </button>
          <div class="refresh-count">${t('customize.refreshes_left').replace('{n}', refreshesLeft)}</div>
        ` : `
          <div class="result-placeholder">
            <div class="result-placeholder-icon">🎨</div>
            <p>${t('customize.result_placeholder')}</p>
          </div>
        `}
      </div>
    `;
  };

  // -- Style selector --
  const renderStyleSelector = () => {
    const container = document.getElementById('style-selector');
    if (!container) return;
    container.innerHTML = `
      <div class="style-selector-title">${t('customize.select_style')}</div>
      <div class="style-row">
        ${ANIME_STYLES.map(s => `
          <button class="style-btn ${selectedStyle === s.key ? 'active' : ''}"
                  data-style="${s.key}"
                  onclick="window._tns.selectStyle('${s.key}')">
            <span class="style-btn-icon">${s.icon}</span>
            <span>${t(`style.${s.key}`)}</span>
          </button>
        `).join('')}
      </div>
    `;
  };

  // -- Variations --
  const renderVariations = () => {
    const container = document.getElementById('variations-section');
    if (!container) return;
    if (generatedVariations.length === 0) {
      container.innerHTML = `
        <div class="variations-title">${t('customize.variations')}</div>
        <div class="variations-empty">${t('customize.no_variations')}</div>
      `;
      return;
    }
    container.innerHTML = `
      <div class="variations-title">${t('customize.variations')}</div>
      <div class="variations-strip">
        ${generatedVariations.map((v, i) => `
          <div class="variation-card ${selectedVariationIdx === i ? 'selected' : ''}"
               onclick="window._tns.selectVariation(${i})">
            <img src="${v.imageUrl}" alt="Variation ${i + 1}" />
            <div class="variation-overlay">
              <button class="variation-select-btn">${t('customize.select_this')}</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  };

  // -- Next step --
  const renderNextStep = () => {
    const container = document.getElementById('next-step');
    if (!container) return;
    const enabled = selectedVariationIdx >= 0 && generatedVariations.length > 0;
    container.innerHTML = `
      <button class="next-step-btn ${enabled ? 'enabled' : ''}"
              ${enabled ? 'onclick="window._tns.goToCheckout()"' : 'disabled'}>
        ${t('customize.next_step')} <span class="arrow">→</span>
      </button>
    `;
  };

  // -- Shop --
  const loadProducts = async () => {
    const grid = document.getElementById('products-grid');
    if (!grid) return;
    grid.innerHTML = Array(8).fill('').map(() => `
      <div class="product-card">
        <div class="product-image shimmer"></div>
        <div class="product-info">
          <div class="shimmer" style="height:16px;width:80%;margin-bottom:8px;border-radius:4px"></div>
          <div class="shimmer" style="height:20px;width:40%;margin-bottom:12px;border-radius:4px"></div>
          <div class="shimmer" style="height:32px;width:100%;border-radius:6px"></div>
        </div>
      </div>
    `).join('');

    if (products.length === 0) {
      products = await apiGetProducts();
    }
    renderShop();
  };

  const renderShop = () => {
    const grid = document.getElementById('products-grid');
    if (!grid) return;

    let sorted = [...products];
    if (shopSort === 'price_asc') sorted.sort((a, b) => a.price - b.price);
    else if (shopSort === 'price_desc') sorted.sort((a, b) => b.price - a.price);
    else if (shopSort === 'newest') sorted.reverse();

    if (sorted.length === 0) {
      grid.innerHTML = `
        <div class="shop-empty">
          <div class="shop-empty-icon">👕</div>
          <p>${t('shop.empty')}</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = sorted.map(p => `
      <div class="product-card slide-up">
        <div class="product-image">
          <img src="${p.image}" alt="${p.name}" loading="lazy" onerror="this.style.display='none'" />
          ${p.stock <= 5 ? `<span class="product-stock badge ${p.stock <= 0 ? 'badge-danger' : 'badge-warning'}">${p.stock <= 0 ? t('shop.out_of_stock') : t('shop.low_stock').replace('{n}', p.stock)}</span>` : ''}
        </div>
        <div class="product-info">
          <div class="product-name" title="${p.name}">${p.name}</div>
          <div class="product-price"><span class="currency">€</span>${p.price.toFixed(2)}</div>
          <div class="product-bottom">
            <select class="size-select" id="size-${p.id}" onchange="window._tns.addToCart('${p.id}')">
              <option value="S">S</option>
              <option value="M" selected>M</option>
              <option value="L">L</option>
              <option value="XL">XL</option>
              <option value="XXL">XXL</option>
            </select>
            <button class="add-cart-btn" onclick="window._tns.addToCart('${p.id}')">${t('shop.add_to_cart')}</button>
          </div>
        </div>
      </div>
    `).join('');

    // Update title text
    const title = document.getElementById('shop-title');
    if (title) title.textContent = t('shop.title');

    // Update sort
    const sortEl = document.getElementById('shop-sort');
    if (sortEl) {
      sortEl.innerHTML = `
        <option value="newest" ${shopSort === 'newest' ? 'selected' : ''}>${t('shop.sort_newest')}</option>
        <option value="price_asc" ${shopSort === 'price_asc' ? 'selected' : ''}>${t('shop.sort_price_asc')}</option>
        <option value="price_desc" ${shopSort === 'price_desc' ? 'selected' : ''}>${t('shop.sort_price_desc')}</option>
      `;
    }
  };

  // -- Cart --
  const renderCart = () => {
    const container = document.getElementById('cart-content');
    if (!container) return;
    const cart = getCart();

    if (cart.length === 0) {
      container.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon">🛒</div>
          <p>${t('cart.empty')}</p>
          <button class="btn btn-primary" onclick="navigateTo('#/shop')">${t('cart.go_shop')}</button>
        </div>
      `;
      return;
    }

    const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
    const shipping = subtotal >= 50 ? 0 : 4.99;
    const total = subtotal + shipping;

    container.innerHTML = `
      <div class="cart-layout">
        <div class="cart-items">
          ${cart.map(item => `
            <div class="cart-item">
              <div class="cart-item-image">
                <img src="${item.image}" alt="${item.name}" onerror="this.style.display='none'" />
              </div>
              <div class="cart-item-info">
                <div class="cart-item-name">${item.name}</div>
                <div class="cart-item-size">${t('cart.size')}: ${item.size}</div>
                <div class="cart-item-bottom">
                  <div class="qty-controls">
                    <button class="qty-btn" onclick="window._tns.updateQty('${item.id}','${item.size}',${item.qty - 1})">−</button>
                    <span class="qty-value">${item.qty}</span>
                    <button class="qty-btn" onclick="window._tns.updateQty('${item.id}','${item.size}',${item.qty + 1})">+</button>
                  </div>
                  <span class="cart-item-price">€${(item.price * item.qty).toFixed(2)}</span>
                </div>
              </div>
              <button class="cart-remove-btn" onclick="window._tns.removeFromCart('${item.id}','${item.size}')">🗑</button>
            </div>
          `).join('')}
        </div>
        <div class="cart-summary">
          <div class="cart-summary-title">${t('cart.summary')}</div>
          <div class="summary-row">
            <span>${t('cart.subtotal')}</span>
            <span>€${subtotal.toFixed(2)}</span>
          </div>
          <div class="summary-row">
            <span>${t('cart.shipping')}</span>
            ${shipping === 0
              ? `<span class="shipping-free">${t('cart.free_shipping')}</span>`
              : `<span>€${shipping.toFixed(2)}</span>`}
          </div>
          <div class="summary-row total">
            <span>${t('cart.total')}</span>
            <span>€${total.toFixed(2)}</span>
          </div>
          <button class="btn btn-primary btn-lg" onclick="navigateTo('#/checkout')">${t('cart.proceed')}</button>
        </div>
      </div>
    `;
  };

  // -- Checkout --
  const renderCheckout = () => {
    const container = document.getElementById('checkout-content');
    if (!container) return;
    const cart = getCart();
    const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
    const shipping = subtotal >= 50 ? 0 : 4.99;
    const total = subtotal + shipping;

    container.innerHTML = `
      <div class="checkout-layout">
        <div class="checkout-form">
          <div class="checkout-section">
            <div class="checkout-section-title">${t('checkout.shipping_info')}</div>
            <div class="form-grid">
              <div class="form-group">
                <label>${t('form.first_name')}</label>
                <input type="text" id="ch-fname" required />
              </div>
              <div class="form-group">
                <label>${t('form.last_name')}</label>
                <input type="text" id="ch-lname" required />
              </div>
              <div class="form-group">
                <label>${t('form.email')}</label>
                <input type="email" id="ch-email" required />
              </div>
              <div class="form-group">
                <label>${t('form.phone')}</label>
                <input type="tel" id="ch-phone" />
              </div>
              <div class="form-group full">
                <label>${t('form.address')}</label>
                <input type="text" id="ch-address" required />
              </div>
              <div class="form-group">
                <label>${t('form.city')}</label>
                <input type="text" id="ch-city" required />
              </div>
              <div class="form-group">
                <label>${t('form.province')}</label>
                <input type="text" id="ch-province" />
              </div>
              <div class="form-group">
                <label>${t('form.zip')}</label>
                <input type="text" id="ch-zip" required />
              </div>
              <div class="form-group">
                <label>${t('form.country')}</label>
                <select id="ch-country">
                  ${['ES','FR','DE','IT','PT','GB','US','JP','NL','BE','AT','IE','SE','FI','DK','PL','CZ','HU','RO','BG'].map(c => `<option value="${c}">${c}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          <div class="checkout-section">
            <div class="checkout-section-title">${t('checkout.payment_method')}</div>
            <div class="payment-methods">
              <label class="payment-card ${paymentMethod === 'card' ? 'selected' : ''}" onclick="window._tns.selectPayment('card')">
                <input type="radio" name="payment" value="card" ${paymentMethod === 'card' ? 'checked' : ''} />
                <span class="payment-card-icon">💳</span>
                <div class="payment-card-info">
                  <div class="payment-card-name">${t('payment.card')}</div>
                  <div class="payment-card-desc">${t('payment.card_desc')}</div>
                </div>
                <div class="payment-card-check">✓</div>
              </label>
              <label class="payment-card ${paymentMethod === 'paypal' ? 'selected' : ''}" onclick="window._tns.selectPayment('paypal')">
                <input type="radio" name="payment" value="paypal" ${paymentMethod === 'paypal' ? 'checked' : ''} />
                <span class="payment-card-icon">🅿️</span>
                <div class="payment-card-info">
                  <div class="payment-card-name">PayPal</div>
                  <div class="payment-card-desc">${t('payment.paypal_desc')}</div>
                </div>
                <div class="payment-card-check">✓</div>
              </label>
              <label class="payment-card ${paymentMethod === 'bizum' ? 'selected' : ''}" onclick="window._tns.selectPayment('bizum')">
                <input type="radio" name="payment" value="bizum" ${paymentMethod === 'bizum' ? 'checked' : ''} />
                <span class="payment-card-icon">📱</span>
                <div class="payment-card-info">
                  <div class="payment-card-name">Bizum</div>
                  <div class="payment-card-desc">${t('payment.bizum_desc')}</div>
                </div>
                <div class="payment-card-check">✓</div>
              </label>
            </div>
            <div class="payment-form ${paymentMethod === 'card' ? 'visible' : ''}" id="card-form">
              <div class="form-grid">
                <div class="form-group full">
                  <label>${t('payment.card_number')}</label>
                  <input type="text" id="ch-card-number" placeholder="4242 4242 4242 4242" maxlength="19" />
                </div>
                <div class="form-group">
                  <label>${t('payment.expiry')}</label>
                  <input type="text" id="ch-expiry" placeholder="MM/YY" maxlength="5" />
                </div>
                <div class="form-group">
                  <label>CVC</label>
                  <input type="text" id="ch-cvc" placeholder="123" maxlength="4" />
                </div>
                <div class="form-group full">
                  <label>${t('payment.cardholder')}</label>
                  <input type="text" id="ch-cardholder" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="cart-summary checkout-order-summary">
          <div class="cart-summary-title">${t('cart.summary')}</div>
          ${cart.map(item => `
            <div class="summary-row">
              <span style="font-size:.85rem">${item.name} (${item.size}) ×${item.qty}</span>
              <span>€${(item.price * item.qty).toFixed(2)}</span>
            </div>
          `).join('')}
          <div class="summary-row" style="margin-top:.5rem">
            <span>${t('cart.subtotal')}</span>
            <span>€${subtotal.toFixed(2)}</span>
          </div>
          <div class="summary-row">
            <span>${t('cart.shipping')}</span>
            ${shipping === 0
              ? `<span class="shipping-free">${t('cart.free_shipping')}</span>`
              : `<span>€${shipping.toFixed(2)}</span>`}
          </div>
          <div class="summary-row total">
            <span>${t('cart.total')}</span>
            <span>€${total.toFixed(2)}</span>
          </div>
          <button class="btn btn-primary btn-lg" onclick="window._tns.placeOrder()">${t('checkout.place_order')}</button>
        </div>
      </div>
    `;

    // Card number formatting
    const cardInput = document.getElementById('ch-card-number');
    if (cardInput) {
      cardInput.addEventListener('input', (e) => {
        let v = e.target.value.replace(/\D/g, '').slice(0, 16);
        e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
      });
    }
    const expiryInput = document.getElementById('ch-expiry');
    if (expiryInput) {
      expiryInput.addEventListener('input', (e) => {
        let v = e.target.value.replace(/\D/g, '').slice(0, 4);
        if (v.length >= 2) v = v.slice(0, 2) + '/' + v.slice(2);
        e.target.value = v;
      });
    }
  };

  // -- Order success --
  const renderOrderSuccess = () => {
    const container = document.getElementById('order-success-content');
    if (!container) return;
    const orderNum = sessionStorage.getItem('tns_last_order') || 'TN-' + Math.random().toString(36).substring(2, 10).toUpperCase();
    container.innerHTML = `
      <div class="order-success scale-in">
        <div class="order-success-icon">🎉</div>
        <h2>${t('order.success_title')}</h2>
        <p>${t('order.success_msg')}</p>
        <div class="order-number">${orderNum}</div>
        <button class="btn btn-primary btn-lg" onclick="navigateTo('#/shop')">${t('order.back_shop')}</button>
      </div>
    `;
  };

  // ──────────────────────────────────────────────
  // Global action handlers (exposed for inline onclick)
  // ──────────────────────────────────────────────
  window._tns = {
    removeUpload: () => {
      uploadedFile = null;
      generatedVariations = [];
      selectedVariationIdx = -1;
      refreshesLeft = 5;
      currentStep = 1;
      renderUploadPanel();
      renderResultPanel();
      renderVariations();
      renderNextStep();
      renderSteps();
    },
    selectStyle: (key) => {
      if (selectedStyle === key) return;
      selectedStyle = key;
      renderStyleSelector();
      tryAutoGenerate();
    },
    selectVariation: (idx) => {
      selectedVariationIdx = idx;
      renderResultPanel();
      renderVariations();
      renderNextStep();
      updateStep();
    },
    refresh: handleRefresh,
    goToCheckout: () => {
      if (selectedVariationIdx < 0) return;
      // Add the selected variation as a custom product to cart
      const variation = generatedVariations[selectedVariationIdx];
      if (variation) {
        addToCart({
          id: 'custom-anime-tee',
          name: `${t('customize.custom_product')} - ${t('style.' + selectedStyle)}`,
          price: 39.99,
          size: 'M',
          image: variation.imageUrl,
        });
      }
      navigateTo('#/checkout');
    },
    addToCart: (productId) => {
      const product = products.find(p => p.id === productId);
      if (!product) return;
      const sizeEl = document.getElementById(`size-${productId}`);
      const size = sizeEl ? sizeEl.value : 'M';
      addToCart({ ...product, size });
    },
    updateQty: (id, size, qty) => {
      if (qty <= 0) {
        removeFromCart(id, size);
      } else {
        updateQty(id, size, qty);
      }
    },
    removeFromCart: (id, size) => {
      removeFromCart(id, size);
    },
    selectPayment: (method) => {
      paymentMethod = method;
      renderCheckout();
    },
    placeOrder: async () => {
      // Basic validation
      const fname = document.getElementById('ch-fname')?.value?.trim();
      const lname = document.getElementById('ch-lname')?.value?.trim();
      const email = document.getElementById('ch-email')?.value?.trim();
      const address = document.getElementById('ch-address')?.value?.trim();
      const city = document.getElementById('ch-city')?.value?.trim();
      const zip = document.getElementById('ch-zip')?.value?.trim();

      if (!fname || !lname || !email || !address || !city || !zip) {
        toast(t('checkout.fill_required'), 'error');
        return;
      }
      if (paymentMethod === 'card') {
        const cardNum = document.getElementById('ch-card-number')?.value?.replace(/\s/g, '');
        const expiry = document.getElementById('ch-expiry')?.value;
        const cvc = document.getElementById('ch-cvc')?.value;
        if (!cardNum || cardNum.length < 13 || !expiry || !cvc) {
          toast(t('checkout.fill_card'), 'error');
          return;
        }
      }

      const cart = getCart();
      const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
      const shipping = subtotal >= 50 ? 0 : 4.99;

      const order = {
        shipping: { firstName: fname, lastName: lname, email, address, city, zip, country: document.getElementById('ch-country')?.value || 'ES' },
        payment: paymentMethod,
        items: cart,
        subtotal, shipping,
        total: subtotal + shipping,
      };

      try {
        const result = await apiPlaceOrder(order);
        const orderNum = result.orderNumber || 'TN-' + Math.random().toString(36).substring(2, 10).toUpperCase();
        sessionStorage.setItem('tns_last_order', orderNum);
        clearCart();
        navigateTo('#/order-success');
      } catch {
        // Simulate success even if API fails (for demo)
        const orderNum = 'TN-' + Math.random().toString(36).substring(2, 10).toUpperCase();
        sessionStorage.setItem('tns_last_order', orderNum);
        clearCart();
        navigateTo('#/order-success');
        toast(t('order.success_title'), 'success');
      }
    },
  };

  // ──────────────────────────────────────────────
  // Event listeners
  // ──────────────────────────────────────────────
  const init = async () => {
    // Language
    await applyLang(currentLang);

    // Nav links
    document.querySelectorAll('.nav-links a[data-route]').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        closeMobileMenu();
        navigateTo(a.dataset.route);
      });
    });

    // Cart link
    const cartLink = document.querySelector('.cart-btn');
    if (cartLink) cartLink.addEventListener('click', () => navigateTo('#/cart'));

    // Language selector
    const langBtn = document.querySelector('.lang-btn');
    const langDrop = document.querySelector('.lang-dropdown');
    if (langBtn && langDrop) {
      langBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        langDrop.classList.toggle('open');
      });
      document.querySelectorAll('.lang-option').forEach(opt => {
        opt.addEventListener('click', () => {
          applyLang(opt.dataset.lang);
          langDrop.classList.remove('open');
        });
      });
      document.addEventListener('click', () => langDrop.classList.remove('open'));
    }

    // Mobile menu
    const navToggle = document.querySelector('.nav-toggle');
    const navLinks = document.querySelector('.nav-links');
    if (navToggle && navLinks) {
      navToggle.addEventListener('click', () => navLinks.classList.toggle('open'));
    }

    // Shop sort
    document.addEventListener('change', (e) => {
      if (e.target.id === 'shop-sort') {
        shopSort = e.target.value;
        renderShop();
      }
    });

    // Router
    window.addEventListener('hashchange', handleRoute);
    handleRoute();
  };

  const closeMobileMenu = () => {
    const navLinks = document.querySelector('.nav-links');
    if (navLinks) navLinks.classList.remove('open');
  };

  // Boot
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
