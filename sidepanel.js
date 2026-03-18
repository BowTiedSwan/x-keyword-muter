(() => {
  'use strict';

  const textarea = document.getElementById('keywords');
  const wordCount = document.getElementById('wordCount');
  const muteBtn = document.getElementById('muteBtn');
  const stopBtn = document.getElementById('stopBtn');
  const progressSection = document.getElementById('progress');
  const progressBar = document.getElementById('progressBar');
  const progressText = document.getElementById('progressText');
  const logSection = document.getElementById('log');

  function parseKeywords(text) {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }

  function updateWordCount() {
    const words = parseKeywords(textarea.value);
    wordCount.textContent = '(' + words.length + ')';
  }

  function addLogEntry(text, type) {
    const entry = document.createElement('div');
    entry.className = 'log-entry ' + type;

    const icon = document.createElement('span');
    icon.className = 'log-icon';
    if (type === 'success') {
      icon.textContent = '\u2713';
    } else if (type === 'error') {
      icon.textContent = '\u2717';
    } else {
      icon.textContent = '\u2192';
    }

    const label = document.createElement('span');
    label.className = 'log-text';
    label.textContent = text;

    entry.appendChild(icon);
    entry.appendChild(label);
    logSection.appendChild(entry);
    logSection.scrollTop = logSection.scrollHeight;
  }

  function updateLastProcessingEntry(text) {
    const entries = logSection.querySelectorAll('.log-entry.processing');
    const last = entries[entries.length - 1];
    if (last) {
      last.className = 'log-entry success';
      last.querySelector('.log-icon').textContent = '\u2713';
      last.querySelector('.log-text').textContent = text;
    }
  }

  function setMutingUI(active) {
    textarea.disabled = active;
    muteBtn.style.display = active ? 'none' : 'block';
    stopBtn.style.display = active ? 'block' : 'none';
    progressSection.style.display = active ? 'block' : 'none';
  }

  function updateProgress(index, total) {
    const pct = total > 0 ? Math.round((index / total) * 100) : 0;
    progressBar.style.width = pct + '%';
    progressText.textContent = index + ' / ' + total;
  }

  muteBtn.addEventListener('click', () => {
    const words = parseKeywords(textarea.value);
    if (words.length === 0) return;

    logSection.innerHTML = '';
    setMutingUI(true);
    updateProgress(0, words.length);
    addLogEntry(
      'Starting to mute ' + words.length + ' keyword' + (words.length > 1 ? 's' : '') + '...',
      'processing'
    );

    chrome.runtime.sendMessage(
      { type: 'START_MUTING', words: words },
      (response) => {
        if (chrome.runtime.lastError) {
          addLogEntry('Error: ' + chrome.runtime.lastError.message, 'error');
          setMutingUI(false);
          return;
        }
        if (!response || !response.success) {
          addLogEntry('Error: ' + ((response && response.error) || 'Failed to start'), 'error');
          setMutingUI(false);
        }
      }
    );
  });

  stopBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'STOP_MUTING' }, () => {
      addLogEntry('Stopped by user', 'error');
      setMutingUI(false);
    });
  });

  textarea.addEventListener('input', updateWordCount);

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type !== 'MUTE_PROGRESS') return;

    const { status, index, total, word, error } = message;

    switch (status) {
      case 'processing':
        updateProgress(index, total);
        addLogEntry('Muting "' + word + '"...', 'processing');
        break;

      case 'muted':
        updateProgress(index, total);
        updateLastProcessingEntry('Muted "' + word + '"');
        break;

      case 'error':
        addLogEntry('Failed "' + word + '": ' + error, 'error');
        break;

      case 'complete':
        updateProgress(total, total);
        addLogEntry(
          'Done! ' + total + ' keyword' + (total > 1 ? 's' : '') + ' processed.',
          'success'
        );
        setMutingUI(false);
        break;

      case 'stopped':
        setMutingUI(false);
        break;
    }
  });
})();
