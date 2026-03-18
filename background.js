// Background Service Worker for X Keyword Muter
// Orchestrates tab navigation and keyword muting via chrome.scripting

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!tab.url) return;
  chrome.sidePanel.setOptions({
    tabId,
    enabled: tab.url.startsWith('https://x.com')
  });
});

let muting = {
  active: false,
  words: [],
  currentIndex: 0,
  tabId: null
};

function reset() {
  muting = { active: false, words: [], currentIndex: 0, tabId: null };
}

function broadcast(payload) {
  chrome.runtime.sendMessage(payload).catch(() => {});
}

function waitForTabComplete(tabId) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      reject(new Error('Page load timed out'));
    }, 30000);

    function onUpdated(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve();
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function muteKeyword(tabId, word) {
  await chrome.tabs.update(tabId, { url: 'https://x.com/settings/add_muted_keyword' });
  await waitForTabComplete(tabId);

  await delay(2000);

  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: async (keyword) => {
      let input = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        input = document.querySelector('input[name="keyword"]');
        if (input) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!input) {
        return { success: false, error: 'Keyword input not found' };
      }

      // Set value using the native HTMLInputElement setter
      // This bypasses React's internal value tracking so React detects the change
      input.focus();
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      ).set;
      nativeSetter.call(input, keyword);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));

      let saveBtn = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        const btn = document.querySelector('[data-testid="settingsDetailSave"]');
        if (btn && !btn.disabled) {
          saveBtn = btn;
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!saveBtn) {
        return { success: false, error: 'Save button did not become enabled' };
      }

      saveBtn.click();
      return { success: true };
    },
    args: [word]
  });

  const result = results && results[0] && results[0].result;
  if (!result || !result.success) {
    throw new Error((result && result.error) || 'Script execution failed');
  }
}

async function processQueue() {
  const { words, tabId } = muting;

  for (let i = muting.currentIndex; i < words.length; i++) {
    if (!muting.active) {
      broadcast({
        type: 'MUTE_PROGRESS',
        status: 'stopped',
        index: i,
        total: words.length
      });
      reset();
      return;
    }

    muting.currentIndex = i;
    const word = words[i];

    broadcast({
      type: 'MUTE_PROGRESS',
      status: 'processing',
      index: i,
      total: words.length,
      word
    });

    try {
      await muteKeyword(tabId, word);
      broadcast({
        type: 'MUTE_PROGRESS',
        status: 'muted',
        index: i + 1,
        total: words.length,
        word
      });
    } catch (err) {
      broadcast({
        type: 'MUTE_PROGRESS',
        status: 'error',
        index: i,
        total: words.length,
        word,
        error: err.message
      });
    }

    if (i < words.length - 1 && muting.active) {
      await delay(1000);
    }
  }

  broadcast({
    type: 'MUTE_PROGRESS',
    status: 'complete',
    index: words.length,
    total: words.length
  });
  reset();
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'START_MUTING') {
    if (muting.active) {
      sendResponse({ success: false, error: 'Already muting keywords' });
      return true;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab || !tab.url || !tab.url.startsWith('https://x.com')) {
        sendResponse({ success: false, error: 'Navigate to x.com first' });
        return;
      }

      muting = {
        active: true,
        words: message.words,
        currentIndex: 0,
        tabId: tab.id
      };

      processQueue();
      sendResponse({ success: true, total: message.words.length });
    });

    return true; // Keep message channel open for async response
  }

  if (message.type === 'STOP_MUTING') {
    muting.active = false;
    sendResponse({ success: true });
    return true;
  }

  if (message.type === 'GET_STATE') {
    sendResponse({
      active: muting.active,
      index: muting.currentIndex,
      total: muting.words.length
    });
    return true;
  }
});
