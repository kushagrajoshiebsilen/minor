# KarigarBazaar

KarigarBazaar helps Indian artisans showcase handmade work, including people who have never used an online shop. An artisan can turn on Voice mode to open a shop screen, ask about shop activity, or add a listing. The listing interview asks one question at a time and waits for an answer. It can then open the camera, remove the background from a photo, and read back the listing for confirmation. The same listing can be completed by typing and uploading a photo.

Buyers can browse listings and send an enquiry to the artisan’s order inbox. The seller can mark an enquiry as shipped or delivered. Earnings reflect the value of delivered orders. Payment and delivery arrangements take place directly between the buyer and seller.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, JavaScript, Tailwind CSS 4, custom CSS, Lucide React, Lenis |
| Build and lint | Node.js 24, npm, Vite 8, Oxlint |
| Backend | Node.js HTTP server, REST API, sirv for static files |
| Database and sign-in | SQLite via `node:sqlite`, scrypt password hashing, HTTP-only session cookies |
| Assistant and speech | Groq and Gemini APIs, with browser speech support |
| Photo processing | Sharp, ONNX Runtime, U²-NetP for background removal |
| Hosting | Railway with a persistent SQLite volume |

The frontend lives in `src/`, with components grouped by page and shared translations in `src/i18n/`. The API, database access, and demo fixtures live in `server/`. Site images, fonts, and videos live in `public/media/`.

## Run locally

Use Node.js 24 or later and install dependencies from the project directory.

```sh
npm ci
npm run dev
```

Put server credentials in `.env` using [.env.example](.env.example). Groq handles shop questions and speech transcription. Gemini provides a second chat path, assists with photo-aware draft descriptions, and supports additional speech locales. Background removal and photo adjustments run on the server with the bundled U²-Net model. Each provider key stays on the server.

Open the sign-in page and choose **Sign in to demo account**, or visit `/demo`. The demo starts with a sample shop, four listings and seven orders. Switch to the demo bazaar to send a practice enquiry, then return to the studio to update the order. Demo edits stay in an isolated session, survive a page refresh, and expire after two hours, on server restart, or when you choose **Exit demo**. Set `KARIGAR_DEMO=0` to disable the demo. Create an artisan account to publish a real listing. The app uses an HTTP-only session cookie and hashes account passwords. Phone numbers are account identifiers. This setup has no SMS verification or password recovery.

## Run the production build

```sh
npm run lint
npm run build
npm start
```

The server serves both the site and its APIs on port 4173 by default. It binds to loopback unless you set `HOST`. For a hosted instance, terminate HTTPS at the host, configure `KARIGAR_ORIGIN` for the public origin, and set `KARIGAR_HTTPS=1` for secure session cookies. HTTPS also lets browsers offer microphone and camera access.

The application uses SQLite at `data/karigar.sqlite` by default. Put `KARIGAR_DATABASE` on storage that survives deployments and back up the database.

## Deploy on Railway

Deploy the project as a single service with `railway.json`. Attach one persistent volume at `/data` before deploying, then generate a public HTTPS domain for the service. The server stores `karigar.sqlite` on the mounted volume and checks that the database opens at `/api/health`. The hosted database starts empty. The demo creates its own sample data. Set any speech and assistant provider keys in the service's environment variables.

15 interface languages are available, including Urdu in right-to-left layout. Speech relies on the configured providers or a compatible browser voice. The form stays available when a speech provider or browser permission is unavailable. The opening film uses Lenis and respects the device’s reduced-motion setting. Phones and devices requesting reduced data load a smaller version of the scroll clip.

## API routes

| Feature | Routes |
| --- | --- |
| Session and accounts | GET /api/session, POST /api/register, POST /api/login, POST /api/logout |
| Demo session | POST /api/demo, POST /api/demo/logout. Demo catalogue, seller, order and assistant requests use the /api/demo prefix. |
| Seller workspace | GET and POST /api/listings, PATCH and DELETE /api/listings/:id, PATCH /api/profile |
| Buyer catalogue | GET /api/catalog, GET /api/catalog/:id/photo, POST /api/enquiries |
| Orders | GET /api/orders, PATCH /api/orders/:id |
| Assistant and speech | GET /api/ai/status, POST /api/ai/chat, POST /api/ai/draft, POST /api/speech/transcribe, POST /api/tts |
| Photo cleanup | POST /api/image/enhance |

`/api/ai/status` reports server configuration. Live requests to chat, draft, transcription and TTS verify upstream access and quota.
