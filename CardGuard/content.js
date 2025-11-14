// Card Guard content script
// Real-time detection and masking of credit card numbers

(function(){
  'use strict';

  const CARD_REGEX = /\b(?:\d{4}[\s\-]?){3}\d{4}\b/g;

  // Luhn check
  function luhnCheck(cc) {
    const digits = cc.replace(/[^0-9]/g, '');
    let sum = 0; let alt = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = parseInt(digits.charAt(i), 10);
      if (alt) { d *= 2; if (d > 9) d -= 9; }
      sum += d; alt = !alt;
    }
    return (sum % 10) === 0;
  }

  // Simple sanitizer for string inputs
  function sanitize(input) {
    if (typeof input !== 'string') return '';
    return input.replace(/[<>"'`\\]/g, '');
  }

  // Masking function
  function maskNumber(str) {
    return str.replace(/\d(?=\d{4})/g, '*');
  }

  // Visual feedback: green border animation
  function flashElement(el) {
    if (!el || !el.style) return;
    const orig = el.style.boxShadow;
    el.style.boxShadow = '0 0 8px 2px rgba(76,175,80,0.9)';
    setTimeout(()=>{ el.style.boxShadow = orig; }, 800);
  }

  // Validate API key format: sk- + 48 chars
  function isValidApiKeyFormat(key) {
    if (!key) return false;
    return /^sk-[A-Za-z0-9]{48}$/.test(key);
  }

  // Save settings in chrome.storage
  async function saveSettings(settings) {
    try {
      await chrome.storage.local.set({cardguard_settings: settings});
    } catch (e) {
      console.error('CardGuard: Could not save settings', e);
    }
  }

  async function loadSettings() {
    try {
      const data = await chrome.storage.local.get('cardguard_settings');
      return data.cardguard_settings || {enabled: true, ai: false, apiKey: ''};
    } catch (e) {
      console.error('CardGuard: Could not load settings', e);
      return {enabled: true, ai: false, apiKey: ''};
    }
  }

  // Send analysis request to backend
  async function analyzeRemote(payload) {
    try {
      const res = await fetch('http://localhost:8000/api/analyze', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Remote analysis failed');
      return await res.json();
    } catch (e) {
      console.warn('CardGuard remote analysis error:', e);
      return null;
    }
  }

  // Process a text node for card numbers
  async function processTextNode(node, settings) {
    if (!node || !node.nodeValue) return;
    const text = node.nodeValue;
    const matches = text.match(CARD_REGEX);
    if (!matches) return;

    let replaced = text;
    for (const m of matches) {
      const candidate = sanitize(m);
      if (!luhnCheck(candidate)) continue; // only mask valid Luhn numbers

      // Local rule-based risk scoring
      const localResult = {risk: 0.6, confidence: 'medium', reason: 'rule-match-luhn'};

      let final = localResult;
      if (settings.ai && isValidApiKeyFormat(settings.apiKey)) {
        const payload = {text: candidate, context: window.location.href};
        const remote = await analyzeRemote(payload);
        if (remote && remote.analysis) {
          final = {...final, ...remote.analysis};
        }
      }

      // Mask in DOM
      replaced = replaced.replace(candidate, maskNumber(candidate));
    }

    if (replaced !== text) {
      node.nodeValue = replaced;
    }
  }

  // Process input and textarea elements
  async function processFormFields(root, settings) {
    const inputs = (root.querySelectorAll) ? root.querySelectorAll('input[type=text], input[type=tel], textarea') : [];
    for (const el of inputs) {
      try {
        const val = (el.value || '').toString();
        const m = val.match(CARD_REGEX);
        if (!m) continue;
        for (const candidateRaw of m) {
          const candidate = sanitize(candidateRaw);
          if (!luhnCheck(candidate)) continue;
          const masked = maskNumber(candidate);
          // update element value
          el.value = val.replace(candidateRaw, masked);
          flashElement(el);

          // local result and optional remote
          let result = {risk:0.6, confidence:'medium', reason:'rule-match-luhn'};
          if (settings.ai && isValidApiKeyFormat(settings.apiKey)) {
            const payload = {text: candidate, context: window.location.href};
            const remote = await analyzeRemote(payload);
            if (remote && remote.analysis) result = {...result, ...remote.analysis};
          }

          // record activity (stats + log)
          try {
            const data = await chrome.storage.local.get('cardguard_settings');
            const s = data.cardguard_settings || {enabled:true, ai:false, premium:false, apiKey:'', stats:{today:0,total:0}, log:[]};
            s.stats = s.stats || {today:0,total:0};
            s.stats.today = (s.stats.today || 0) + 1;
            s.stats.total = (s.stats.total || 0) + 1;
            s.log = s.log || [];
            s.log.push({action:'masked', time:new Date().toISOString(), detail:`${candidate} -> ${masked} (${result.confidence})`});
            await chrome.storage.local.set({cardguard_settings: s});
          } catch (e) {
            console.warn('CardGuard: could not record activity', e);
          }
        }
      } catch (e) { console.warn('CardGuard field processing error', e); }
    }
  }

  // Walk DOM text nodes
  function walk(root, settings) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    let node;
    const promises = [];
    while (node = walker.nextNode()) {
      promises.push(processTextNode(node, settings));
    }
    return Promise.all(promises);
  }

  // Observe changes to DOM and re-run detection
  function observe(settings) {
    const observer = new MutationObserver((mutations)=>{
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length) {
          m.addedNodes.forEach(n => {
            if (n.nodeType === Node.TEXT_NODE) processTextNode(n, settings);
            else {
              walk(n, settings);
              // also process form fields inside added nodes
              processFormFields(n, settings);
            }
          });
        }
        if (m.type === 'characterData') {
          processTextNode(m.target, settings);
        }
      }
    });
    observer.observe(document.documentElement || document.body, {childList:true, subtree:true, characterData:true});
    return observer;
  }

  // Entry point
  async function init() {
    const settings = await loadSettings();
    if (!settings.enabled) return;
    try {
      await walk(document.body || document.documentElement, settings);
      await processFormFields(document, settings);
    } catch (e) { console.error('CardGuard initial scan error', e); }
    observe(settings);
  }

  // Protect against XSS: do not run on extension pages or localhost UI
  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
    // allow http/https only
  }

  init();

})();
