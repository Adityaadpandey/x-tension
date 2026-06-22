document.addEventListener('DOMContentLoaded', () => {
  const btnStart = document.getElementById('btnStart');
  const btnStop = document.getElementById('btnStop');
  const btnSave = document.getElementById('btnSave');
  const btnResetRL = document.getElementById('btnResetRL');
  const btnGoodReply = document.getElementById('btnGoodReply');
  const btnBadReply = document.getElementById('btnBadReply');
  const statusEl = document.getElementById('status');
  const logEl = document.getElementById('logOutput');
  const apiKeyInput = document.getElementById('apiKey');
  const agentThoughtEl = document.getElementById('agentThought');
  const actionLogEl = document.getElementById('actionLog');
  const autopilotToggle = document.getElementById('autopilotToggle');
  const feedbackPanel = document.getElementById('feedbackPanel');
  const feedbackReplyPreview = document.getElementById('feedbackReplyPreview');
  const feedbackPostText = document.getElementById('feedbackPostText');
  const feedbackTags = document.getElementById('feedbackTags');
  const feedbackCorrection = document.getElementById('feedbackCorrection');
  const learningFill = document.getElementById('learningFill');
  const learningScore = document.getElementById('learningScore');
  const learningDetails = document.getElementById('learningDetails');

  let lastReplyForFeedback = null;
  let selectedTags = [];

  const GOOD_TAGS = ['Sounds like me', 'Funny', 'Good timing', 'Perfect length'];
  const BAD_TAGS = ['Too long', 'Too corporate', 'Not my vibe', 'Wrong tone', 'Didn\'t make sense'];

  function log(msg) {
    const time = new Date().toLocaleTimeString();
    const line = `[${time}] ${msg}`;
    logEl.textContent = line + '\n' + logEl.textContent;
    console.log('[TunytPopup]', line);
  }

  async function loadConfig() {
    try {
      const data = await chrome.storage.local.get(['config', 'isRunning', 'dailyStats', 'userPreferences', 'lastApiError', 'lastApiErrorTime']);
      console.log('[TunytPopup] Loaded:', data);

      if (data.config) {
        apiKeyInput.value = data.config.openaiKey || '';
        document.getElementById('model').value = data.config.model || 'gpt-4o-mini';
        document.getElementById('maxLikes').value = data.config.maxLikes || 35;
        document.getElementById('maxReplies').value = data.config.maxReplies || 25;
        document.getElementById('maxRetweets').value = data.config.maxRetweets || 8;
        document.getElementById('maxFollows').value = data.config.maxFollows || 12;
        autopilotToggle.checked = !!data.config.autopilot;
        updateMaxLabels(data.config);
        if (data.config.openaiKey) log('API key loaded');
        else log('No API key — paste one and Save');
      } else {
        log('No config found. Enter API key and click Save.');
      }

      // Show recent API errors
      if (data.lastApiError && data.lastApiErrorTime && (Date.now() - data.lastApiErrorTime) < 30 * 60 * 1000) {
        log('API error: ' + data.lastApiError);
      }

      updateUI(data.isRunning, data.dailyStats, data.config);
      updateLearning(data.userPreferences);
    } catch (e) {
      log('Failed to load: ' + e.message);
    }
  }

  function updateMaxLabels(cfg) {
    if (!cfg) return;
    const setMax = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = '/' + (val || 0); };
    setMax('likesMax', cfg.maxLikes);
    setMax('repliesMax', cfg.maxReplies);
    setMax('retweetsMax', cfg.maxRetweets);
    setMax('followsMax', cfg.maxFollows);
  }

  function updateUI(isRunning, stats, config) {
    if (isRunning) {
      statusEl.textContent = 'Running';
      statusEl.classList.add('running');
      btnStart.disabled = true;
      btnStop.disabled = false;
    } else {
      statusEl.textContent = 'Idle';
      statusEl.classList.remove('running');
      btnStart.disabled = false;
      btnStop.disabled = true;
    }
    if (stats) {
      document.getElementById('likes').textContent = stats.likes || 0;
      document.getElementById('replies').textContent = stats.replies || 0;
      document.getElementById('retweets').textContent = stats.retweets || 0;
      document.getElementById('follows').textContent = stats.follows || 0;
    }
    if (config) updateMaxLabels(config);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function renderTags(type) {
    feedbackTags.innerHTML = '';
    selectedTags = [];
    const tags = type === 'good' ? GOOD_TAGS : BAD_TAGS;
    for (const tag of tags) {
      const btn = document.createElement('button');
      btn.className = `feedback-tag ${type}`;
      btn.textContent = tag;
      btn.addEventListener('click', () => {
        btn.classList.toggle('active');
        if (btn.classList.contains('active')) {
          selectedTags.push(tag);
        } else {
          selectedTags = selectedTags.filter(t => t !== tag);
        }
      });
      feedbackTags.appendChild(btn);
    }
  }

  function updateAgentUI(resp) {
    if (resp.agentThought) agentThoughtEl.textContent = resp.agentThought;
    if (resp.recentActions && resp.recentActions.length > 0) {
      actionLogEl.innerHTML = '';
      for (const action of resp.recentActions.slice(0, 8)) {
        const time = new Date(action.time).toLocaleTimeString();
        const div = document.createElement('div');
        div.className = 'action-log-item';
        div.innerHTML = `<span class="action-time">${time}</span> <span class="action-icon">${action.icon}</span> <span class="action-text">${action.text}</span> <span class="action-outcome">${action.outcome || ''}</span>`;
        actionLogEl.appendChild(div);
      }
      // Show feedback panel for recent reply actions
      const lastReply = resp.recentActions.find(a => a.icon === '💬' && a.outcome && a.outcome !== 'Failed');
      if (lastReply && (!lastReplyForFeedback || lastReplyForFeedback.time !== lastReply.time)) {
        lastReplyForFeedback = lastReply;
        feedbackPanel.style.display = 'block';
        feedbackReplyPreview.textContent = lastReply.outcome;
        feedbackCorrection.value = '';

        if (lastReply.postText) {
          const author = lastReply.authorHandle ? `<span class="post-author">@${lastReply.authorHandle}</span>` : '';
          feedbackPostText.innerHTML = author + escapeHtml(lastReply.postText.length > 180 ? lastReply.postText.slice(0, 180) + '...' : lastReply.postText);
        } else {
          feedbackPostText.textContent = '';
        }
        // Show bad tags by default (most useful for correcting replies)
        renderTags('bad');
      }
    } else {
      actionLogEl.innerHTML = '<div class="action-log-empty">No actions yet</div>';
      feedbackPanel.style.display = 'none';
      lastReplyForFeedback = null;
      selectedTags = [];
    }
    if (resp.actionCount !== undefined) {
      document.getElementById('actionCount').textContent = (resp.actionCount || 0) + ' total';
    }
  }

  function updateRLInfo(resp) {
    const modeEl = document.getElementById('modeBadge');
    const trendEl = document.getElementById('trendingBadge');
    const stratEl = document.getElementById('stratBadge');
    const winEl = document.getElementById('winRateBadge');
    if (modeEl) modeEl.textContent = resp.currentMode || '—';
    if (trendEl) trendEl.textContent = `Trends: ${resp.trendingTopics || 0}`;
    if (stratEl) {
      let stratText = `Strats: ${resp.strategyCount || 0}`;
      if (resp.accountCount) stratText += ` | Accts: ${resp.accountCount}`;
      stratEl.textContent = stratText;
    }
    if (winEl) {
      winEl.textContent = resp.currentHourRate !== null ? `Win: ${(resp.currentHourRate * 100).toFixed(0)}%` : 'Win: —';
    }
  }

  function updateLearning(prefs) {
    if (!prefs) {
      learningScore.textContent = '—';
      learningFill.style.width = '0%';
      learningDetails.textContent = 'No data yet — the agent learns as it runs';
      return;
    }
    const topicCount = Object.keys(prefs.topicWeights || {}).length;
    const authorCount = Object.keys(prefs.authorScores || {}).length;
    const likedCount = (prefs.likedReplies || []).length;
    const dislikedCount = (prefs.dislikedReplies || []).length;
    const correctionCount = (prefs.corrections || []).length;
    const archetypeCount = Object.keys(prefs.archetypeScores || {}).length;
    const totalSignals = topicCount + authorCount + likedCount + dislikedCount + correctionCount + archetypeCount;
    const progress = Math.min(100, totalSignals * 3);

    learningFill.style.width = progress + '%';
    learningScore.textContent = `${totalSignals} signals`;
    let details = `${topicCount} topics · ${authorCount} authors`;
    if (likedCount) details += ` · ${likedCount} 👍`;
    if (dislikedCount) details += ` · ${dislikedCount} 👎`;
    if (correctionCount) details += ` · ${correctionCount} ✏️`;
    if (archetypeCount) details += ` · ${archetypeCount} styles`;
    learningDetails.textContent = details;
  }

  async function loadStrategyReport() {
    try {
      const xTabs = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
      const tab = xTabs[0];
      if (!tab) return;
      chrome.tabs.sendMessage(tab.id, { action: 'getStrategyReport' }, (resp) => {
        if (chrome.runtime.lastError || !resp) return;
        const out = document.getElementById('strategyOutput');
        if (!out) return;
        if (!resp.strategies || resp.strategies.length === 0) {
          out.textContent = 'No strategy data yet. Run the bot to start learning.';
          return;
        }
        let html = '<table class="strategy-table"><tr><th>Strategy</th><th>Win Rate</th><th>Trials</th></tr>';
        for (const s of resp.strategies.slice(0, 10)) {
          const pct = (s.mean * 100).toFixed(0);
          html += `<tr><td>${s.key}</td><td>${pct}%</td><td>${s.count}</td></tr>`;
        }
        html += '</table>';
        if (resp.topAccounts && resp.topAccounts.length > 0) {
          html += '<div class="recent-title">Top responders:</div>';
          for (const a of resp.topAccounts.slice(0, 5)) {
            html += `<div class="recent-row">@${a.handle} — score ${(a.score * 100).toFixed(0)}% (${a.replies} replies back)</div>`;
          }
        }
        if (resp.history && resp.history.length > 0) {
          html += '<div class="recent-title">Recent engagements:</div>';
          for (const h of resp.history.slice(-5).reverse()) {
            const time = new Date(h.timestamp).toLocaleTimeString();
            html += `<div class="recent-row">${time} ${h.action} @${h.author} (${h.signature})</div>`;
          }
        }
        out.innerHTML = html;
      });
    } catch (e) {}
  }

  btnSave.addEventListener('click', async () => {
    btnSave.textContent = 'Saving...';
    btnSave.disabled = true;
    try {
      const apiKey = apiKeyInput.value.trim();
      if (!apiKey) { log('API key required'); btnSave.textContent = 'Save Limits'; btnSave.disabled = false; return; }
      if (!apiKey.startsWith('sk-')) { log('Key should start with sk-'); btnSave.textContent = 'Save Limits'; btnSave.disabled = false; return; }

      const config = {
        openaiKey: apiKey,
        model: document.getElementById('model').value,
        maxLikes: parseInt(document.getElementById('maxLikes').value) || 35,
        maxReplies: parseInt(document.getElementById('maxReplies').value) || 25,
        maxRetweets: parseInt(document.getElementById('maxRetweets').value) || 8,
        maxFollows: parseInt(document.getElementById('maxFollows').value) || 12,
        autopilot: autopilotToggle.checked,
      };
      await chrome.storage.local.set({ config });
      updateMaxLabels(config);
      const verify = await chrome.storage.local.get(['config']);
      if (verify.config?.openaiKey === apiKey) {
        log('Saved');
        btnSave.textContent = 'Saved ✓';
        setTimeout(() => { btnSave.textContent = 'Save Limits'; btnSave.disabled = false; }, 1500);
      } else {
        log('Save failed');
        btnSave.textContent = 'Save Limits'; btnSave.disabled = false;
      }
    } catch (e) {
      log('Save error: ' + e.message);
      btnSave.textContent = 'Save Limits'; btnSave.disabled = false;
    }
  });

  btnResetRL.addEventListener('click', async () => {
    if (!confirm('Erase ALL learned strategy data? This cannot be undone.')) return;
    try {
      await chrome.storage.local.remove(['strategyScores','engagementHistory','successfulReplies','rlBackup_v3','userPreferences','accountMemory']);
      log('Learning data reset. Bot starts fresh.');
    } catch (e) {
      log('Reset failed: ' + e.message);
    }
  });

  btnStart.addEventListener('click', async () => {
    try {
      let config = null;
      try {
        const data = await chrome.storage.local.get(['config']);
        config = data.config;
      } catch (e) {}

      if (!config?.openaiKey) {
        const keyFromInput = apiKeyInput.value.trim();
        if (keyFromInput && keyFromInput.startsWith('sk-')) {
          config = {
            openaiKey: keyFromInput,
            model: document.getElementById('model').value,
            maxLikes: parseInt(document.getElementById('maxLikes').value) || 35,
            maxReplies: parseInt(document.getElementById('maxReplies').value) || 25,
            maxRetweets: parseInt(document.getElementById('maxRetweets').value) || 8,
            maxFollows: parseInt(document.getElementById('maxFollows').value) || 12,
            autopilot: autopilotToggle.checked,
          };
          log('Using key from input');
        }
      }

      if (!config?.openaiKey) { log('No API key. Paste key and Save.'); return; }

      // Check if x.com tab exists (background will create one if not)
      const xTabs = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
      if (xTabs.length === 0) {
        log('No X tab found — background will create one');
      }

      chrome.runtime.sendMessage({ action: 'start', config }, (resp) => {
        if (chrome.runtime.lastError) {
          log('Start failed: ' + chrome.runtime.lastError.message);
          return;
        }
        log('🚀 ' + (resp?.status || 'Started'));
        updateUI(true, null, config);
      });
    } catch (e) {
      log('Start error: ' + e.message);
    }
  });

  btnStop.addEventListener('click', async () => {
    try {
      await chrome.storage.local.set({ isRunning: false, lastNavTime: 0 });
      chrome.runtime.sendMessage({ action: 'stop' }, (resp) => {
        if (chrome.runtime.lastError) {
          log('Stopped');
          updateUI(false, null);
          return;
        }
        log('Stopped');
        updateUI(false, null);
      });
    } catch (e) { log('Stop error: ' + e.message); }
  });

  // Feedback buttons
  async function sendFeedback(type) {
    if (!lastReplyForFeedback) return;
    btnGoodReply.disabled = true;
    btnBadReply.disabled = true;
    try {
      const correction = feedbackCorrection.value.trim();
      await chrome.runtime.sendMessage({
        action: 'userFeedback',
        feedback: type,
        replyText: lastReplyForFeedback.outcome,
        postText: lastReplyForFeedback.postText || lastReplyForFeedback.text || '',
        authorHandle: lastReplyForFeedback.authorHandle || '',
        archetype: lastReplyForFeedback.archetype || '',
        signature: lastReplyForFeedback.signature || '',
        tags: selectedTags,
        correction: correction,
      });
      feedbackPanel.style.display = 'none';
      lastReplyForFeedback = null;
      selectedTags = [];
      log(type === 'like' ? '👍 Marked as good reply' : '👎 Marked as bad reply — will learn from this');
    } catch (e) {
      log('Feedback error: ' + e.message);
    } finally {
      btnGoodReply.disabled = false;
      btnBadReply.disabled = false;
    }
  }

  btnGoodReply.addEventListener('click', () => sendFeedback('like'));
  btnBadReply.addEventListener('click', () => sendFeedback('dislike'));

  // Poll status every 2s — query the X tab directly, not the active tab
  setInterval(async () => {
    try {
      const xTabs = await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] });
      const tab = xTabs[0];
      if (!tab) return;
      if (tab.status === 'loading') return;
      chrome.tabs.sendMessage(tab.id, { action: 'getStatus' }, (resp) => {
        if (chrome.runtime.lastError) return;
        if (resp) {
          updateUI(resp.isRunning, resp.dailyStats, resp.config);
          updateRLInfo(resp);
          updateAgentUI(resp);
        }
      });
    } catch (e) {}
  }, 2000);

  document.querySelector('.strategy details')?.addEventListener('toggle', () => {
    loadStrategyReport();
  });

  loadConfig();
});
