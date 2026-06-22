// ═══════════════════════════════════════════════════════════════════
//  Offscreen Document — Keep-Alive Engine
//  Prevents the service worker from sleeping.
//  Runs silently in the background with no UI.
// ═══════════════════════════════════════════════════════════════════

(function keepAlive() {
  // Ping the service worker every 20 seconds to keep it alive
  setInterval(() => {
    try {
      chrome.runtime.sendMessage({ action: 'keepAlive' }).catch(() => {});
    } catch (e) {}
  }, 20000);

  // Also set up a message listener in case the SW wants to talk to us
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'keepAlive') {
      sendResponse({ alive: true, timestamp: Date.now() });
      return true;
    }
  });

  console.log('[TunytOffscreen] Keep-alive engine started');
})();
