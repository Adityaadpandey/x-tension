# Tunyt X Engager — Chrome Extension

**Undetectable engagement bot** that runs inside your real Chrome browser with your real X session. X cannot distinguish this from normal browsing.

## Why Extension > Playwright

| | Playwright | Chrome Extension |
|---|---|---|
| **Detection risk** | High — easy to fingerprint | Near-zero — runs in real browser |
| **Login** | Broken — X blocks automation | Uses your real session |
| **Session persistence** | Fragile JSON state | Your actual Chrome cookies |
| **IP reputation** | Can flag datacenter IPs | Uses your home/residential IP |
| **Setup** | Python + dependencies | Load in Chrome dev mode |

## Setup

### 1. Get your OpenAI API key

Go to https://platform.openai.com/api-keys and create a key.

### 2. Load the extension in Chrome

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top right)
3. Click **Load unpacked**
4. Select the `extension/` folder

### 3. Configure

1. Click the Tunyt icon in your Chrome toolbar
2. Open **Configuration** dropdown
3. Paste your OpenAI API key
4. Click **Save** (must click Save!)
5. Adjust daily limits if needed (default: 35 likes, 20 replies, 5 retweets)

### 4. Run

1. Navigate to https://x.com in Chrome
2. Make sure you're **logged in**
3. Click the Tunyt extension icon
4. Click **Start**
5. The bot will engage with your home feed AND search results
6. Keep the x.com tab open — the bot works in the background

⚠️ **Important:** If you ever reload the extension in `chrome://extensions/`, you **must refresh the x.com page** before clicking Start again. Otherwise you'll get "Extension context invalidated" errors.

## How It Works

- **Content script** injects into x.com and reads the page DOM
- **Background script** calls OpenAI API to generate replies in Aditya's voice
- **Storage** tracks engaged posts and daily limits in Chrome's local storage
- **Human-like behavior** — random delays, smooth scrolling, natural typing

## Daily Limits (Conservative)

| Action | Default | Max Recommended |
|--------|---------|-----------------|
| Likes | 35 | 50 |
| Replies | 20 | 30 |
| Reply probability | 55% | 70% |

## Troubleshooting

| Issue | Fix |
|-------|-----|
| "Add OpenAI API key" | Open popup → Configuration → paste key → Save |
| "Navigate to x.com first" | Make sure the active tab is x.com before clicking Start |
| "Refresh x.com and try again" | Reload the x.com tab so the content script injects |
| Bot not finding posts | X may have changed DOM. Wait for update or use Playwright approach |
| Rate limited | Lower daily limits. Wait 24 hours. Bot auto-pauses on limits |

## Safety

- The extension only operates when you click **Start**
- It stops immediately when you click **Stop** or close the tab
- All data stays in your browser — nothing is sent to external servers except OpenAI API
- Source code is fully open — review `content.js` and `background.js`
