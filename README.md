# TeeN-ShirT 👕

Anime-style custom T-shirt e-commerce website. Upload your photo, choose an anime style, get a unique anime T-shirt.

## Features

- 🎨 **AI Photo-to-Anime**: Upload a photo and get it converted to anime style
- 🌍 **10 Anime Styles**: Naruto, One Piece, Demon Slayer, Dragon Ball, and more
- 🛒 **E-Commerce**: Full shopping cart + checkout flow
- 🌐 **7 Languages**: English, Spanish, French, Portuguese, Italian, German, Chinese
- 💳 **Multiple Payments**: Credit Card, PayPal, Bizum (UI ready)
- 📱 **Responsive**: Works on desktop and mobile

## Tech Stack

- **Backend**: Node.js + Express
- **Frontend**: Vanilla JS SPA (no framework)
- **Image Processing**: Sharp
- **AI Generation**: Coze Image API
- **Style**: Dark theme, CSS custom properties

## Quick Start

```bash
cd tshirt-site
npm install
node server.js
```

Open http://localhost:8899 in your browser.

## Project Structure

```
tshirt-site/
├── server.js          # Express API server
├── i18n.js            # 7-language translations
├── public/
│   ├── index.html     # SPA entry point
│   ├── app.js         # Frontend application
│   ├── style.css      # Complete styles
│   └── images/        # 40 product images
├── uploads/           # User uploaded photos
└── generated/         # AI-generated images
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/products` | List all T-shirt products |
| POST | `/api/upload` | Upload a photo |
| POST | `/api/generate` | Generate anime-style image |
| POST | `/api/checkout` | Place an order |
| GET | `/api/lang/:code` | Get translations |

## Pages

1. **Customize** (Home) - Upload photo → Select style → Generate → Order
2. **Shop** - Browse 40 pre-made anime T-shirt designs
3. **Cart** - Manage cart items
4. **Checkout** - Shipping + payment + order confirmation

## License

MIT
