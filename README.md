# YT Vision Explainer
[![Live Demo](https://img.shields.io/badge/Watch-Live%20Demo-red?style=for-the-badge&logo=google-drive)](https://drive.google.com/file/d/1XgY463wKF9S5T3VM18VIStb9SXp4tA_B/view)
[🚀 Live Demo](https://yt-vision-explainer.netlify.app/)
A Manifest V3 Chrome Extension that lets you capture any region of a YouTube video (code snippets, terminal output, architecture diagrams, equations, or UI frames) and ask questions about it using Google Gemini Vision inside an isolated floating chat overlay.

Built with a Shadow DOM UI so YouTube's native styles never interfere with the extension panel, and vice versa.

---

## Features

- **Drag-to-Capture Region Overlay:** Activate Capture Mode from the Chrome toolbar and drag across any area of the YouTube viewport to crop and inspect it.
- **Shadow DOM UI Isolation:** Floating, draggable chat panel rendered inside an open Shadow DOM (`#ytv-chat-shadow-host`) with scoped CSS tokens.
- **YouTube Shortcut Isolation:** Stops keyboard events (`keydown`, `keyup`, `keypress`) inside the chat panel from triggering YouTube player shortcuts (such as `f`, `k`, or `space`).
- **Gemini Vision Integration:** Sends captured video regions and prompts to Google Gemini (`gemini-3.5-flash-lite` by default, or `gemini-3.8-flash`) via the Gemini Interactions REST API in the background service worker.
- **Model Selection & Local Key Storage:** Configure your Gemini API key and preferred model through the built-in Options page, persisted in `chrome.storage.local`.
- **SPA Navigation Awareness:** Automatically deactivates transient capture overlays on YouTube client-side (`yt-navigate-finish`) route changes.

---

## Technology Stack

- **Platform:** Chrome Extensions Manifest V3 (`service_worker`, `content_scripts`, `options_page`, `web_accessible_resources`)
- **Language:** Vanilla JavaScript (ES2022+)
- **Styling:** Custom CSS with CSS Custom Properties (Shadow DOM chat UI & Options styling) + Tailwind CSS (`^3.4.17`) for the Options page
- **AI Provider:** Google Gemini Interactions REST API (`v1beta/interactions`)
- **Browser APIs:** `chrome.tabs`, `chrome.scripting`, `chrome.storage.local`, `chrome.runtime`, `OffscreenCanvas` / HTML5 Canvas

---

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/Nigamkumari07/YT-VISION-EXPLAINER.git
cd YT-VISION-EXPLAINER
```

### 2. Install Dependencies & Build Styles

Ensure you have [Node.js](https://nodejs.org/) (v18+) installed, then install dev dependencies and verify or rebuild the Tailwind stylesheet:

```bash
npm install
npm run build
```

> **Note:** Prebuilt `tailwind/output.css` is already included so the extension works immediately after cloning. Use `npm run dev` during UI development to watch for Tailwind class changes.

---

## Chrome Extension Setup

1. Open Google Chrome and go to `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the project root folder containing `manifest.json` (`YT-VISION-EXPLAINER`).
5. Pin **YT Vision Extension** to your Chrome toolbar for quick access.

---

## Gemini API Key Configuration

Your API key is stored locally in `chrome.storage.local` and is sent directly from the extension background service worker to `https://generativelanguage.googleapis.com`. Never hardcode API keys in source files.

1. Generate an API key from [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Open the extension's **Options** page (it opens automatically on first install, or right-click the extension icon -> **Options**).
3. Paste your Gemini API key (`AIza...` or `AQ....`) into the **Gemini API Key** field.
4. Choose your preferred **Gemini Model** (`Gemini 3.5 Flash-Lite` or `Gemini 3.8 Flash`).
5. Click **Save Settings**.

---

## Usage

1. Open any video on YouTube (`https://www.youtube.com/watch?v=...`).
2. Click the **YT Vision Extension** icon in the Chrome toolbar to enter Capture Mode.
3. Drag across the region of the video you want explained (minimum 20x20 px). Press `Esc` at any time to cancel.
4. The floating **YT Vision Explainer** chat panel will appear with your cropped frame preview.
5. Type your question (e.g., *"Explain this function step by step"* or *"What does this architecture diagram show?"*) and press `Enter` (or click `↑`).
6. Drag the panel header to reposition it anywhere on the screen, or click `✕` to close.

---

## Screenshots

> Add screenshots of the extension in action to `docs/screenshots/` and reference them below before publishing to the Chrome Web Store.

- *Region Capture Overlay on YouTube* (`docs/screenshots/capture-overlay.png` — placeholder)
- *Floating Shadow DOM Chat Panel* (`docs/screenshots/chat-panel.png` — placeholder)
- *Extension Options & API Key Settings* (`docs/screenshots/options-page.png` — placeholder)

---

## Extending with Other AI Providers

The UI (`content/chat_ui.js`) communicates with `background/service_worker.js` using `PROCESS_IMAGE_PROMPT` and expects `{ success: true, text }` or `{ success: false, error }`. You can add another provider adapter in `lib/`, load it via `importScripts()` in `background/service_worker.js`, and route `PROCESS_IMAGE_PROMPT` to it without modifying the UI.

---

## Demo
https://yt-vision-explainer.netlify.app/
- https://drive.google.com/file/d/1XgY463wKF9S5T3VM18VIStb9SXp4tA_B/view?usp=sharing
