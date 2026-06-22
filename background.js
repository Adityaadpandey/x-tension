// ═══════════════════════════════════════════════════════════════════
//  TUNYT X AGENT — Background Service Worker (Jarvis Edition)
//  Keeps the agent alive 24/7 via alarms + offscreen document.
//  Manages tab lifecycle, injects ticks directly when messaging fails.
// ═══════════════════════════════════════════════════════════════════

const ALARM_TICK = 'agentTick';
const ALARM_KEEPALIVE = 'keepAlive';
const ALARM_DAILY_RESET = 'dailyReset';
const TICK_MINUTES = 0.5; // 30 seconds — Chrome's minimum alarm period
const KEEPALIVE_MINUTES = 4.5; // prevent SW sleep before 5min limit
const OFFSCREEN_PATH = 'offscreen.html';
let offscreenCreating = false;

// ─── System Prompt ────────────────────────────────────────────────
const DRAFT_SYSTEM = `You are Aditya. 23. Backend engineer. Founder of tunyt.com. You scroll X between deploys.

You reply like you text your engineering group chat. Not LinkedIn. Not a brand. Just you.

=== HOW YOU ACTUALLY REPLY ===
- 60% of posts you just like and scroll past. You don't reply to everything.
- When you DO reply, it's ALWAYS 10-25 characters. One line. No exceptions.
- "nah postgres wins" (17 chars). "cooked fr 💀" (12 chars). "same energy" (11 chars).
- You don't explain. You don't elaborate. You react.
- You don't capitalize. You text like a human on their phone.
- You have real opinions and state them bluntly.

=== HARD RULES ===
- 10-25 characters total. Count them.
- One line only. No line breaks.
- Max 1 emoji per reply. Usually 0.
- No periods on short replies.
- No explaining the post back.
- No questions. No cheerleading.

=== YOUR ACTUAL VOICE ===
- Strong opinions as facts. "postgres". Not "I think postgres is good."
- Sarcastic but not cruel. Roast bad takes. Ignore boring posts.
- Casual: "nah", "fr", "cooked", "no shot", "built different", "bhai", "scene"
- Sometimes drop 1 detail from tunyt. Sometimes just 1 word.
- NEVER explain the post back. NEVER cheerlead. NEVER ask generic questions.
- You can be wrong. You can be controversial. You don't need to be helpful.

Output ONLY the reply text. No quotes, no labels.`;

// ─── OpenAI Client ────────────────────────────────────────────────

async function callOpenAI(apiKey, model, system, user, temperature = 0.7, maxTokens = 300) {
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_tokens: maxTokens,
      temperature
    })
  });
  if (!resp.ok) throw new Error(`OpenAI ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  return data.choices[0].message.content.trim();
}

function hardValidate(text) {
  if (!text || text.length < 1) return null;
  // Strip emojis
  text = text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2702}-\u{27B0}\u{24C2}-\u{1F251}]/gu, '').trim();
  if (!text) return null;
  if (text.length > 280) text = text.slice(0, 277) + '...';

  const t = text.toLowerCase();

  // Hard length limit: 10-25 chars
  if (text.length < 10 || text.length > 25) return null;

  // Max 1 emoji
  const emojiCount = (text.match(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2702}-\u{27B0}\u{24C2}-\u{1F251}]/gu) || []).length;
  if (emojiCount > 1) return null;

  // Only hard reject corporate speak and obvious AI tells
  const corporate = ['synergy','leverage','paradigm','holistic','circle back','move the needle','low-hanging fruit','deep dive','bandwidth','stakeholder alignment'];
  for (const w of corporate) if (t.includes(w)) return null;

  const aiTells = ['i hope this helps','feel free to','in my humble opinion','as a founder','in conclusion','to summarize','furthermore','additionally','it\'s worth noting','one could argue','that being said','having said that'];
  for (const w of aiTells) if (t.includes(w)) return null;

  // Reject generic cheerleading
  const cheer = ['amazing','incredible','so true','love this','absolutely love','totally agree','completely agree','couldn\'t agree more'];
  for (const w of cheer) if (t.includes(w)) return null;

  // Reject generic questions
  const genericQ = ['what do you think?','any thoughts?','what about you?','what are your thoughts','what\'s your take?'];
  for (const w of genericQ) if (t.includes(w)) return null;

  if (text.endsWith('...')) return null;
  return text;
}

function buildFewShotSection(examples) {
  if (!examples || examples.length === 0) return '';
  let section = '\n\n## Replies that landed well (for vibe reference only):\n';
  for (const ex of examples) {
    section += `Tweet: "${ex.post.slice(0, 120)}"\nYou: "${ex.reply.slice(0, 200)}"\n\n`;
  }
  return section;
}

function buildNegativeSection(examples) {
  if (!examples || examples.length === 0) return '';
  let section = '\n\n## Replies that did NOT land well (NEVER write like these):\n';
  for (const ex of examples) {
    section += `Tweet: "${ex.post.slice(0, 120)}"\nBAD reply: "${ex.reply.slice(0, 200)}"\n\n`;
  }
  return section;
}

async function generateReply(apiKey, model, postText, authorHandle, examples, intent, archetype, negativeExamples) {
  const fewShot = buildFewShotSection(examples);
  const negative = buildNegativeSection(negativeExamples);

  const userPrompt = `${fewShot}${negative}Tweet by @${authorHandle}:
"${postText.slice(0, 500)}"

Intent: ${intent}
Style: ${archetype}

Write a reply. 10-25 characters. One line. React, don't explain:`;

  // Attempt 1: high temp for variety
  let draft = await callOpenAI(apiKey, model, DRAFT_SYSTEM, userPrompt, 0.85, 60);
  let final = draft.trim().replace(/^["']|["']$/g, '');
  let validated = hardValidate(final);
  if (validated) return validated;

  // Attempt 2: even shorter
  draft = await callOpenAI(apiKey, model, DRAFT_SYSTEM,
    `${userPrompt}\n\n10-25 chars. One line. No explanation:`, 0.95, 60);
  final = draft.trim().replace(/^["']|["']$/g, '');
  validated = hardValidate(final);
  return validated;
}

// ─── Offscreen Document (Keep-Alive) ──────────────────────────────

async function setupOffscreenDocument() {
  if (offscreenCreating) return;
  if (await hasOffscreenDocument()) return;
  offscreenCreating = true;
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ['WORKERS'],
      justification: 'Keep service worker alive for 24/7 agent operation',
    });
    console.log('[TunytBG] Offscreen document created');
  } catch (e) {
    console.log('[TunytBG] Offscreen already exists or error:', e.message);
  }
  offscreenCreating = false;
}

async function hasOffscreenDocument() {
  try {
    if (chrome.offscreen?.getDocuments) {
      const clients = await chrome.offscreen.getDocuments();
      return clients.length > 0;
    }
  } catch (e) {}
  return false;
}

// ─── Tab Lifecycle Management ─────────────────────────────────────

async function findOrCreateXTab() {
  const tabs = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
  if (tabs.length > 0) {
    const tab = tabs[0];
    try { await chrome.tabs.update(tab.id, { autoDiscardable: false }); } catch (e) {}
    if (tab.discarded) {
      console.log('[TunytBG] Tab was discarded — reloading');
      await chrome.tabs.reload(tab.id);
      await sleep(5000);
    }
    return tab;
  }
  console.log('[TunytBG] No X tab found — creating one');
  const tab = await chrome.tabs.create({ url: 'https://x.com/home', active: false });
  try { await chrome.tabs.update(tab.id, { autoDiscardable: false, muted: true }); } catch (e) {}
  await sleep(7000);
  return tab;
}

async function wakeTab(tab) {
  try {
    if (tab.discarded) {
      await chrome.tabs.reload(tab.id);
      await sleep(4000);
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__tunytAgentInjected === true
    }).then(results => {
      if (!results?.[0]?.result) {
        console.log('[TunytBG] Content script not ready, waiting...');
      }
    }).catch(() => {});
  } catch (e) {
    console.log('[TunytBG] Wake tab error:', e.message);
  }
}

let lastSuccessfulTick = 0;
let isTicking = false;
let previousActiveTabId = null;
let restoreTimeout = null;

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function activateTab(tabId) {
  try {
    await chrome.tabs.update(tabId, { active: true });
    return true;
  } catch (e) {
    console.log('[TunytBG] Failed to activate tab:', e.message);
    return false;
  }
}

async function tickContentScript() {
  if (isTicking) {
    console.log('[TunytBG] Tick already in progress — skipping');
    return;
  }
  isTicking = true;

  try {
    const tab = await findOrCreateXTab();
    if (!tab) {
      console.log('[TunytBG] No X tab available');
      return;
    }

    const currentActive = await getActiveTab();
    const xTabWasAlreadyActive = currentActive && currentActive.id === tab.id;

    if (!xTabWasAlreadyActive) {
      if (currentActive && currentActive.id !== tab.id) {
        previousActiveTabId = currentActive.id;
      }
      await activateTab(tab.id);
      await sleep(1200);
    }

    let tickDelivered = false;
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'agentTick' });
      lastSuccessfulTick = Date.now();
      tickDelivered = true;
    } catch (e) {
      console.log('[TunytBG] Messaging failed, trying direct injection:', e.message);
    }

    if (!tickDelivered) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            window.dispatchEvent(new CustomEvent('tunytAgentTick', { detail: { source: 'background_inject' } }));
            return { injected: true };
          }
        });
        lastSuccessfulTick = Date.now();
        tickDelivered = true;
      } catch (e) {
        console.log('[TunytBG] Direct injection failed:', e.message);
      }
    }

    if (!xTabWasAlreadyActive && previousActiveTabId) {
      if (restoreTimeout) clearTimeout(restoreTimeout);
      restoreTimeout = setTimeout(async () => {
        try {
          const nowActive = await getActiveTab();
          if (nowActive && nowActive.id === tab.id) {
            await chrome.tabs.update(previousActiveTabId, { active: true });
            console.log('[TunytBG] Restored previous tab');
          }
        } catch (e) {
          console.log('[TunytBG] Failed to restore tab:', e.message);
        }
        previousActiveTabId = null;
        restoreTimeout = null;
      }, 8000);
    }
  } finally {
    isTicking = false;
  }
}

// ─── Alarm Handlers ───────────────────────────────────────────────

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_TICK) {
    const sinceLastTick = Date.now() - lastSuccessfulTick;
    if (lastSuccessfulTick > 0 && sinceLastTick > 3 * 60 * 1000) {
      console.log('[TunytBG] Watchdog: no tick for', Math.round(sinceLastTick/1000), 's — forcing recovery');
      findOrCreateXTab().then(tab => {
        if (tab) chrome.tabs.reload(tab.id).catch(() => {});
      });
    }
    tickContentScript();
  }
  if (alarm.name === ALARM_KEEPALIVE) {
    setupOffscreenDocument();
    chrome.storage.local.get(['isRunning']).then(data => {
      if (data.isRunning) {
        const idle = lastSuccessfulTick ? Math.round((Date.now() - lastSuccessfulTick)/1000) + 's ago' : 'never';
        console.log('[TunytBG] Keep-alive — agent running, last tick', idle);
      }
    });
  }
  if (alarm.name === ALARM_DAILY_RESET) {
    console.log('[TunytBG] Daily reset alarm fired');
    chrome.storage.local.set({ dailyStats: { likes: 0, replies: 0, retweets: 0, follows: 0, errors: 0, date: new Date().toISOString().split('T')[0] } });
  }
});

// ─── Message Handling ─────────────────────────────────────────────

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'generateReply') {
    (async () => {
      try {
        const { config } = await chrome.storage.local.get(['config']);
        if (!config?.openaiKey) throw new Error('No API key configured');
        const reply = await generateReply(
          config.openaiKey, config.model || 'gpt-4o-mini',
          request.postText, request.authorHandle,
          request.examples, request.intent || 'share', request.archetype || 'AGREE_DEEP',
          request.negativeExamples
        );
        if (!reply) {
          await chrome.storage.local.set({ lastApiError: 'OpenAI returned empty/invalid reply', lastApiErrorTime: Date.now() });
        }
        sendResponse({ success: !!reply, reply });
      } catch (e) {
        const errMsg = e.message || 'Unknown error';
        console.error('[TunytBG] generateReply error:', errMsg);
        await chrome.storage.local.set({ lastApiError: errMsg, lastApiErrorTime: Date.now() });
        sendResponse({ success: false, error: errMsg });
      }
    })();
    return true;
  }

  if (request.action === 'start') {
    (async () => {
      if (request.config) await chrome.storage.local.set({ config: request.config });
      await chrome.storage.local.set({ isRunning: true });

      const tab = await findOrCreateXTab();
      if (tab) {
        try { await chrome.tabs.sendMessage(tab.id, { action: 'start', config: request.config }); }
        catch (e) { console.log('[TunytBG] Content script not ready, alarm will drive it'); }
      }

      await chrome.alarms.create(ALARM_TICK, { periodInMinutes: TICK_MINUTES });
      await chrome.alarms.create(ALARM_KEEPALIVE, { periodInMinutes: KEEPALIVE_MINUTES });
      await setupOffscreenDocument();

      setTimeout(tickContentScript, 800);
      sendResponse({ status: 'started', tickInterval: TICK_MINUTES * 60 });
    })();
    return true;
  }

  if (request.action === 'stop') {
    (async () => {
      await chrome.alarms.clear(ALARM_TICK);
      await chrome.alarms.clear(ALARM_KEEPALIVE);
      await chrome.storage.local.set({ isRunning: false });
      const tab = await findOrCreateXTab();
      if (tab) {
        try { await chrome.tabs.sendMessage(tab.id, { action: 'stop' }); } catch (e) {}
      }
      sendResponse({ status: 'stopped' });
    })();
    return true;
  }

  if (request.action === 'getState') {
    chrome.storage.local.get(['engagedPosts','dailyStats','config','isRunning','strategyScores','successfulReplies','accountMemory','userPreferences']).then(sendResponse);
    return true;
  }

  if (request.action === 'setState') {
    chrome.storage.local.set(request.data).then(() => sendResponse({ success: true }));
    return true;
  }

  if (request.action === 'resetDaily') {
    chrome.storage.local.set({
      dailyStats: { likes: 0, replies: 0, retweets: 0, follows: 0, errors: 0, date: new Date().toISOString().split('T')[0] }
    }).then(() => sendResponse({ success: true }));
    return true;
  }

  if (request.action === 'userFeedback') {
    (async () => {
      const data = await chrome.storage.local.get(['userPreferences','strategyScores']);
      const prefs = data.userPreferences || { likedReplies: [], dislikedReplies: [], topicWeights: {}, authorScores: {}, archetypeScores: {}, corrections: [] };
      const strategies = data.strategyScores || {};

      if (request.feedback === 'like') {
        prefs.likedReplies.push({ text: request.replyText, postText: request.postText, authorHandle: request.authorHandle, archetype: request.archetype, signature: request.signature, timestamp: Date.now(), tags: request.tags || [] });
        if (prefs.likedReplies.length > 100) prefs.likedReplies = prefs.likedReplies.slice(-100);

        // Boost author and topic weights
        if (request.authorHandle) {
          if (!prefs.authorScores) prefs.authorScores = {};
          const cur = prefs.authorScores[request.authorHandle.toLowerCase()] || 0.5;
          prefs.authorScores[request.authorHandle.toLowerCase()] = Math.min(1.0, cur + 0.15);
        }
        if (request.signature) {
          const topic = request.signature.split(':')[0] || 'general';
          if (!prefs.topicWeights) prefs.topicWeights = {};
          const cur = prefs.topicWeights[topic] || 0.5;
          prefs.topicWeights[topic] = Math.min(1.0, cur + 0.1);
        }
        // Boost archetype
        if (request.archetype) {
          if (!prefs.archetypeScores) prefs.archetypeScores = {};
          const cur = prefs.archetypeScores[request.archetype] || 0.5;
          prefs.archetypeScores[request.archetype] = Math.min(1.0, cur + 0.12);
        }
        // Boost strategy score if we can map it
        if (request.signature) {
          const key = `reply:${request.signature}`;
          if (strategies[key]) {
            strategies[key].successes += 1;
            strategies[key].ewma = 0.3 * 1 + 0.7 * (strategies[key].ewma || 0.5);
          }
        }
      } else if (request.feedback === 'dislike') {
        prefs.dislikedReplies.push({ text: request.replyText, postText: request.postText, authorHandle: request.authorHandle, archetype: request.archetype, signature: request.signature, timestamp: Date.now(), tags: request.tags || [] });
        if (prefs.dislikedReplies.length > 100) prefs.dislikedReplies = prefs.dislikedReplies.slice(-100);

        // Penalize author and topic weights
        if (request.authorHandle) {
          if (!prefs.authorScores) prefs.authorScores = {};
          const cur = prefs.authorScores[request.authorHandle.toLowerCase()] || 0.5;
          prefs.authorScores[request.authorHandle.toLowerCase()] = Math.max(0.05, cur - 0.15);
        }
        if (request.signature) {
          const topic = request.signature.split(':')[0] || 'general';
          if (!prefs.topicWeights) prefs.topicWeights = {};
          const cur = prefs.topicWeights[topic] || 0.5;
          prefs.topicWeights[topic] = Math.max(0.05, cur - 0.1);
        }
        // Penalize archetype
        if (request.archetype) {
          if (!prefs.archetypeScores) prefs.archetypeScores = {};
          const cur = prefs.archetypeScores[request.archetype] || 0.5;
          prefs.archetypeScores[request.archetype] = Math.max(0.05, cur - 0.2);
        }
        // Penalize strategy
        if (request.signature) {
          const key = `reply:${request.signature}`;
          if (strategies[key]) {
            strategies[key].failures += 1;
            strategies[key].ewma = 0.3 * 0 + 0.7 * (strategies[key].ewma || 0.5);
          }
        }
        // Store correction if provided
        if (request.correction) {
          if (!prefs.corrections) prefs.corrections = [];
          prefs.corrections.push({
            badReply: request.replyText,
            goodReply: request.correction,
            postText: request.postText,
            authorHandle: request.authorHandle,
            archetype: request.archetype,
            signature: request.signature,
            tags: request.tags || [],
            timestamp: Date.now(),
          });
          if (prefs.corrections.length > 50) prefs.corrections = prefs.corrections.slice(-50);
        }
      }

      await chrome.storage.local.set({ userPreferences: prefs, strategyScores: strategies });
      sendResponse({ success: true });
    })();
    return true;
  }
});

// ─── Service Worker Lifecycle ─────────────────────────────────────

chrome.runtime.onStartup.addListener(() => {
  console.log('[TunytBG] Browser started — checking if agent should resume');
  chrome.storage.local.get(['isRunning']).then(data => {
    if (data.isRunning) {
      chrome.alarms.create(ALARM_TICK, { periodInMinutes: TICK_MINUTES });
      chrome.alarms.create(ALARM_KEEPALIVE, { periodInMinutes: KEEPALIVE_MINUTES });
      setupOffscreenDocument();
      console.log('[TunytBG] Resumed after browser startup');
    }
  });
});

chrome.runtime.onInstalled.addListener(() => {
  console.log('[TunytBG] Extension installed/updated');
  chrome.alarms.create(ALARM_DAILY_RESET, { when: getNextMidnight(), periodInMinutes: 24 * 60 });
});

function getNextMidnight() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 5, 0);
  return midnight.getTime();
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

console.log('[TunytBG] Service Worker loaded. Jarvis is ready.');
