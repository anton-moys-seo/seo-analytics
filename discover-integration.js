/* Google Discover живёт отдельно от фильтров и периода общей динамики. */
(function (global) {
  'use strict';
  let visible = false, instance = null, pending = null, assetsReady = false;
  let styleRequest = null, scriptRequest = null;
  // Первые 12 символов SHA-256 содержимого; обновлять вместе с каждым файлом.
  const DISCOVER_STYLE_VERSION = '3be1381cc07b';
  const DISCOVER_SCRIPT_VERSION = 'f87ff050ef13';

  function asset(tag, url) {
    return new Promise((resolve, reject) => {
      const element = document.createElement(tag);
      if (tag === 'link') { element.rel = 'stylesheet'; element.href = url; }
      else { element.src = url; element.async = true; }
      element.onload = () => resolve(element);
      element.onerror = () => { element.remove(); reject(new Error('Не удалось загрузить модуль Discover.')); };
      document.head.appendChild(element);
    });
  }

  function start() {
    if (instance || pending || !visible) return;
    const root = document.getElementById('discover-root');
    if (!root) return;
    const status = document.getElementById('discover-integration-status');
    status.textContent = 'Загрузка модуля Discover...';
    let deferred = false;
    if (!assetsReady) {
      if (!styleRequest) styleRequest = asset('link', `discover.css?v=${DISCOVER_STYLE_VERSION}`).catch((error) => { styleRequest = null; throw error; });
      if (!scriptRequest) scriptRequest = asset('script', `discover.js?v=${DISCOVER_SCRIPT_VERSION}`).catch((error) => { scriptRequest = null; throw error; });
    }
    pending = (assetsReady ? Promise.resolve() : Promise.all([styleRequest, scriptRequest]).then(() => { assetsReady = true; }))
      .then(() => {
        if (!visible || instance) { deferred = !visible && !instance; return; }
        if (!global.DiscoverUI || typeof global.DiscoverUI.mount !== 'function') throw new Error('Модуль Discover недоступен.');
        instance = global.DiscoverUI.mount(root, { loadJSON: global.loadJSON, name: 'discover.json' });
        status.textContent = '';
      })
      .catch(() => {
        status.textContent = 'Не удалось загрузить модуль Discover. ';
        const retry = document.createElement('button');
        retry.type = 'button'; retry.textContent = 'Повторить';
        retry.addEventListener('click', () => { pending = null; start(); }, { once: true });
        status.appendChild(retry);
      })
      .finally(() => { pending = null; if (deferred && visible) start(); });
  }

  function sync(options) {
    const block = document.getElementById('discover-block');
    if (!block) return;
    visible = Boolean(options?.ready && options.view === 'media' && options.project === 'skillbox-media');
    block.hidden = !visible;
    if (visible) start();
  }
  global.DiscoverBridge = { sync };
})(window);
