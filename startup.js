/* Keep the cover visible even when a dependency or the graphics device fails. */
(function () {
  'use strict';
  var ready = false, failed = false;
  var status = document.createElement('div');
  status.id = 'startupStatus';
  status.setAttribute('role', 'status');
  status.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:45;max-width:90vw;padding:7px 14px;border-radius:5px;background:rgba(23,19,16,.8);color:#e5d1a5;font:13px sans-serif;text-align:center;pointer-events:none';
  status.textContent = '正在准备游戏…';
  document.body.appendChild(status);
  var boot = window.__GAME_BOOT__ = {
    state: { ready: false, error: null, models: { completed: 0, total: 0, active: 0 } },
    fail: function (message, error) {
      if (failed) return;
      failed = true;
      document.body.dataset.gameReady = 'error';
      boot.state.error = String(error && (error.message || error) || message);
      status.style.display = 'none';
      var panel = document.createElement('div');
      panel.id = 'startupError'; panel.setAttribute('role', 'alert');
      panel.style.cssText = 'position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;background:rgba(23,19,16,.97);color:#efe2c8;text-align:center;font:16px/1.8 sans-serif';
      var title = document.createElement('h2');title.textContent = '游戏暂时未能显示';
      var text = document.createElement('p');text.textContent = message;
      var retry = document.createElement('button');retry.textContent = '重新打开游戏';
      retry.style.cssText = 'padding:12px 26px;background:#6b3028;border:1px solid #b89254;color:#fff0d0;border-radius:5px;cursor:pointer;font:16px sans-serif';
      retry.onclick = function () { location.reload(); };
      panel.appendChild(title);panel.appendChild(text);panel.appendChild(retry);document.body.appendChild(panel);
      console.error('Game startup:', error || message);
    },
    progress: function (completed, total, active) {
      boot.state.models = { completed: completed, total: total, active: active };
      status.dataset.completed = completed;status.dataset.total = total;status.dataset.active = active;
      if (failed) return;
      status.textContent = total ? '街景载入中 · ' + completed + '/' + total : '正在准备游戏…';
      status.style.display = ready && completed === total ? 'none' : 'block';
    },
    ready: function () {
      ready = true;boot.state.ready = true;
      document.body.dataset.gameReady = 'true';
      var m = boot.state.models;boot.progress(m.completed, m.total, m.active);
    }
  };
  window.addEventListener('error', function (event) {
    if (ready || failed) return;
    var script = event.target && event.target.tagName === 'SCRIPT' ? event.target : null;
    if (script && /_b64_/.test(script.src)) return; // Model requests have their own fallback.
    if (event.error || script) boot.fail('启动文件未能加载或初始化。请使用文件夹中的“启动游戏”打开，或点击下方重试。', event.error || (script && script.src));
  }, true);

  // file:// loads only the requested model, rather than parsing every large base64 script before the cover.
  var pending = {};
  window.__ASSET_B64__ = window.__ASSET_B64__ || {};
  window.__LOAD_OFFLINE_ASSET__ = function (key) {
    if (location.protocol !== 'file:' || !key) return Promise.resolve();
    if (window.__ASSET_B64__[key] || (window.__OFFLINE_ASSETS__ && window.__OFFLINE_ASSETS__[key])) return Promise.resolve();
    if (pending[key]) return pending[key];
    var file = window.__OFFLINE_MODEL_FILES__ && window.__OFFLINE_MODEL_FILES__[key];
    if (!file) return Promise.resolve();
    pending[key] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');script.src = file;script.async = true;
      function cleanup() { script.onload = script.onerror = null;script.remove(); }
      script.onload = function () {
        cleanup();
        if (window.__ASSET_B64__[key] || (window.__OFFLINE_ASSETS__ && window.__OFFLINE_ASSETS__[key])) resolve();
        else { delete pending[key];reject(new Error('离线模型未登记：' + key)); }
      };
      script.onerror = function () { cleanup();delete pending[key];reject(new Error('离线模型无法读取：' + key)); };
      document.head.appendChild(script);
    });
    return pending[key];
  };
})();
