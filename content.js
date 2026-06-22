// ═══════════════════════════════════════════════════════════════════
//  TUNYT X AGENT — Content Script (Jarvis Edition v2.0)
//  Self-improving bot that learns from outcomes AND user feedback.
//  Runs 24/7 via background alarms. Survives tab backgrounding.
// ═══════════════════════════════════════════════════════════════════

(() => {
  'use strict';

  // ─── Configuration ──────────────────────────────────────────────
  const CONFIG = {
    maxLikes: 35,
    maxReplies: 25,
    maxRetweets: 8,
    maxFollows: 12,
    replyProb: 0.65,
    retweetProb: 0.12,
    followProb: 0.15,
    minDelay: 3000,
    maxDelay: 9000,
    minScoreThreshold: 2.8,
    retweetMinScore: 5.5,        // ONLY exceptional posts get retweeted
    replyMinScore: 4.2,
    followMinScore: 4.0,
    trendingRefreshInterval: 30 * 60 * 1000,
    outcomeCheckInterval: 60 * 60 * 1000,
    maxPendingOutcomes: 200,
    warmUpMinutes: 5,            // Don't retweet in first 5 min
    activeHoursStart: 7,         // 7 AM IST
    activeHoursEnd: 24,          // 12 AM IST
    retweetReservePct: 0.25,     // Save 25% retweets for prime time
    primeTimeStart: 17,          // 5 PM IST = prime time
    primeTimeEnd: 22,            // 10 PM IST
  };

  // ─── Target Accounts ────────────────────────────────────────────
  const TARGET_ACCOUNTS = [
    'OpenAI','AnthropicAI','GoogleAI','DeepMind','MistralAI','Cohere',
    'vercel','supabase','stripe','Cloudflare','railway','flydotio',
    'Docker','GitHub','gitlab','terraform','TailwindCSS',
    'MongoDB','PostgreSQL','redisfeed','planetscaledata','clickhouse',
    'reactjs','nextjs','sveltejs','rustlang','golang','python',
    'sama','paulg','naval','garyvee','tobi','patrickc','dhh','levelsio',
    'ycombinator','sequoia','a16z','FoundersFund','khosla','bessemerVP','FirstRound','nfx','techstars',
    'rauchg','leeerob','t3dotgg','kelseyhightower','davidfowl','mxstbr','sarah_edo','cassidoo','swyx','ThePrimeagen',
    'eventbrite','luma','partiful','meetup',
    'nixxin','shridharven','rahulvohra','bhaviktweets',
  ];

  const FALLBACK_QUERIES = [
    'AI agents production ready','LLM inference cost','building RAG application','vector database comparison',
    'fine-tuning vs prompting','open source LLM','multi-modal AI startup',
    'developer experience matters','platform engineering','API design first principles','edge computing latency',
    'database connection pooling','read replicas vs caching','event sourcing architecture',
    'building in public startup','first 1000 users growth','product market fit metrics',
    'seed round pitch deck','solo founder mental health','hiring first engineer',
    'conference attendee experience','event check-in QR','hackathon registration platform',
    'payment gateway integration','fintech startup India',
  ];

  // ─── Topic Categories ───────────────────────────────────────────
  const APPROVED_CATEGORIES = {
    backend: ['postgres','postgresql','redis','mongodb','sql','database','query','index','latency','throughput','cache','caching','orm','connection pool','n+1','join','transaction','acid','replication'],
    devops: ['kubernetes','k8s','docker','terraform','ci/cd','cicd','deployment','pipeline','monitoring','observability','grafana','prometheus','helm','ansible','gitlab','github actions'],
    distributed: ['microservices','event-driven','cqrs','distributed','consistency','idempotency','saga','circuit breaker','message queue','kafka','rabbitmq','grpc','rpc','service mesh','istio'],
    startup: ['founder','startup','raising','investor','vc','venture capital','seed','series a','series b','burn rate','runway','mvp','product market fit','pmf','pivot','traction','revenue','saas','b2b'],
    infra: ['scaling','infrastructure','architecture','system design','load balancer','cdn','edge','serverless','lambda','cloudflare','aws','gcp','azure','bare metal','data center'],
    events: ['event','ticketing','rsvp','guest list','check-in','venue','festival','conference','hackathon','meetup','crowd','capacity','event tech','event management','event planning','event platform'],
    ai: ['llm','ai','machine learning','deep learning','neural network','model','openai','anthropic','gpt','claude','fine-tuning','rag','vector','embedding','transformer','llama','mistral','training data'],
    frontend: ['react','vue','svelte','nextjs','next.js','tailwind','css','spa','ssr','hydration','bundler','vite','webpack','esbuild','dom','virtual dom','component'],
    security: ['security','auth','oauth','jwt','encryption','vulnerability','penetration','zero trust','cve','xss','csrf','sql injection','firewall','waf','siem'],
    mobile: ['flutter','react native','ios','android','swift','kotlin','app store','mobile','pwa','reactnative'],
    finance: ['fintech','payment','payment gateway','stripe','transactions','finance','financial','banking','defi','blockchain infra','crypto infrastructure','trading','exchange','ledger','accounting'],
    data: ['data pipeline','etl','elt','data warehouse','snowflake','bigquery','databricks','apache spark','hadoop','data lake','streaming','real-time analytics','olap','data engineering'],
  };

  const BLOCKED_DOMAINS = {
    religious: ['god','jesus','christ','allah','bible','quran','church','temple','mosque','prayer','worship','blessed','amen','saint','guru','spiritual','divine','faith','religion','holy','salvation','prophet'],
    political: ['trump','biden','election','vote','democrat','republican','conservative','liberal','modi','putin','ukraine war','gaza','israel','palestine','parliament','senate','congress','policy','government'],
    sports: ['cricket','football','soccer','nba','nfl','ipl','fifa','world cup','match','score','player','team','league','tournament','championship','goal','wicket','basketball','tennis','golf'],
    entertainment: ['bollywood','hollywood','movie','film','actor','actress','celebrity','singer','song','album','netflix','spotify','concert','red carpet','award show','grammy','oscar','taylor swift','kpop','anime','manga'],
    lifestyle: ['fashion','outfit','makeup','skincare','hair','nails','tattoo','fitness','gym','workout','diet','keto','vegan','recipe','cooking','foodie','restaurant','travel','vacation','beach','hotel','flight'],
    generic_social: ['good morning','good night','happy birthday','selfie','family','baby','pet','dog','cat','meme','viral','trending for you','just posted','mood','vibes','motivation','inspiration','quote','quotes','mindset','gratitude','affirmation'],
    nsfw: ['onlyfans','nsfw','nude','porn','sex','adult','cam girl','sugar daddy'],
    scams: ['crypto airdrop','follow and retweet','giveaway','win free','buy followers','engagement pod','check my pinned','dm for promo','paid shoutout','whatsapp group link','telegram channel','investment opportunity','guaranteed returns'],
  };

  const BLOCKED_PATTERNS = [
    /follow\s+and\s+retweet/i, /giveaway/i, /win\s+free/i, /crypto\s+airdrop/i,
    /buy\s+followers/i, /engagement\s+pod/i, /check\s+my\s+pinned/i,
    /dm\s+for\s+promo/i, /paid\s+shoutout/i, /drop\s+your/i,
  ];

  const MIN_APPROVED_MATCHES = 2;
  const STRONG_MATCH_THRESHOLD = 3;

  // ─── Utilities ──────────────────────────────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  function today() { return new Date().toISOString().split('T')[0]; }
  function getHour() { return new Date().getHours(); }
  function isPrimeTime() { const h = getHour(); return h >= CONFIG.primeTimeStart && h < CONFIG.primeTimeEnd; }

  // ─── Runtime State ──────────────────────────────────────────────
  let isRunning = false;
  let dailyStats = { likes: 0, replies: 0, retweets: 0, follows: 0, errors: 0, date: today() };
  let engagedPosts = new Set();
  let config = { ...CONFIG };
  let currentMode = 'home';
  let modeCycleIndex = 0;
  let searchQueryIndex = 0;
  let targetAccountIndex = 0;
  let shuffledTargets = [];
  let shuffledQueries = [];
  let trendingTopics = [];
  let trendingLastFetch = 0;
  let strategyScores = {};
  let engagementHistory = [];
  let pendingOutcomes = [];
  let successfulReplies = [];
  let accountMemory = {};
  let timeOfDayStats = {};
  let topicPerformance = {};
  let userPreferences = {};
  let replyCache = []; // fallback replies when API is down
  let lastArchetypes = []; // track last 5 reply styles to avoid repetition
  let sessionStartTime = 0;
  let isWarmup = true;
  const ACCOUNT_COOLDOWN_MS = 20 * 60 * 1000;
  const STORAGE_VERSION = 3;
  const RL_BACKUP_KEY = 'rlBackup_v3';

  // ─── Content Analysis ───────────────────────────────────────────
  function countCategoryMatches(text, categorySet) {
    const t = text.toLowerCase();
    let total = 0;
    for (const [cat, keywords] of Object.entries(categorySet)) {
      let catCount = 0;
      for (const kw of keywords) { if (t.includes(kw.toLowerCase())) catCount++; }
      if (catCount > 0) total += catCount;
    }
    return total;
  }

  function countBlockedMatches(text) {
    const t = text.toLowerCase();
    let total = 0;
    for (const keywords of Object.values(BLOCKED_DOMAINS)) {
      for (const kw of keywords) { if (t.includes(kw.toLowerCase())) total++; }
    }
    return total;
  }

  function getApprovedCategories(text) {
    const t = text.toLowerCase();
    const results = [];
    for (const [cat, keywords] of Object.entries(APPROVED_CATEGORIES)) {
      let matchCount = 0;
      for (const kw of keywords) { if (t.includes(kw.toLowerCase())) matchCount++; }
      if (matchCount > 0) results.push({ category: cat, score: matchCount });
    }
    return results.sort((a, b) => b.score - a.score);
  }

  function isStrictlyRelevant(text) {
    const t = text.toLowerCase();
    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(text)) return { relevant: false, score: -1, topCategory: 'blacklisted', reason: 'blocked_pattern' };
    }
    const blockedMatches = countBlockedMatches(text);
    if (blockedMatches > 0) return { relevant: false, score: -1, topCategory: 'blocked', reason: 'blocked_domain' };
    if (text.length < 20) return { relevant: false, score: 0, topCategory: 'too_short', reason: 'too_short' };

    const approved = getApprovedCategories(text);
    const totalApprovedMatches = approved.reduce((sum, c) => sum + c.score, 0);
    const topCat = approved[0];
    if (!topCat) return { relevant: false, score: 0, topCategory: 'none', reason: 'no_approved_category' };

    const hasEnoughSignal = totalApprovedMatches >= MIN_APPROVED_MATCHES || topCat.score >= STRONG_MATCH_THRESHOLD;
    if (!hasEnoughSignal) return { relevant: false, score: topCat.score, topCategory: topCat.category, reason: 'weak_signal' };

    let score = topCat.score * 1.5;
    if (/help|how do|anyone know|struggling|what's the best|recommend/.test(t)) score += 1.0;
    if (/building|creating|working on|shipping|launched|shipped/.test(t)) score += 0.8;
    if (/production|at scale|concurrent users|throughput|latency|bottleneck/.test(t)) score += 1.0;
    if (/raising|seed|series a|investor|vc|funding|burn rate/.test(t)) score += 0.9;
    if (/broke|failed|crash|outage|nightmare|hell|chaos/.test(t)) score += 0.6;
    if (/\?/.test(t)) score += 0.4;

    if (text.length < 40) score -= 0.5;
    if (/^RT @/.test(text)) score -= 1.5;
    if (text.includes('#') && text.split('#').length > 4) score -= 0.5;

    // User preference boost
    const up = userPreferences;
    if (up.topicWeights) {
      for (const cat of approved) {
        if (up.topicWeights[cat.category] > 0.6) score += 0.4;
        else if (up.topicWeights[cat.category] < 0.2) score -= 0.2;
      }
    }

    score = Math.max(0, Math.round(score * 10) / 10);
    if (score < CONFIG.minScoreThreshold) return { relevant: false, score, topCategory: topCat.category, reason: 'below_threshold' };
    return { relevant: true, score, topCategory: topCat.category, reason: 'approved' };
  }

  function getPostSignature(post) {
    const cats = getTopicCategories(post.text);
    const topCat = cats[0]?.category || 'general';
    const t = post.text.toLowerCase();
    let intent = 'share';
    if (/\?|how do|anyone know|help|struggling/.test(t)) intent = 'question';
    else if (/hate|suck|broke|nightmare|hell|chaos/.test(t)) intent = 'vent';
    else if (/launched|shipped|milestone|growth|revenue/.test(t)) intent = 'win';
    return `${topCat}:${intent}`;
  }

  function getTopicCategories(text) { return getApprovedCategories(text); }

  // ─── Storage & Persistence ──────────────────────────────────────
  async function loadState() {
    try {
      const keys = [
        'engagedPosts','dailyStats','config','isRunning','currentMode','modeCycleIndex',
        'searchQueryIndex','shuffledQueries','trendingTopics','trendingLastFetch',
        'strategyScores','accountMemory','engagementHistory','pendingOutcomes',
        'successfulReplies','timeOfDayStats','topicPerformance','userPreferences',
        'targetAccountIndex','shuffledTargets','homeScrollCount','storageVersion'
      ];
      let data = await chrome.storage.local.get(keys);

      if (!data.strategyScores && !data.engagementHistory) {
        const backup = await chrome.storage.local.get([RL_BACKUP_KEY]);
        if (backup[RL_BACKUP_KEY]) data = { ...data, ...backup[RL_BACKUP_KEY] };
      }

      if (data.dailyStats) dailyStats = data.dailyStats;
      if (data.config) config = { ...CONFIG, ...data.config };
      if (data.strategyScores && Object.keys(data.strategyScores).length > 0) strategyScores = data.strategyScores;
      if (data.engagementHistory && data.engagementHistory.length > 0) engagementHistory = data.engagementHistory.slice(-500);
      if (data.successfulReplies && data.successfulReplies.length > 0) successfulReplies = data.successfulReplies.slice(-50);
      if (data.pendingOutcomes) pendingOutcomes = data.pendingOutcomes.slice(-CONFIG.maxPendingOutcomes);
      if (data.accountMemory && Object.keys(data.accountMemory).length > 0) accountMemory = data.accountMemory;
      if (data.timeOfDayStats) timeOfDayStats = data.timeOfDayStats;
      if (data.topicPerformance) topicPerformance = data.topicPerformance;
      if (data.userPreferences) userPreferences = data.userPreferences;

      if (data.engagedPosts) engagedPosts = new Set(data.engagedPosts);
      if (data.currentMode) currentMode = data.currentMode;
      if (data.modeCycleIndex !== undefined) modeCycleIndex = data.modeCycleIndex;
      if (data.searchQueryIndex !== undefined) searchQueryIndex = data.searchQueryIndex;
      if (data.targetAccountIndex !== undefined) targetAccountIndex = data.targetAccountIndex;
      if (data.shuffledTargets) shuffledTargets = data.shuffledTargets;
      if (data.shuffledQueries) shuffledQueries = data.shuffledQueries;
      if (data.trendingTopics) trendingTopics = data.trendingTopics;
      if (data.trendingLastFetch) trendingLastFetch = data.trendingLastFetch;

      const isNewDay = dailyStats.date !== today();
      if (isNewDay) {
        dailyStats = { likes: 0, replies: 0, retweets: 0, follows: 0, errors: 0, date: today() };
        engagedPosts.clear();
        searchQueryIndex = 0; targetAccountIndex = 0; modeCycleIndex = 0;
        currentMode = 'home'; shuffledQueries = []; shuffledTargets = [];
        pendingOutcomes = [];
        await saveState();
      }

      if (!config.openaiKey) console.warn('[Tunyt] No OpenAI API key. Open popup → paste key → Start.');
      console.log('[Tunyt] State loaded:', { strategies: Object.keys(strategyScores).length, history: engagementHistory.length, patterns: successfulReplies.length });
    } catch (e) {
      console.error('[Tunyt] CRITICAL loadState failed:', e.message);
    }
  }

  async function saveState() {
    const payload = {
      engagedPosts: Array.from(engagedPosts), dailyStats, config, isRunning,
      currentMode, modeCycleIndex, searchQueryIndex, shuffledQueries,
      trendingTopics, trendingLastFetch, strategyScores, accountMemory,
      timeOfDayStats, topicPerformance, userPreferences,
      targetAccountIndex, shuffledTargets,
      engagementHistory: engagementHistory.slice(-500),
      pendingOutcomes: pendingOutcomes.slice(-CONFIG.maxPendingOutcomes),
      successfulReplies: successfulReplies.slice(-50),
      storageVersion: STORAGE_VERSION, savedAt: Date.now(),
    };
    try {
      await chrome.storage.local.set(payload);
      const backup = {
        strategyScores, accountMemory, timeOfDayStats, topicPerformance,
        userPreferences,
        engagementHistory: engagementHistory.slice(-500),
        successfulReplies: successfulReplies.slice(-50),
        pendingOutcomes: pendingOutcomes.slice(-CONFIG.maxPendingOutcomes),
        backedUpAt: Date.now(),
      };
      await chrome.storage.local.set({ [RL_BACKUP_KEY]: backup });
    } catch (e) {
      console.error('[Tunyt] saveState failed:', e.message);
      if (e.message?.includes('quota')) {
        try {
          await chrome.storage.local.set({
            ...payload,
            engagementHistory: engagementHistory.slice(-100),
            successfulReplies: successfulReplies.slice(-20),
          });
        } catch (e2) {}
      }
    }
  }

  // ─── RL Engine ──────────────────────────────────────────────────
  function getStrategyKey(action, signature) { return `${action}:${signature}`; }

  function getStrategyScore(action, signature) {
    const key = getStrategyKey(action, signature);
    const s = strategyScores[key];
    if (!s) return { alpha: 1, beta: 1, mean: 0.5, count: 0, ewma: 0.5 };
    const ewma = Math.max(0.05, Math.min(0.95, s.ewma));
    const strength = Math.min(s.count, 20);
    return { alpha: ewma * strength + 1, beta: (1 - ewma) * strength + 1, mean: ewma, count: s.count, ewma };
  }

  function sampleBeta(alpha, beta) {
    const x = sampleGamma(alpha, 1);
    const y = sampleGamma(beta, 1);
    return x / (x + y);
  }

  function sampleGamma(shape, scale) {
    if (shape < 1) return sampleGamma(1 + shape, scale) * Math.pow(Math.random(), 1 / shape);
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    while (true) {
      let x, v;
      do { x = randNormal(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = Math.random();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v * scale;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v * scale;
    }
  }

  function randNormal() {
    const u1 = Math.random(), u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function thompsonSample(scores) {
    let bestAction = null, bestSample = -1;
    for (const [action, score] of Object.entries(scores)) {
      const sample = sampleBeta(score.alpha, score.beta);
      const explorationBonus = score.count < 3 ? 0.25 : score.count < 8 ? 0.1 : 0;
      const finalScore = sample + explorationBonus + (score.boost || 0);
      if (finalScore > bestSample) { bestSample = finalScore; bestAction = action; }
    }
    return bestAction;
  }

  const EWMA_ALPHA = 0.3;
  function updateStrategy(action, signature, success) {
    const key = getStrategyKey(action, signature);
    if (!strategyScores[key]) strategyScores[key] = { successes: 0, failures: 0, count: 0, ewma: 0.5, lastUpdate: Date.now() };
    const s = strategyScores[key];
    if (success) s.successes++; else s.failures++;
    s.count++;
    s.ewma = EWMA_ALPHA * (success ? 1 : 0) + (1 - EWMA_ALPHA) * s.ewma;
    s.lastUpdate = Date.now();
  }

  function updateStrategyOutcome(action, signature, gotResponse) {
    const key = getStrategyKey(action, signature);
    if (!strategyScores[key]) return;
    const s = strategyScores[key];
    if (gotResponse) { s.successes += 2; s.ewma = EWMA_ALPHA * 1 + (1 - EWMA_ALPHA) * s.ewma; }
    else { s.failures += 1; s.ewma = EWMA_ALPHA * 0 + (1 - EWMA_ALPHA) * s.ewma; }
    s.lastUpdate = Date.now();
  }

  function recordEngagement(post, action, replyText, context) {
    const entry = {
      id: `${post.id}_${action}_${Date.now()}`, postId: post.id, author: post.authorHandle,
      action, postText: post.text.slice(0, 300), replyText: replyText ? replyText.slice(0, 300) : null,
      signature: getPostSignature(post), categories: getTopicCategories(post.text).map(c => c.category),
      score: context.score, persona: context.persona, timestamp: Date.now(), url: location.href,
    };
    engagementHistory.push(entry);
    if (action === 'reply' && replyText) {
      successfulReplies.push({ postText: post.text.slice(0, 200), replyText: replyText.slice(0, 280), signature: entry.signature, author: post.authorHandle, timestamp: Date.now() });
      replyCache.push({ postText: post.text.slice(0, 100), replyText: replyText.slice(0, 200), signature: entry.signature, timestamp: Date.now() });
      if (replyCache.length > 30) replyCache = replyCache.slice(-30);
    }
    if (action === 'reply' || action === 'retweet') {
      pendingOutcomes.push({ postId: post.id, action, author: post.authorHandle, signature: entry.signature, replyText: replyText ? replyText.slice(0, 200) : null, timestamp: Date.now(), checked: false, gotResponse: false });
    }
  }

  // ─── Outcome Tracking ───────────────────────────────────────────
  async function checkOutcomes() {
    const now = Date.now();
    const checkWindow = 60 * 60 * 1000;
    const unchecked = pendingOutcomes.filter(o => !o.checked && (now - o.timestamp) < checkWindow);
    if (unchecked.length === 0) return;

    const articles = document.querySelectorAll("article[data-testid='tweet']");
    const foundAuthors = new Set();

    for (const article of articles) {
      const userLinks = article.querySelectorAll("a[role='link'][href^='/']");
      let authorHandle = '';
      for (const ul of userLinks) {
        const h = ul.getAttribute('href');
        if (h && h.replace(/^\//, '').split('/').length === 1) { authorHandle = h.replace('/', ''); break; }
      }
      if (!authorHandle) continue;
      const match = unchecked.find(o => o.author.toLowerCase() === authorHandle.toLowerCase());
      if (match) {
        match.checked = true; match.gotResponse = true; foundAuthors.add(authorHandle);
        updateStrategyOutcome(match.action, match.signature, true);
        if (!accountMemory[authorHandle]) accountMemory[authorHandle] = { repliesGot: 0, likesGot: 0, followsGot: 0, engagements: 0, score: 0.5, lastSeen: now };
        const mem = accountMemory[authorHandle];
        if (match.action === 'reply') mem.repliesGot++;
        mem.engagements++; mem.lastSeen = now;
        const hour = new Date(match.timestamp).getHours();
        if (!timeOfDayStats[hour]) timeOfDayStats[hour] = { attempts: 0, responses: 0 };
        timeOfDayStats[hour].responses++;
        const topic = match.signature.split(':')[0] || 'general';
        if (!topicPerformance[topic]) topicPerformance[topic] = { attempts: 0, responses: 0 };
        topicPerformance[topic].responses++;
      }
    }

    for (const o of unchecked) {
      if (!o.checked) {
        o.checked = true;
        const hour = new Date(o.timestamp).getHours();
        if (!timeOfDayStats[hour]) timeOfDayStats[hour] = { attempts: 0, responses: 0 };
        timeOfDayStats[hour].attempts++;
        const topic = o.signature.split(':')[0] || 'general';
        if (!topicPerformance[topic]) topicPerformance[topic] = { attempts: 0, responses: 0 };
        topicPerformance[topic].attempts++;
      }
    }
    pendingOutcomes = pendingOutcomes.filter(o => (now - o.timestamp) < 24 * 60 * 60 * 1000);
  }

  function pruneDeadStrategies() {
    const now = Date.now();
    const week = 7 * 24 * 60 * 60 * 1000;
    let pruned = 0;
    for (const [key, s] of Object.entries(strategyScores)) {
      if ((now - s.lastUpdate) > week && s.count >= 5 && s.ewma < 0.2) { delete strategyScores[key]; pruned++; }
    }
    if (pruned > 0) console.log(`[Tunyt] Pruned ${pruned} dead strategies`);
  }

  function updateAccountScores() {
    const now = Date.now();
    for (const [handle, mem] of Object.entries(accountMemory)) {
      const daysSince = (now - mem.lastSeen) / (24 * 60 * 60 * 1000);
      const timeDecay = Math.exp(-daysSince / 14);
      const responseRate = mem.engagements > 0 ? (mem.repliesGot + mem.likesGot * 0.5) / mem.engagements : 0;
      mem.score = Math.max(0.1, Math.min(0.95, responseRate * timeDecay));
    }
  }

  function boostExploration() {
    for (const s of Object.values(strategyScores)) {
      if (s.count < 3) s.ewma = Math.max(s.ewma, 0.45);
    }
  }

  // ─── Smart Retweet Budget ───────────────────────────────────────
  function canRetweetNow() {
    if (isWarmup) return false; // Still warming up
    const hour = getHour();
    if (hour < CONFIG.activeHoursStart || hour >= CONFIG.activeHoursEnd) return false;

    // Reserve retweets for prime time
    const totalAllowed = config.maxRetweets;
    const used = dailyStats.retweets;
    const reserve = Math.floor(totalAllowed * CONFIG.retweetReservePct);
    const availableForRegular = totalAllowed - reserve;

    if (isPrimeTime()) {
      // In prime time, we can use our reserve
      return used < totalAllowed;
    }
    // Outside prime time, only use non-reserve portion
    return used < availableForRegular;
  }

  function shouldRetweetPost(score, authorHandle) {
    if (!canRetweetNow()) return false;
    if (score < CONFIG.retweetMinScore) return false;
    // Target accounts get a pass with slightly lower score
    const isTarget = TARGET_ACCOUNTS.some(h => h.toLowerCase() === authorHandle.toLowerCase());
    if (isTarget && score >= 4.5) return true;
    // High-engagement accounts get priority
    const mem = accountMemory[authorHandle.toLowerCase()];
    if (mem && mem.score > 0.6 && score >= 5.0) return true;
    return score >= CONFIG.retweetMinScore;
  }

  // ─── Dynamic Post Scoring ───────────────────────────────────────
  function scorePost(text, authorHandle = '') {
    const relevance = isStrictlyRelevant(text);
    if (!relevance.relevant) return { score: relevance.score, persona: 'none', signature: relevance.topCategory, categories: [] };

    const categories = getTopicCategories(text);
    let score = relevance.score;

    if (authorHandle && !/bot|spam|promo/i.test(authorHandle)) score += 0.2;

    // RL account memory boost
    if (authorHandle && accountMemory[authorHandle.toLowerCase()]) {
      const mem = accountMemory[authorHandle.toLowerCase()];
      if (mem.score > 0.6) score += 0.5;
      else if (mem.score > 0.3) score += 0.2;
    }

    // User preference boost for authors
    if (authorHandle && userPreferences?.authorScores?.[authorHandle.toLowerCase()]) {
      score += userPreferences.authorScores[authorHandle.toLowerCase()] * 0.5;
    }

    if (categories.length > 0) {
      const topCat = categories[0].category;
      const likeScore = getStrategyScore('like', `${topCat}:share`).mean;
      const replyScore = getStrategyScore('reply', `${topCat}:share`).mean;
      const avgSuccess = (likeScore + replyScore) / 2;
      if (avgSuccess > 0.6) score += 0.3;
      if (avgSuccess < 0.3) score -= 0.3;
    }

    score = Math.max(0, Math.round(score * 10) / 10);

    const adityaCats = ['backend','devops','distributed','infra','startup','ai','security','data','finance'];
    const tunytCats = ['events'];
    let adityaScore = 0, tunytScore = 0;
    for (const c of categories) {
      if (adityaCats.includes(c.category)) adityaScore += c.score;
      if (tunytCats.includes(c.category)) tunytScore += c.score;
    }
    let persona = 'hybrid';
    if (adityaScore > tunytScore * 1.5) persona = 'aditya';
    else if (tunytScore > adityaScore * 1.5) persona = 'tunyt';

    const signature = getPostSignature({ text });
    const intent = signature.split(':')[1] || 'share';
    return { score, persona, signature, intent, categories: categories.map(c => c.category) };
  }

  // ─── DOM Helpers ────────────────────────────────────────────────
  async function findPosts() {
    const articles = document.querySelectorAll("article[data-testid='tweet']");
    const posts = [];
    for (const article of articles) {
      try {
        const linkEl = article.querySelector("a[href*='/status/']");
        if (!linkEl) continue;
        const postId = linkEl.getAttribute('href').split('/status/')[1]?.split('?')[0];
        if (!postId || engagedPosts.has(postId)) continue;

        const userLinks = article.querySelectorAll("a[role='link'][href^='/']");
        let authorHandle = '';
        for (const ul of userLinks) {
          const h = ul.getAttribute('href');
          if (h && h.replace(/^\//, '').split('/').length === 1) { authorHandle = h.replace('/', ''); break; }
        }

        const textEl = article.querySelector("div[data-testid='tweetText']");
        const text = textEl ? textEl.innerText : '';
        if (!text || text.length < 5) continue;

        const likeCount = extractCount(article, "button[data-testid='like']");
        const replyCount = extractCount(article, "button[data-testid='reply']");
        const retweetCount = extractCount(article, "button[data-testid='retweet']");

        // Detect if already liked/retweeted by us
        const likeBtn = article.querySelector("button[data-testid='like']");
        const retweetBtn = article.querySelector("button[data-testid='retweet']");
        const alreadyLiked = likeBtn?.getAttribute('aria-pressed') === 'true' || likeBtn?.getAttribute('data-testid') === 'unlike';
        const alreadyRetweeted = retweetBtn?.getAttribute('aria-pressed') === 'true';

        posts.push({ id: postId, authorHandle, text, element: article, likes: likeCount, replies: replyCount, retweets: retweetCount, alreadyLiked, alreadyRetweeted });
      } catch (e) {}
    }
    return posts;
  }

  function extractCount(article, selector) {
    try {
      const btn = article.querySelector(selector);
      if (!btn) return 0;
      const text = btn.innerText?.replace(/,/g, '');
      const num = parseFloat(text);
      if (text?.includes('K')) return num * 1000;
      if (text?.includes('M')) return num * 1000000;
      return isNaN(num) ? 0 : num;
    } catch (e) { return 0; }
  }

  async function likePost(article) {
    const btn = article.querySelector("button[data-testid='like']");
    if (!btn) return false;
    if (btn.getAttribute('aria-pressed') === 'true') return true;
    btn.scrollIntoView({ behavior: 'instant', block: 'center' });
    await sleep(rand(500, 1000));
    btn.click();
    await sleep(rand(800, 1500));
    return true;
  }

  async function retweetPost(article) {
    const btn = article.querySelector("button[data-testid='retweet']");
    if (!btn) return false;
    if (btn.getAttribute('aria-pressed') === 'true') return true;
    btn.scrollIntoView({ behavior: 'instant', block: 'center' });
    await sleep(rand(500, 1000));
    btn.click();
    await sleep(rand(1000, 1800));

    let repostOption = document.querySelector("div[data-testid='retweetConfirm']");
    if (!repostOption) {
      repostOption = Array.from(document.querySelectorAll("div[role='menuitem']")).find(el => {
        const txt = el.textContent.toLowerCase();
        return txt.includes('repost') || txt.includes('retweet');
      });
    }
    if (repostOption) {
      repostOption.click();
      await sleep(rand(1200, 2000));
      return true;
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return false;
  }

  // ─── Follow Engine (FIXED) ──────────────────────────────────────
  async function followUser(article) {
    // Strategy 1: Follow button inside article (rare on home feed)
    let followBtn = article.querySelector("button[data-testid='follow']") ||
                    article.querySelector("button[aria-label*='Follow @']");
    if (followBtn) {
      followBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await sleep(rand(400, 1200));
      followBtn.click();
      await sleep(rand(800, 1500));
      return true;
    }
    return false;
  }

  async function followFromProfile() {
    // Called when we're on a profile page. Look for the main follow button.
    // X puts the follow button in the profile header area.
    const selectors = [
      "button[data-testid='follow']",
      "button[data-testid='userFollow']",
      "div[data-testid='placementTracking'] button[data-testid='follow']",
      "div[role='button'][aria-label*='Follow']",
      "button[aria-label^='Follow @']",
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn) {
        // Make sure it's not "Following" or "Unfollow"
        const text = (btn.innerText || btn.getAttribute('aria-label') || '').toLowerCase();
        if (text.includes('following') || text.includes('unfollow')) {
          console.log('[Tunyt] Already following this account');
          return 'already_following';
        }
        btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(rand(400, 1000));
        btn.click();
        await sleep(rand(800, 1500));
        return true;
      }
    }
    return false;
  }

  async function unfollowFromProfile() {
    // For testing/undo
    const btn = document.querySelector("button[data-testid='unfollow']") ||
                document.querySelector("button[aria-label*='Unfollow']");
    if (btn) { btn.click(); await sleep(800); return true; }
    return false;
  }

  // ─── Reply Engine (FIXED + ROBUST) ──────────────────────────────
  async function replyToPost(article, text) {
    console.log('[Tunyt] [REPLY] Starting reply pipeline, text="' + text.slice(0,30) + '..."');
    const replyBtn = article.querySelector("button[data-testid='reply']");
    if (!replyBtn) { console.log('[Tunyt] [REPLY] No reply button found'); return false; }
    if (replyBtn.getAttribute('aria-label')?.includes('Replying')) { console.log('[Tunyt] [REPLY] Already replying'); return false; }

    // Instant scroll — smooth scroll delays the click
    replyBtn.scrollIntoView({ behavior: 'instant', block: 'center' });
    await sleep(rand(800, 1500));
    replyBtn.click();
    console.log('[Tunyt] [REPLY] Clicked reply button');
    await sleep(rand(3000, 5000));

    // Find reply modal with retry — X sometimes uses layers, not just dialog role
    let modal = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      modal = document.querySelector("div[role='dialog']") ||
              document.querySelector("[aria-modal='true']") ||
              document.querySelector("div[data-testid='tweetTextarea_0']")?.closest('div[role="dialog"]') ||
              document.querySelector("div[data-testid='tweetTextarea_0']")?.closest('div[aria-modal="true"]') ||
              document.querySelector("div[data-testid='tweetTextarea_0']")?.closest('div[data-testid="sheetDialog"]') ||
              document.querySelector("div[data-testid='tweetTextarea_0']")?.closest('div[class*="r-"][class*="layer"]') ||
              document.querySelector("div[aria-labelledby]"); // sometimes modals use this
      if (modal) break;
      await sleep(1000);
    }

    if (!modal) {
      console.log('[Tunyt] [REPLY] Reply modal not found after retries — trying second click');
      replyBtn.click();
      await sleep(3000);
      modal = document.querySelector("div[role='dialog']") || document.querySelector("[aria-modal='true']");
      if (!modal) {
        console.log('[Tunyt] [REPLY] Still no modal — aborting');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await sleep(500);
        return false;
      }
    }
    console.log('[Tunyt] [REPLY] Modal found');

    // Find compose box inside modal
    let compose = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      compose = modal.querySelector("div[data-testid='tweetTextarea_0']") ||
                modal.querySelector("[contenteditable='true'][role='textbox']") ||
                modal.querySelector("div[contenteditable='true']") ||
                modal.querySelector("[data-text='true']")?.parentElement?.querySelector("[contenteditable='true']") ||
                modal.querySelector("textarea") ||
                Array.from(modal.querySelectorAll("[contenteditable='true']")).find(el => el.getAttribute('role') === 'textbox');
      if (compose) break;
      await sleep(1000);
    }

    if (!compose) {
      console.log('[Tunyt] [REPLY] Compose box not found inside reply modal');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(500);
      return false;
    }
    console.log('[Tunyt] [REPLY] Compose box found');

    // Type the text using multiple strategies
    let typed = false;
    const verifyTyped = () => {
      const modalText = (modal.innerText || modal.textContent || '');
      return modalText.includes(text.slice(0, 12)) || modalText.length >= text.length * 0.7;
    };

    // Strategy 1: Draft.js hidden textarea
    const textarea = findDraftTextarea(compose);
    if (textarea) {
      console.log('[Tunyt] [REPLY] Using Draft.js textarea');
      textarea.focus();
      textarea.value = text;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(rand(600, 1200));
      typed = verifyTyped();
    }

    // Strategy 2: execCommand on contenteditable
    if (!typed) {
      console.log('[Tunyt] [REPLY] Using execCommand strategy');
      compose.focus();
      compose.click();
      await sleep(500);
      document.execCommand('selectAll', false, null);
      await sleep(200);
      document.execCommand('insertText', false, text);
      await sleep(rand(600, 1200));
      typed = verifyTyped();
    }

    // Strategy 3: Type character by character with InputEvent
    if (!typed) {
      console.log('[Tunyt] [REPLY] Using char-by-char typing');
      compose.focus();
      for (const char of text) {
        const eventOpts = { key: char, bubbles: true, cancelable: true };
        compose.dispatchEvent(new KeyboardEvent('keydown', eventOpts));
        compose.dispatchEvent(new InputEvent('beforeinput', { data: char, inputType: 'insertText', bubbles: true }));
        compose.dispatchEvent(new InputEvent('input', { data: char, inputType: 'insertText', bubbles: true }));
        compose.dispatchEvent(new KeyboardEvent('keyup', eventOpts));
        await sleep(rand(20, 50));
      }
      await sleep(rand(800, 1200));
      typed = verifyTyped();
    }

    // Strategy 4: Clipboard paste fallback
    if (!typed) {
      console.log('[Tunyt] [REPLY] Using clipboard paste fallback');
      try {
        const original = await navigator.clipboard.readText().catch(() => '');
        await navigator.clipboard.writeText(text);
        compose.focus();
        document.execCommand('paste');
        await sleep(rand(800, 1200));
        if (original) await navigator.clipboard.writeText(original);
        typed = verifyTyped();
      } catch (e) {
        console.log('[Tunyt] [REPLY] Clipboard fallback failed:', e.message);
      }
    }

    if (!typed) {
      console.log('[Tunyt] [REPLY] All typing strategies failed — aborting');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(500);
      return false;
    }

    compose.blur();
    await sleep(400);
    compose.focus();
    await sleep(800);

    // Find and click post button
    let postBtn = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      postBtn = modal.querySelector("button[data-testid='tweetButton']") ||
                modal.querySelector("button[data-testid='tweetButtonInline']") ||
                modal.querySelector("div[data-testid='tweetButton']") ||
                Array.from(modal.querySelectorAll('button, div[role="button"]')).find(b => {
                  const t = (b.innerText || b.textContent || '').toLowerCase();
                  return (t.includes('post') || t.includes('reply') || t.includes('tweet') || t.includes('repost') || t.includes('send')) && !b.disabled;
                });
      if (postBtn && !postBtn.disabled) break;
      await sleep(800);
    }

    if (postBtn && !postBtn.disabled) {
      console.log('[Tunyt] [REPLY] Post button found — clicking');
      postBtn.scrollIntoView({ behavior: 'instant', block: 'center' });
      await sleep(rand(600, 1200));
      postBtn.click();
      await sleep(rand(4000, 6000));
      console.log('[Tunyt] [REPLY] Reply sent successfully');
      return true;
    }

    console.log('[Tunyt] [REPLY] Post button not found or disabled');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(800);
    return false;
  }

  function findDraftTextarea(composeBox) {
    const container = composeBox.closest('[data-testid="tweetTextarea_0"]') ||
                      composeBox.closest('div[role="textbox"]')?.parentElement ||
                      composeBox.parentElement;
    if (!container) return null;
    const textareas = container.querySelectorAll('textarea');
    for (const ta of textareas) {
      const style = window.getComputedStyle(ta);
      if (style.position === 'absolute' || parseFloat(style.opacity) < 0.5) return ta;
    }
    const allTAs = document.querySelectorAll('textarea');
    for (const ta of allTAs) {
      const style = window.getComputedStyle(ta);
      if (style.position === 'absolute' && (parseInt(style.left) < -100 || parseInt(style.top) < -100)) return ta;
    }
    return null;
  }

  // ─── Reply Archetype Engine ─────────────────────────────────────
  function pickReplyArchetype(postText, authorHandle, intent) {
    const t = postText.toLowerCase();
    const author = authorHandle.toLowerCase();

    // Don't roast big accounts or target accounts (be respectful)
    const isBigAccount = TARGET_ACCOUNTS.some(h => h.toLowerCase() === author);
    const canRoast = !isBigAccount;

    // Detect roastable content
    const isBadTake = /vs\s+|better than|worse than|always use|never use|everyone should|obviously/i.test(postText);
    const isDramatic = /nightmare|hell|broke everything|disaster|worst day|literally dying/i.test(t);
    const isObvious = /hot take:|unpopular opinion:|controversial but/i.test(t);
    const isWin = /launched|shipped|milestone|growth|revenue|profit|raised|funding/i.test(t);
    const isQuestion = /\?|how do|what's the best|should i|anyone know|recommend/i.test(t);
    const isJoke = /lol|lmao|😂|haha|funny|meme/i.test(t);

    // Score each archetype
    const scores = {
      SHORT: 2, // short punchy replies
      ROAST: canRoast && (isBadTake || isObvious) ? 3 : 0,
      HOT_TAKE: isBadTake ? 2 : 0,
      TEASE: canRoast && isDramatic ? 3 : 0,
      UNDERHYPE: isWin ? 3 : 0,
      STORY: (intent === 'share' || intent === 'vent') ? 1 : 0,
      FOLLOW_UP: isQuestion ? 2 : 0,
      ADD_JOKE: isJoke ? 3 : 0,
      AGREE_DEEP: 1,
    };

    // Boost SHORT for simple reactions
    if (intent === 'vent' || intent === 'win' || isJoke) scores.SHORT += 2;

    // Boost STORY for tech-heavy posts
    const techDensity = extractKeywords(postText).length;
    if (techDensity >= 2) { scores.STORY += 2; scores.SHORT -= 1; }

    // Penalize recent archetypes to force variety
    for (const recent of lastArchetypes) {
      if (scores[recent] !== undefined) scores[recent] -= 2;
    }

    // Apply user preference archetype scores
    const up = userPreferences;
    if (up?.archetypeScores) {
      for (const [arch, score] of Object.entries(scores)) {
        const pref = up.archetypeScores[arch];
        if (pref !== undefined) {
          // Strong penalty for disliked archetypes, mild boost for liked
          if (pref < 0.3) scores[arch] -= 3;
          else if (pref < 0.5) scores[arch] -= 1;
          else if (pref > 0.7) scores[arch] += 0.5;
        }
      }
    }

    // Pick highest scoring archetype
    let best = 'AGREE_DEEP';
    let bestScore = -999;
    for (const [arch, score] of Object.entries(scores)) {
      if (score > bestScore) { bestScore = score; best = arch; }
    }

    // Track for diversity
    lastArchetypes.push(best);
    if (lastArchetypes.length > 5) lastArchetypes.shift();

    console.log('[Tunyt] Archetype picked:', best, 'scores:', scores);
    return best;
  }

  // ─── AI Reply Generation ────────────────────────────────────────
  async function generateAIReply(postText, authorHandle, persona, signature, intent = 'share') {
    const archetype = pickReplyArchetype(postText, authorHandle, intent);
    try {
      let relevantExamples = successfulReplies
        .filter(r => r.signature === signature || signature.includes(r.signature.split(':')[0]))
        .sort((a, b) => {
          const scoreA = accountMemory[a.author]?.score || 0;
          const scoreB = accountMemory[b.author]?.score || 0;
          return scoreB - scoreA;
        })
        .slice(0, 2);

      // Include user corrections (bad reply → good reply) as strong positive examples
      if (userPreferences?.corrections?.length > 0) {
        const recentCorrections = userPreferences.corrections.slice(-5);
        for (const c of recentCorrections) {
          // Only include if the post topic is similar
          if (c.postText && postText.toLowerCase().includes(c.postText.toLowerCase().slice(0, 30)) ||
              c.signature === signature ||
              (c.archetype && c.archetype === archetype)) {
            relevantExamples.push({ postText: c.postText, replyText: c.goodReply });
          }
        }
      }

      if (userPreferences?.likedReplies?.length > 0) {
        const userStyle = userPreferences.likedReplies.slice(-3);
        relevantExamples = [...relevantExamples, ...userStyle.map(u => ({ postText: u.postText, replyText: u.text }))];
      }

      // Add disliked replies as negative examples (what NOT to do)
      let negativeExamples = [];
      if (userPreferences?.dislikedReplies?.length > 0) {
        const recentDisliked = userPreferences.dislikedReplies.slice(-5);
        for (const d of recentDisliked) {
          if (d.archetype === archetype || d.signature === signature) {
            negativeExamples.push({ postText: d.postText, replyText: d.text });
          }
        }
      }

      const resp = await chrome.runtime.sendMessage({
        action: 'generateReply', postText, authorHandle, persona, signature, intent, archetype,
        examples: relevantExamples.map(r => ({ post: r.postText, reply: r.replyText })),
        negativeExamples: negativeExamples.map(r => ({ post: r.postText, reply: r.replyText })),
      });

      if (resp && resp.success) return { reply: resp.reply, archetype };
      if (resp && resp.error) console.error('[Tunyt] AI reply failed:', resp.error);
      return { reply: getFallbackReply(postText, signature, intent, archetype, authorHandle), archetype };
    } catch (e) {
      console.error('[Tunyt] AI reply error:', e.message || e);
      return { reply: getFallbackReply(postText, signature, intent, archetype, authorHandle), archetype };
    }
  }

  function extractKeywords(text) {
    const techTerms = ['postgres','postgresql','redis','mongodb','sql','database','kubernetes','docker','terraform','aws','gcp','azure','react','nextjs','vue','svelte','rust','golang','python','typescript','javascript','llm','ai','gpt','claude','openai','anthropic','stripe','supabase','vercel','cloudflare','kafka','grpc','graphql','rest','api','microservices','serverless','lambda','edge','cdn','cache','caching','orm','prisma','django','flask','fastapi','nestjs','express','firebase','snowflake','bigquery','spark','rabbitmq','celery','airflow','mlops','devops','ci/cd','github','gitlab','git','vscode','vim','neovim','linux','ubuntu','macos','ios','android','flutter','swift','kotlin','react native','pwa','wasm','solidity','ethereum','bitcoin','solana','defi','fintech','saas','b2b','b2c','mvp','pmf','startup','founder','vc','seed','series a','burn rate','runway','pitch','deck','fundraise','investor','angel','ycombinator','yc','accelerator','incubator','bootstrapped','revenue','profit','growth','churn','cac','ltv','dau','mau','retention','conversion','funnel','landing page','seo','ads','marketing','growth hack','community','open source','oss','contribution','hackathon','conference','meetup','event','ticketing','rsvp','venue','festival'];
    const t = text.toLowerCase();
    const found = [];
    for (const term of techTerms) {
      if (t.includes(term.toLowerCase())) found.push(term);
    }
    return found.slice(0, 3);
  }

  function getFallbackReply(postText, signature, intent, archetype, authorHandle) {
    const matches = replyCache.filter(r => r.signature.includes(signature.split(':')[0]) || r.signature === signature);
    if (matches.length > 0) {
      const pick = matches[Math.floor(Math.random() * matches.length)];
      return pick.replyText;
    }

    const keywords = extractKeywords(postText);
    const kw = keywords[0] || '';
    const kw2 = keywords[1] || '';

    const templates = {
      SHORT: [
        'nah fr deadass 💀',
        'cooked fr no shot',
        'no shot fr fr',
        'based take',
        'deadass no cap',
        'same energy',
        'brutal lol',
        'postgres > all',
        kw ? `${kw} energy fr` : 'valid no cap',
      ],
      ROAST: [
        kw ? `bro discovered ${kw}` : 'bro thought he cooked',
        kw ? `${kw} tutorial energy` : 'tutorial warriors',
        'youtube video take',
        kw ? `nah ${kw} aint it` : 'room temp take',
        'udemy graduate',
        'linkedin energy',
      ],
      HOT_TAKE: [
        kw ? `nah ${kw} is mid` : 'backwards take',
        kw ? `${kw} til real users` : 'my machine energy',
        'nobody talks in prod',
        kw ? `sleeping on ${kw2 || 'pg'} fr` : 'underrated fr',
        'trust issues fr',
      ],
      AGREE_DEEP: [
        kw ? `migrated off ${kw}` : 'same at tunyt',
        kw ? `why we went ${kw}` : 'facts no cap',
        kw ? `${kw} + pg = solid` : 'this is the way',
        'been preaching this',
        kw ? `tunyt runs ${kw}` : 'based no cap',
      ],
      TEASE: [
        kw ? `${kw} crying rn` : 'friday deploy vibes',
        kw ? `${kw} tutorial again` : 'weekend debugging',
        'prod on fire',
        'edge cases lol',
        kw ? `${kw} doing bits` : 'cooked fr fr',
      ],
      STORY: [
        kw ? `tried ${kw} in prod` : 'db locked up lol',
        kw ? `migrated to ${kw2 || 'pg'}` : 'tunyt migration wild',
        'had this at tunyt',
        kw ? `${kw} config worth it` : 'been there fr',
        'first startup 0/10',
      ],
      FOLLOW_UP: [
        kw ? `${kw} at scale?` : 'migration path?',
        kw ? `${kw} mem limits?` : 'failover plan?',
        'how under load?',
        `benchmarked vs ${kw2 || 'pg'}?`,
      ],
      UNDERHYPE: [
        'nice. took long enough',
        'about time',
        'finally lol',
        'solid. whats next',
        'ship the next one',
        'dont get comfy',
      ],
      ADD_JOKE: [
        'broke in prod',
        'works on my machine',
        'turn it off and on',
        'senior dev review',
        'no nice things',
      ],
    };

    const pool = templates[archetype] || templates.AGREE_DEEP;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ─── Smart Engagement Orchestrator ──────────────────────────────
  async function engagePost(post, source, options = {}) {
    const scored = scorePost(post.text, post.authorHandle);
    if (scored.score < CONFIG.minScoreThreshold) {
      console.log(`[Tunyt] Skipped @${post.authorHandle} (score=${scored.score}, sig=${scored.signature})`);
      return;
    }

    const isTargetAccount = TARGET_ACCOUNTS.some(h => h.toLowerCase() === post.authorHandle.toLowerCase());
    const isBigAccount = post.likes > 100 || post.replies > 20 || isTargetAccount;

    console.log(`[Tunyt] Engaging @${post.authorHandle} from ${source} (score=${scored.score}, sig=${scored.signature}, persona=${scored.persona})`);

    const availableActions = [];
    if (dailyStats.likes < config.maxLikes && !post.alreadyLiked) availableActions.push('like');
    if (dailyStats.replies < config.maxReplies && scored.score >= CONFIG.replyMinScore) availableActions.push('reply');
    if (canRetweetNow() && !post.alreadyRetweeted && shouldRetweetPost(scored.score, post.authorHandle)) availableActions.push('retweet');
    if (dailyStats.follows < config.maxFollows && scored.score >= CONFIG.followMinScore) availableActions.push('follow');

    if (availableActions.length === 0) {
      console.log('[Tunyt] No available actions for this post');
      return;
    }

    const actionScores = {};
    for (const action of availableActions) {
      actionScores[action] = getStrategyScore(action, scored.signature);
    }
    console.log(`[Tunyt] RL scores:`, Object.fromEntries(Object.entries(actionScores).map(([a, s]) => [a, `${(s.mean * 100).toFixed(0)}% (${s.count})`])));

    // Always like as base
    let liked = false;
    if (availableActions.includes('like')) {
      liked = await likePost(post.element);
      if (liked) {
        dailyStats.likes++;
        engagedPosts.add(post.id);
        updateStrategy('like', scored.signature, true);
        recordEngagement(post, 'like', null, scored);
        console.log(`[Tunyt] Liked @${post.authorHandle}`);
      } else {
        updateStrategy('like', scored.signature, false);
      }
    }

    await sleep(rand(800, 2500));

    // Pick secondary action with boosts
    const nextActions = availableActions.filter(a => a !== 'like');
    let chosenAction = null;
    let bonusAction = null;

    if (nextActions.length > 0) {
      const nextScores = {};
      for (const a of nextActions) {
        let boost = 0;
        if (a === 'reply' && isBigAccount) boost = 0.35;
        if (a === 'reply' && isTargetAccount) boost = 0.5;
        if (a === 'follow' && isTargetAccount) boost = 0.4;
        if (a === 'retweet' && isTargetAccount) boost = 0.3;
        nextScores[a] = { ...actionScores[a], boost };
      }
      chosenAction = thompsonSample(nextScores);
      console.log(`[Tunyt] RL chose: ${chosenAction}`);

      // Exceptional posts get bonus retweet
      if (scored.score >= 5.0 && chosenAction !== 'retweet' && nextActions.includes('retweet') && canRetweetNow()) {
        bonusAction = 'retweet';
        console.log(`[Tunyt] Bonus retweet for exceptional post`);
      }
    }

    if (chosenAction === 'retweet') {
      const retweeted = await retweetPost(post.element);
      if (retweeted) {
        dailyStats.retweets++;
        engagedPosts.add(post.id);
        updateStrategy('retweet', scored.signature, true);
        recordEngagement(post, 'retweet', null, scored);
        console.log(`[Tunyt] Retweeted @${post.authorHandle}`);
      } else {
        updateStrategy('retweet', scored.signature, false);
        dailyStats.errors++;
      }
    }

    if (chosenAction === 'reply') {
      const { reply: replyText, archetype } = await generateAIReply(post.text, post.authorHandle, scored.persona, scored.signature, scored.intent);
      if (replyText) {
        console.log(`[Tunyt] Trying reply: ${replyText.slice(0, 60)}...`);
        const replied = await replyToPost(post.element, replyText);
        if (replied) {
          dailyStats.replies++;
          engagedPosts.add(post.id);
          updateStrategy('reply', scored.signature, true);
          recordEngagement(post, 'reply', replyText, scored);
          console.log(`[Tunyt] Replied to @${post.authorHandle}`);
        } else {
          console.log(`[Tunyt] Reply failed for @${post.authorHandle}`);
          updateStrategy('reply', scored.signature, false);
          dailyStats.errors++;
        }
      }
    }

    if (chosenAction === 'follow') {
      const followed = await followUser(post.element);
      if (followed) {
        dailyStats.follows++;
        updateStrategy('follow', scored.signature, true);
        recordEngagement(post, 'follow', null, scored);
        console.log(`[Tunyt] Followed @${post.authorHandle}`);
      } else {
        updateStrategy('follow', scored.signature, false);
      }
    }

    if (bonusAction === 'retweet' && dailyStats.retweets < config.maxRetweets) {
      await sleep(rand(800, 2000));
      const retweeted = await retweetPost(post.element);
      if (retweeted) {
        dailyStats.retweets++;
        engagedPosts.add(post.id);
        updateStrategy('retweet', scored.signature, true);
        recordEngagement(post, 'retweet', null, scored);
        console.log(`[Tunyt] Bonus retweeted @${post.authorHandle}`);
      }
    }

    await saveState();
    await sleep(rand(config.minDelay, config.maxDelay));
  }

  // ─── Notification Engagement ────────────────────────────────────
  async function findNotificationPosts() {
    const articles = document.querySelectorAll("article[data-testid='tweet']");
    const posts = [];
    for (const article of articles) {
      try {
        const linkEl = article.querySelector("a[href*='/status/']");
        if (!linkEl) continue;
        const postId = linkEl.getAttribute('href').split('/status/')[1]?.split('?')[0];
        if (!postId || engagedPosts.has(postId)) continue;

        const userLinks = article.querySelectorAll("a[role='link'][href^='/']");
        let authorHandle = '';
        for (const ul of userLinks) {
          const h = ul.getAttribute('href');
          if (h && h.replace(/^\//, '').split('/').length === 1) { authorHandle = h.replace('/', ''); break; }
        }

        const textEl = article.querySelector("div[data-testid='tweetText']");
        const text = textEl ? textEl.innerText : '';
        if (!text || text.length < 5) continue;

        const notifType = detectNotificationType(article, text);
        posts.push({ id: postId, authorHandle, text, element: article, notifType });
      } catch (e) {}
    }
    return posts;
  }

  function detectNotificationType(article, text) {
    const cell = article.closest('[data-testid="cellInnerDiv"]') || article.parentElement;
    const notifText = (cell?.innerText || article.innerText || '').toLowerCase();
    if (notifText.includes('mentioned you')) return 'mention';
    if (notifText.includes('replied to you')) return 'reply';
    if (notifText.includes('liked your')) return 'like_back';
    if (notifText.includes('retweeted your') || notifText.includes('reposted your')) return 'retweet_back';
    if (notifText.includes('followed you')) return 'follow_back';
    const myHandle = getMyHandle();
    if (myHandle && text.toLowerCase().includes('@' + myHandle.toLowerCase())) return 'mention';
    return 'general';
  }

  function getMyHandle() {
    try {
      const profileLink = document.querySelector("a[href^='/'][data-testid='AppTabBar_Profile_Link']") ||
                          document.querySelector("a[href^='/'][aria-label='Profile']");
      if (profileLink) {
        const href = profileLink.getAttribute('href');
        if (href) return href.replace(/^\//, '').split('/')[0];
      }
    } catch (e) {}
    return null;
  }

  async function engageNotificationPost(post) {
    const scored = scorePost(post.text, post.authorHandle);
    let effectiveScore = scored.score;
    if (post.notifType === 'mention' || post.notifType === 'reply') effectiveScore += 1.5;
    else if (post.notifType === 'retweet_back') effectiveScore += 1.0;

    if (scored.score < 0) {
      console.log(`[Tunyt] Skipped notification (blocked content)`);
      return;
    }

    const isDirect = post.notifType === 'mention' || post.notifType === 'reply';
    const threshold = isDirect ? 1.5 : CONFIG.minScoreThreshold;
    if (effectiveScore < threshold) return;

    console.log(`[Tunyt] Notification from @${post.authorHandle} (type=${post.notifType}, score=${effectiveScore.toFixed(1)})`);

    if (dailyStats.likes < config.maxLikes) {
      const liked = await likePost(post.element);
      if (liked) {
        dailyStats.likes++;
        engagedPosts.add(post.id);
        updateStrategy('like', scored.signature, true);
        recordEngagement(post, 'like', null, scored);
      }
    }

    await sleep(rand(800, 2000));

    if (isDirect && dailyStats.replies < config.maxReplies) {
      const { reply: replyText, archetype } = await generateAIReply(post.text, post.authorHandle, scored.persona, scored.signature, scored.intent);
      if (replyText) {
        const replied = await replyToPost(post.element, replyText);
        if (replied) {
          dailyStats.replies++;
          engagedPosts.add(post.id);
          updateStrategy('reply', scored.signature, true);
          recordEngagement(post, 'reply', replyText, scored);
          console.log(`[Tunyt] Replied to mention @${post.authorHandle}`);
        }
      }
      await sleep(rand(1500, 2500));
    }

    if (dailyStats.retweets < config.maxRetweets && shouldRetweetPost(effectiveScore, post.authorHandle)) {
      const retweeted = await retweetPost(post.element);
      if (retweeted) {
        dailyStats.retweets++;
        engagedPosts.add(post.id);
        updateStrategy('retweet', scored.signature, true);
        recordEngagement(post, 'retweet', null, scored);
      }
    }

    if (post.notifType === 'follow_back' && dailyStats.follows < config.maxFollows && effectiveScore >= CONFIG.followMinScore) {
      const followed = await followUser(post.element);
      if (followed) {
        dailyStats.follows++;
        updateStrategy('follow', scored.signature, true);
        recordEngagement(post, 'follow', null, scored);
      }
    }

    await saveState();
    await sleep(rand(config.minDelay, config.maxDelay));
  }

  // ─── Profile Engagement (with follow fix) ───────────────────────
  async function scrollAndEngageProfile(handle, maxScrolls = 4) {
    console.log(`[Tunyt] Visiting @${handle}'s profile`);

    // First, try to follow from profile header
    if (dailyStats.follows < config.maxFollows) {
      const followResult = await followFromProfile();
      if (followResult === true) {
        dailyStats.follows++;
        console.log(`[Tunyt] Followed @${handle} from profile header`);
        await saveState();
      } else if (followResult === 'already_following') {
        console.log(`[Tunyt] Already following @${handle}`);
      }
      await sleep(rand(1000, 2000));
    }

    for (let i = 0; i < maxScrolls; i++) {
      if (!isRunning) break;
      if (dailyStats.likes >= config.maxLikes && dailyStats.replies >= config.maxReplies && dailyStats.retweets >= config.maxRetweets) break;

      window.scrollBy(0, rand(600, 1200));
      await sleep(rand(2000, 4000));

      const posts = await findPosts();
      console.log(`[Tunyt] @${handle} scroll ${i+1}/${maxScrolls}: ${posts.length} posts`);

      for (const post of posts) {
        if (!isRunning) break;
        if (dailyStats.likes >= config.maxLikes && dailyStats.replies >= config.maxReplies && dailyStats.retweets >= config.maxRetweets) break;
        await engagePost(post, `profile:@${handle}`);
      }
    }
  }

  // ─── Navigation ─────────────────────────────────────────────────
  function getSearchUrl(query) {
    return `https://x.com/search?q=${encodeURIComponent(query)}&src=typed_query&f=live`;
  }

  const NAV_COOLDOWN_MS = 25000;
  async function canNavigate() {
    const stored = await chrome.storage.local.get(['isRunning', 'lastNavTime']);
    if (stored.isRunning === false) { isRunning = false; return false; }
    if (stored.lastNavTime && (Date.now() - stored.lastNavTime) < NAV_COOLDOWN_MS) return false;
    return true;
  }
  async function recordNav() { await chrome.storage.local.set({ lastNavTime: Date.now() }); }

  async function goToSearch(query) {
    const url = getSearchUrl(query);
    if (location.href === url) return true;
    if (!(await canNavigate())) return true;
    console.log(`[Tunyt] Navigating to search: "${query}"`);
    await recordNav(); await saveState();
    window.location.assign(url);
    return false;
  }
  async function goToHome() {
    if (location.pathname === '/home' || location.pathname === '/') return true;
    if (!(await canNavigate())) return true;
    console.log('[Tunyt] Navigating to home');
    await recordNav(); await saveState();
    window.location.assign('https://x.com/home');
    return false;
  }
  async function goToTrending() {
    if (location.pathname.includes('/explore')) return true;
    if (!(await canNavigate())) return true;
    console.log('[Tunyt] Navigating to trending');
    await recordNav(); await saveState();
    window.location.assign('https://x.com/explore/tabs/trending');
    return false;
  }
  async function goToNotifications() {
    if (location.pathname === '/notifications') return true;
    if (!(await canNavigate())) return true;
    console.log('[Tunyt] Navigating to notifications');
    await recordNav(); await saveState();
    window.location.assign('https://x.com/notifications');
    return false;
  }
  async function goToProfile(handle) {
    const cleanHandle = handle.replace(/^@/, '').toLowerCase();
    const url = `https://x.com/${cleanHandle}`;
    const currentPath = location.pathname.replace(/\/$/, '').toLowerCase();
    if (currentPath === `/${cleanHandle}`) { await chrome.storage.local.remove(['pendingNav']); return true; }

    const { pendingNav } = await chrome.storage.local.get(['pendingNav']);
    if (pendingNav?.handle === cleanHandle) {
      console.log(`[Tunyt] @${cleanHandle} redirected or not found — skipping`);
      await chrome.storage.local.remove(['pendingNav']);
      return 'skip';
    }
    if (!(await canNavigate())) return true;
    await chrome.storage.local.set({ pendingNav: { handle: cleanHandle, time: Date.now() } });
    console.log(`[Tunyt] Navigating to profile: @${cleanHandle}`);
    await recordNav(); await saveState();
    window.location.assign(url);
    return false;
  }

  // ─── User Activity Learning (when bot is NOT running) ───────────
  function observeUserActivity() {
    // If bot is running, don't interfere
    if (isRunning) return;

    document.addEventListener('click', (e) => {
      try {
        // Detect user manually liking a post
        const likeBtn = e.target.closest("button[data-testid='like']");
        if (likeBtn) {
          const article = likeBtn.closest("article[data-testid='tweet']");
          if (article) learnFromUserAction(article, 'like');
        }
        // Detect user manually replying
        const replyBtn = e.target.closest("button[data-testid='reply']");
        if (replyBtn) {
          const article = replyBtn.closest("article[data-testid='tweet']");
          if (article) learnFromUserAction(article, 'reply');
        }
      } catch (err) {}
    }, true);
  }

  async function learnFromUserAction(article, action) {
    try {
      const textEl = article.querySelector("div[data-testid='tweetText']");
      const text = textEl ? textEl.innerText : '';
      if (!text || text.length < 5) return;

      const userLinks = article.querySelectorAll("a[role='link'][href^='/']");
      let authorHandle = '';
      for (const ul of userLinks) {
        const h = ul.getAttribute('href');
        if (h && h.replace(/^\//, '').split('/').length === 1) { authorHandle = h.replace('/', ''); break; }
      }

      const cats = getApprovedCategories(text);
      if (cats.length === 0) return;

      // Update user preferences
      if (!userPreferences.topicWeights) userPreferences.topicWeights = {};
      if (!userPreferences.authorScores) userPreferences.authorScores = {};

      for (const cat of cats) {
        const current = userPreferences.topicWeights[cat.category] || 0.5;
        userPreferences.topicWeights[cat.category] = Math.min(1.0, current + 0.05);
      }
      if (authorHandle) {
        const current = userPreferences.authorScores[authorHandle.toLowerCase()] || 0.5;
        userPreferences.authorScores[authorHandle.toLowerCase()] = Math.min(1.0, current + 0.1);
      }

      await saveState();
      console.log(`[Tunyt] Learned from user ${action}: @${authorHandle} — ${cats.map(c => c.category).join(', ')}`);
    } catch (e) {}
  }

  // ─── Agent Class ────────────────────────────────────────────────
  class Agent {
    constructor() {
      this.thought = 'Initializing...';
      this.recentActions = [];
      this.actionCount = 0;
      this.scrollsOnPage = 0;
      this.initialized = false;
      this.lastUrl = location.href;
    }

    logAction(icon, text, outcome = '', meta = {}) {
      this.recentActions.unshift({ icon, text, outcome, time: Date.now(), ...meta });
      if (this.recentActions.length > 20) this.recentActions.pop();
    }

    async perceive() {
      const url = location.href;
      let pageType = 'unknown';
      if (url.includes('/search?')) pageType = 'search';
      else if (url.includes('/explore')) pageType = 'trending';
      else if (url.includes('/notifications')) pageType = 'notifications';
      else if (url.match(/x\.com\/[^\/]+\/status\//)) pageType = 'tweet_detail';
      else if (url.match(/x\.com\/([^\/\?]+)/)) {
        const handle = url.match(/x\.com\/([^\/\?]+)/)[1];
        if (!['home','explore','notifications','messages','search','i','settings'].includes(handle)) pageType = 'profile';
        else if (handle === 'home' || handle === '') pageType = 'home';
      } else pageType = 'home';

      const posts = await findPosts();
      const scored = posts.map(p => ({ ...p, scored: scorePost(p.text, p.authorHandle) }));
      scored.sort((a, b) => b.scored.score - a.scored.score);

      let urgent = [];
      if (pageType === 'notifications') urgent = await findNotificationPosts();

      const exhausted = this.scrollsOnPage > 6 || posts.length === 0;
      return { pageType, posts: scored, urgent, exhausted };
    }

    async plan(obs) {
      // Check daily limits
      const allExhausted = dailyStats.likes >= config.maxLikes &&
                           dailyStats.replies >= config.maxReplies &&
                           dailyStats.retweets >= config.maxRetweets;
      if (allExhausted) return { type: 'stop', reasoning: 'Daily limits reached. Resting.' };

      // Handle notifications urgently
      if (obs.urgent.length > 0 && dailyStats.replies < config.maxReplies) {
        const mention = obs.urgent[0];
        return { type: 'reply_mention', target: mention, reasoning: `Mention from @${mention.authorHandle} — urgent reply.` };
      }

      // Filter cooldown accounts
      const now = Date.now();
      const availablePosts = obs.posts.filter(p => {
        const mem = accountMemory[p.authorHandle.toLowerCase()];
        if (!mem || !mem.lastSeen) return true;
        return (now - mem.lastSeen) > ACCOUNT_COOLDOWN_MS;
      });

      // Time-of-day threshold adjustment
      const currentHour = getHour();
      const tod = timeOfDayStats[currentHour];
      const todRate = tod && tod.attempts >= 3 ? tod.responses / tod.attempts : 0.5;
      const hourThreshold = todRate < 0.2 ? CONFIG.minScoreThreshold + 0.5 : CONFIG.minScoreThreshold;

      // Topic performance boost
      const scoredPosts = availablePosts.map(p => {
        let boost = 0;
        const topic = p.scored.signature.split(':')[0] || 'general';
        const tp = topicPerformance[topic];
        if (tp && tp.attempts >= 3) {
          const rate = tp.responses / tp.attempts;
          if (rate > 0.5) boost = 0.3;
          else if (rate < 0.1) boost = -0.3;
        }
        return { ...p, adjustedScore: p.scored.score + boost };
      });
      scoredPosts.sort((a, b) => b.adjustedScore - a.adjustedScore);

      const best = scoredPosts[0];
      if (best && best.adjustedScore >= hourThreshold) {
        const action = this.pickAction(best);
        console.log('[Tunyt] Best post:', best.authorHandle, 'score=', best.adjustedScore.toFixed(1), 'action=', action, 'sig=', best.scored.signature);
        if (action) {
          return { type: 'engage', target: best, action, reasoning: `${best.scored.persona} post by @${best.authorHandle} (score ${best.adjustedScore.toFixed(1)}). Action: ${action}.` };
        }
      }

      if (!obs.exhausted && this.scrollsOnPage < 6) {
        return { type: 'scroll', reasoning: 'More content below. Scrolling for better posts.' };
      }

      if (await canNavigate()) {
        const dest = this.pickDestination(obs.pageType);
        if (dest) return { type: 'navigate', destination: dest, reasoning: `Page exhausted. Heading to ${dest.type}.` };
      }

      return { type: 'wait', reasoning: 'Nothing actionable. Waiting for fresh content.' };
    }

    pickAction(post) {
      const available = [];
      if (dailyStats.likes < config.maxLikes && !post.alreadyLiked) available.push('like');

      // Only reply to genuinely great posts. Most posts just get liked.
      if (dailyStats.replies < config.maxReplies && post.scored.score >= CONFIG.replyMinScore) available.push('reply');

      if (canRetweetNow() && !post.alreadyRetweeted && shouldRetweetPost(post.scored.score, post.authorHandle)) available.push('retweet');
      if (dailyStats.follows < config.maxFollows && post.scored.score >= CONFIG.followMinScore) available.push('follow');

      if (available.length === 0) return null;

      const scores = {};
      for (const a of available) {
        let boost = 0;
        // Slight boosts based on remaining daily budget to auto-balance
        const likesLeft = config.maxLikes - dailyStats.likes;
        const repliesLeft = config.maxReplies - dailyStats.replies;
        if (a === 'like' && likesLeft > 10) boost += 0.05;
        if (a === 'reply' && repliesLeft > 8) boost += 0.05;
        scores[a] = { ...getStrategyScore(a, post.scored.signature), boost };
      }
      return thompsonSample(scores);
    }

    pickDestination(currentPage) {
      const needs = {
        replies: config.maxReplies - dailyStats.replies,
        likes: config.maxLikes - dailyStats.likes,
        retweets: config.maxRetweets - dailyStats.retweets,
        follows: config.maxFollows - dailyStats.follows,
      };
      const candidates = [];
      if (needs.replies > 0 && shuffledQueries.length > 0) candidates.push({ type: 'search', reason: 'need replies', weight: needs.replies });
      if (needs.likes > 0 && currentPage !== 'home') candidates.push({ type: 'home', reason: 'need likes', weight: needs.likes });
      if (needs.follows > 0 && currentPage !== 'profile') candidates.push({ type: 'profile', reason: 'need follows', weight: needs.follows * 2 });
      if (needs.replies > 0 && currentPage !== 'trending') candidates.push({ type: 'trending', reason: 'discovery', weight: needs.replies });
      if (currentPage !== 'notifications') candidates.push({ type: 'notifications', reason: 'check mentions', weight: 2 });
      if (candidates.length === 0) return null;

      const totalWeight = candidates.reduce((s, c) => s + c.weight, 0);
      let r = Math.random() * totalWeight;
      for (const c of candidates) { r -= c.weight; if (r <= 0) return c; }
      return candidates[0];
    }

    async execute(plan) {
      if (plan.type === 'stop') {
        isRunning = false;
        await chrome.storage.local.set({ isRunning: false });
        this.thought = 'Daily limits reached. Pausing.';
        return;
      }
      if (plan.type === 'wait') {
        this.thought = plan.reasoning;
        await sleep(rand(6000, 12000));
        return;
      }
      if (plan.type === 'scroll') {
        this.thought = plan.reasoning;
        window.scrollBy(0, rand(800, 1500));
        this.scrollsOnPage++;
        await sleep(rand(2500, 4500));
        return;
      }
      if (plan.type === 'engage') {
        this.thought = plan.reasoning;
        const post = plan.target;
        const action = plan.action;

        // ── ALWAYS like first (base engagement) ──
        let liked = false;
        if (dailyStats.likes < config.maxLikes && !post.alreadyLiked) {
          const ok = await likePost(post.element);
          if (ok) {
            liked = true;
            dailyStats.likes++;
            engagedPosts.add(post.id);
            updateStrategy('like', post.scored.signature, true);
            recordEngagement(post, 'like', null, post.scored);
            this.logAction('❤️', `Liked @${post.authorHandle}`, 'Success');
            console.log(`[Tunyt] ❤️ Liked @${post.authorHandle}`);
          }
        }
        await sleep(rand(600, 1500));

        // ── Secondary action ──
        if (action === 'reply') {
          const { reply: replyText, archetype } = await generateAIReply(post.text, post.authorHandle, post.scored.persona, post.scored.signature, post.scored.intent);
          if (replyText) {
            const ok = await replyToPost(post.element, replyText);
            if (ok) {
              dailyStats.replies++;
              if (!liked) engagedPosts.add(post.id);
              updateStrategy('reply', post.scored.signature, true);
              recordEngagement(post, 'reply', replyText, post.scored);
              this.logAction('💬', `Replied to @${post.authorHandle}`, replyText, { postText: post.text, authorHandle: post.authorHandle, archetype, signature: post.scored.signature });
              console.log(`[Tunyt] 💬 Replied to @${post.authorHandle}: ${replyText}`);
            } else {
              updateStrategy('reply', post.scored.signature, false);
              this.logAction('💬', `Reply to @${post.authorHandle}`, 'Failed', { postText: post.text, authorHandle: post.authorHandle, archetype, signature: post.scored.signature });
              dailyStats.errors++;
            }
          }
        }
        else if (action === 'retweet') {
          const ok = await retweetPost(post.element);
          if (ok) {
            dailyStats.retweets++;
            if (!liked) engagedPosts.add(post.id);
            updateStrategy('retweet', post.scored.signature, true);
            recordEngagement(post, 'retweet', null, post.scored);
            this.logAction('🔄', `Retweeted @${post.authorHandle}`, 'Success');
          }
        }
        else if (action === 'follow') {
          const ok = await followUser(post.element);
          if (ok) {
            dailyStats.follows++;
            updateStrategy('follow', post.scored.signature, true);
            recordEngagement(post, 'follow', null, post.scored);
            this.logAction('👤', `Followed @${post.authorHandle}`, 'Success');
          }
        }

        this.actionCount++;
        await saveState();
        await sleep(rand(4000, 8000));
        return;
      }
      if (plan.type === 'reply_mention') {
        this.thought = plan.reasoning;
        const post = plan.target;
        const scored = scorePost(post.text, post.authorHandle);
        scored.score += 1.0;
        const { reply: replyText, archetype } = await generateAIReply(post.text, post.authorHandle, scored.persona, scored.signature, scored.intent);
        if (replyText) {
          const ok = await replyToPost(post.element, replyText);
          if (ok) { dailyStats.replies++; engagedPosts.add(post.id); updateStrategy('reply', scored.signature, true); recordEngagement(post, 'reply', replyText, scored); this.logAction('💬', `Reply mention @${post.authorHandle}`, replyText, { postText: post.text, authorHandle: post.authorHandle, archetype, signature: scored.signature }); }
        }
        await saveState();
        await sleep(rand(4000, 8000));
        return;
      }
      if (plan.type === 'navigate') {
        this.thought = plan.reasoning;
        const dest = plan.destination;
        this.scrollsOnPage = 0;

        if (dest.type === 'home') { const ok = await goToHome(); if (!ok) return; }
        else if (dest.type === 'trending') { const ok = await goToTrending(); if (!ok) return; }
        else if (dest.type === 'notifications') { const ok = await goToNotifications(); if (!ok) return; }
        else if (dest.type === 'search') {
          let query = shuffledQueries[searchQueryIndex % shuffledQueries.length] || 'AI agents';
          const ok = await goToSearch(query);
          if (!ok) return;
          searchQueryIndex++;
        }
        else if (dest.type === 'profile') {
          if (targetAccountIndex >= shuffledTargets.length) { targetAccountIndex = 0; shuffledTargets = [...TARGET_ACCOUNTS].sort(() => Math.random() - 0.5); }
          const handle = shuffledTargets[targetAccountIndex];
          const ok = await goToProfile(handle);
          if (ok === 'skip') { targetAccountIndex++; return; }
          if (!ok) return;
          targetAccountIndex++;
        }
        return;
      }
    }

    async reflect() {
      if (this.actionCount % 10 === 0 && this.actionCount > 0) {
        await checkOutcomes();
        pruneDeadStrategies();
        boostExploration();
        updateAccountScores();
        await saveState();
        const topStrats = Object.entries(strategyScores).sort((a, b) => b[1].ewma - a[1].ewma).slice(0, 5).map(([k, s]) => ({ key: k, ewma: s.ewma.toFixed(2), count: s.count }));
        const topAccounts = Object.entries(accountMemory).sort((a, b) => b[1].score - a[1].score).slice(0, 5).map(([h, m]) => ({ handle: h, score: m.score.toFixed(2), replies: m.repliesGot }));
        console.log('[Tunyt] RL Reflection:', { actions: this.actionCount, strategies: Object.keys(strategyScores).length, topStrategies: topStrats, topAccounts, pending: pendingOutcomes.filter(o => !o.gotResponse).length });
      }
    }

    async tick() {
      if (!isRunning) return;
      if (this._ticking) { console.log('[Tunyt] Tick skipped — previous still running'); return; }
      this._ticking = true;

      try {
        if (!this.initialized) {
          await loadState();
          if (!shuffledQueries.length) shuffledQueries = [...FALLBACK_QUERIES].sort(() => Math.random() - 0.5);
          if (!shuffledTargets.length) shuffledTargets = [...TARGET_ACCOUNTS].sort(() => Math.random() - 0.5);
          sessionStartTime = Date.now();
          isWarmup = true;
          this.initialized = true;
          console.log('[Tunyt] Agent initialized. Warming up...');
        }

        // Warm-up period check
        if (isWarmup && (Date.now() - sessionStartTime) > CONFIG.warmUpMinutes * 60 * 1000) {
          isWarmup = false;
          console.log('[Tunyt] Warm-up complete. Full retweet budget unlocked.');
        }

        // Detect SPA navigation
        if (location.href !== this.lastUrl) {
          this.lastUrl = location.href;
          this.scrollsOnPage = 0;
          console.log('[Tunyt] SPA navigation detected:', location.href);
        }

        console.log(`[Tunyt] === TICK #${this.actionCount + 1} === likes:${dailyStats.likes} replies:${dailyStats.replies} retweets:${dailyStats.retweets} follows:${dailyStats.follows}`);

        const observation = await this.perceive();
        const plan = await this.plan(observation);
        console.log('[Tunyt] Plan:', plan.type, plan.reasoning || '');
        await this.execute(plan);
        await this.reflect();
      } catch (e) {
        console.error('[Tunyt] Tick error:', e.message);
        this.thought = 'Error — recovering next cycle.';
      } finally {
        this._ticking = false;
      }
    }

    async run() { this.initialized = false; }
  }

  const agent = new Agent();

  // ─── Message Handling ───────────────────────────────────────────
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'agentTick') {
      if (isRunning) agent.tick();
      sendResponse({ pong: true, isRunning, thought: agent.thought });
      return;
    }
    if (request.action === 'start') {
      if (isRunning) { sendResponse({ status: 'already_running' }); return; }
      if (request.config) config = { ...config, ...request.config };
      isRunning = true;
      chrome.storage.local.remove(['pendingNav', 'lastNavTime']);
      saveState();
      agent.run();
      sendResponse({ status: 'started' });
    }
    if (request.action === 'stop') {
      isRunning = false;
      chrome.storage.local.set({ isRunning: false, lastNavTime: 0 });
      saveState();
      sendResponse({ status: 'stopped' });
    }
    if (request.action === 'getStatus') {
      const currentHour = getHour();
      const tod = timeOfDayStats[currentHour];
      sendResponse({
        isRunning, dailyStats, currentMode: agent.thought || 'Idle', agentThought: agent.thought,
        recentActions: agent.recentActions.slice(0, 10), actionCount: agent.actionCount,
        strategyCount: Object.keys(strategyScores).length,
        trendingTopics: trendingTopics.length, successfulReplies: successfulReplies.length,
        accountCount: Object.keys(accountMemory).length, currentHourRate: tod && tod.attempts > 0 ? (tod.responses / tod.attempts) : null, config,
      });
    }
    if (request.action === 'getStrategyReport') {
      const sorted = Object.entries(strategyScores).map(([key, s]) => ({ key, mean: s.ewma || 0.5, count: s.count, successes: s.successes, ewma: s.ewma })).sort((a, b) => b.mean - a.mean).slice(0, 20);
      const topAccounts = Object.entries(accountMemory).sort((a, b) => b[1].score - a[1].score).slice(0, 10).map(([handle, mem]) => ({ handle, score: mem.score, replies: mem.repliesGot }));
      sendResponse({ strategies: sorted, history: engagementHistory.slice(-20), topAccounts });
    }
  });

  // ─── Custom Event Listener (for direct script injection fallback) ─
  window.addEventListener('tunytAgentTick', (e) => {
    if (isRunning) agent.tick();
  });

  // ─── Auto-Resume ────────────────────────────────────────────────
  chrome.storage.local.get(['isRunning', 'config']).then(data => {
    if (data.isRunning && !isRunning) {
      if (!data.config?.openaiKey) {
        console.warn('[Tunyt] Auto-resume skipped: No API key.');
        chrome.storage.local.set({ isRunning: false });
        return;
      }
      chrome.storage.local.get(['isRunning']).then(latest => {
        if (!latest.isRunning) return;
        console.log('[Tunyt] Auto-resuming after page load');
        isRunning = true;
        agent.run();
      });
    }
  });

  // ─── Observe user activity for learning ─────────────────────────
  observeUserActivity();

  // ─── SPA Navigation Detection ───────────────────────────────────
  let lastPath = location.pathname + location.search;
  setInterval(() => {
    const currentPath = location.pathname + location.search;
    if (currentPath !== lastPath) {
      lastPath = currentPath;
      agent.scrollsOnPage = 0;
      console.log('[Tunyt] URL changed:', currentPath);
    }
  }, 2000);

  window.__tunytAgentInjected = true;
  console.log('🤖 Tunyt X Agent v2.0 (Jarvis) loaded. URL:', location.href);
})();
