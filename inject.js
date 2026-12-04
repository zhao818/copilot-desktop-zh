// GitHub Copilot 桌面端中文汉化注入器 v8 (WebView2 CDP)
//
// 出处 / 署名：
//   本文件基于 zhao818/copilot-desktop-zh (MIT License) 的 inject.js 修改而来，
//   原有基础结构与逻辑的著作权归原作者 zhao818 所有。
//   本文件内由 qy0214 新增/修改的部分：
//     - 文本长度上限 400 → 1500
//     - “MCP Servers · <描述>” 前缀 + 描述分别翻译
//     - v8 性能优化（按需安装 / 防自触发 / WeakMap 缓存）
//   未使用任何第三方项目的代码。
//
// v8 性能优化：
//   1) 字典只在“首次 / 字典被修改 / 页面重载”时整包安装一次（不再每 3 秒重发 265KB）；
//   2) 安装后由页面自身 (MutationObserver + 轻量轮询) 应用，Node 端只在必要时下发；
//   3) 应用时先断开观察器、结束后恢复 —— 消除“自己改 DOM → 又触发自己”的死循环；
//   4) 用 WeakMap 记住已处理的文本节点/属性，稳定页面几乎零开销。
const fs = require('fs');
const path = require('path');
const http = require('http');
const DICT_PATH = path.join(__dirname, 'dictionary.json');

// 注意：本函数会被序列化后注入到页面里执行，不能引用外部变量/Node API。
function pageMain(DICT, VERSION) {
  const textRes = (DICT.textPatterns || []).map(function (e) { return [new RegExp(e[0], e[2]), e[1]]; });
  const attrRes = (DICT.attrPatterns || []).map(function (e) { return [new RegExp(e[0], e[2]), e[1]]; });
  const wholeEls = DICT.wholeElements || {};
  const SAMPLE_RE = /^(.+)\. Creates a sample project\.$/;
  const CHAT_RE = /^Chat: (.+)$/;
  const PREFIXES = ['MCP Servers · ', 'MCP 服务器 · '];
  const SKIP = 'pre, code, script, style, textarea, [contenteditable="true"]';
  const OBS_OPTS = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'placeholder', 'title', 'alt'] };
  const textSeen = new WeakMap();
  const attrSeen = new WeakMap();

  function attrSnap(el) {
    return (el.getAttribute('placeholder') || '') + '\u0001' + (el.getAttribute('aria-label') || '') + '\u0001' + (el.getAttribute('title') || '') + '\u0001' + (el.getAttribute('alt') || '');
  }

  function apply() {
    if (window.__copilotZhApplying) return 'busy';
    window.__copilotZhApplying = true;
    const obs = window.__copilotZhObs;
    if (obs) obs.disconnect();
    let replaced = 0;
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const parent = n.parentElement;
        if (!parent || parent.closest(SKIP)) continue;
        const t = n.textContent.trim();
        if (!t || t.length > 1500 || t.length < 2) continue;
        if (textSeen.get(n) === t) continue; // 该节点内容未变，跳过
        // 1) 精确文本
        if (DICT.texts[t] !== undefined) {
          if (n.nodeValue.trim() !== DICT.texts[t]) { n.nodeValue = DICT.texts[t]; replaced++; }
          textSeen.set(n, DICT.texts[t]);
          continue;
        }
        // 2) “前缀 · 描述”（前缀与描述分别翻译）
        let hit = false;
        for (let k = 0; k < PREFIXES.length; k++) {
          const pre = PREFIXES[k];
          if (t.indexOf(pre) === 0) {
            const rest = t.slice(pre.length).trim();
            if (rest && DICT.texts[rest] !== undefined) {
              const nv = 'MCP 服务器 · ' + DICT.texts[rest];
              if (n.nodeValue !== nv) { n.nodeValue = nv; replaced++; }
              textSeen.set(n, nv); hit = true;
            }
          }
        }
        if (hit) continue;
        // 3) 正则（仅当父元素只有一个文本子节点）
        let tcount = 0, s = parent.firstChild;
        while (s) { if (s.nodeType === 3 && s.textContent.trim()) tcount++; s = s.nextSibling; }
        if (tcount > 1) continue;
        let matched = false;
        for (let i = 0; i < textRes.length; i++) {
          if (textRes[i][0].test(t)) {
            const v = t.replace(textRes[i][0], textRes[i][1]);
            if (n.nodeValue !== v) { n.nodeValue = v; replaced++; }
            textSeen.set(n, v); matched = true; break;
          }
        }
        if (!matched) textSeen.set(n, t);
      }

      // 整句（父元素含多个文本子节点）
      const els = document.querySelectorAll('body *');
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        if (el.children.length > 0) continue;
        const cns = el.childNodes;
        let cnt = 0; for (let j = 0; j < cns.length; j++) if (cns[j].nodeType === 3 && cns[j].textContent.trim()) cnt++;
        if (cnt < 2) continue;
        const full = el.textContent.trim();
        if (wholeEls[full] !== undefined && el.textContent !== wholeEls[full]) { el.textContent = wholeEls[full]; replaced++; continue; }
        const cm = CHAT_RE.exec(full);
        if (cm) { const title = DICT.texts[cm[1]] !== undefined ? DICT.texts[cm[1]] : cm[1]; const target = '聊天: ' + title; if (el.textContent !== target) { el.textContent = target; replaced++; } }
      }

      // 属性：placeholder / aria-label / title / alt
      const attrEls = document.querySelectorAll('[placeholder],[aria-label],[title],[alt]');
      for (let i = 0; i < attrEls.length; i++) {
        const el = attrEls[i];
        const snapBefore = attrSnap(el);
        if (attrSeen.get(el) === snapBefore) continue; // 属性未变，跳过
        const names = ['placeholder', 'aria-label', 'title', 'alt'];
        for (let a = 0; a < 4; a++) {
          const name = names[a];
          const v = el.getAttribute(name);
          if (!v) continue;
          if (DICT.attrs[v] !== undefined) { el.setAttribute(name, DICT.attrs[v]); continue; }
          const sm = SAMPLE_RE.exec(v);
          if (sm && DICT.texts[sm[1]] !== undefined) { el.setAttribute(name, DICT.texts[sm[1]] + '。创建示例项目。'); continue; }
          for (let p = 0; p < attrRes.length; p++) { if (attrRes[p][0].test(v)) { el.setAttribute(name, v.replace(attrRes[p][0], attrRes[p][1])); break; } }
        }
        attrSeen.set(el, attrSnap(el));
      }

      if (document.title === 'GitHub Copilot') document.title = 'GitHub Copilot 中文版';
    } catch (e) {
      // 忽略单次异常
    } finally {
      if (obs) { try { obs.observe(document.body, OBS_OPTS); } catch (e) {} }
      window.__copilotZhApplying = false;
    }
    return 'replaced:' + replaced;
  }

  if (window.__copilotZhObs) { try { window.__copilotZhObs.disconnect(); } catch (e) {} }
  if (window.__copilotZhTimer) clearInterval(window.__copilotZhTimer);
  const mo = new MutationObserver(function () {
    if (window.__copilotZhApplying) return;
    clearTimeout(window.__copilotZhDbt);
    window.__copilotZhDbt = setTimeout(apply, 60);
  });
  mo.observe(document.body, OBS_OPTS);
  window.__copilotZhObs = mo;
  window.__copilotZhApply = apply;
  window.__copilotZhTimer = setInterval(apply, 2500);
  window.__copilotZhVersion = VERSION;
  window.__copilotZhInstalled = true;
  return apply();
}

function buildInstallPayload(version) {
  const DICT = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
  return '(' + pageMain.toString() + ')(' + JSON.stringify(DICT) + ',' + version + ')';
}

function getTargets() {
  return new Promise((resolve) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve([]); } });
    }).on('error', () => resolve([]));
  });
}

function injectOnce(wsUrl, payload) {
  return new Promise((resolve) => {
    let ws;
    try { ws = new WebSocket(wsUrl); } catch (e) { resolve('wserr'); return; }
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} resolve('timeout'); }, 8000);
    ws.onopen = () => { ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: payload, returnByValue: true } })); };
    ws.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.id === 1) {
          const v = m.result && m.result.result && m.result.result.value;
          clearTimeout(timer); ws.close();
          resolve(v === undefined ? 'no-return' : v);
        }
      } catch (err) { }
    };
    ws.onerror = () => { clearTimeout(timer); try { ws.close(); } catch (e) {} resolve('wserror'); };
    ws.onclose = () => { clearTimeout(timer); resolve('wsclosed'); };
  });
}

async function loop() {
  let lastLog = 0;
  while (true) {
    let version = 0;
    try { version = Math.floor(fs.statSync(DICT_PATH).mtimeMs); } catch (e) { version = 0; }
    const targets = await getTargets();
    const page = targets.find((t) => t.type === 'page');
    if (page && page.webSocketDebuggerUrl) {
      const ws = page.webSocketDebuggerUrl;
      // 轻量探针：仅在“未安装 / 字典已更新 / 页面已重载”时才下发整包
      const state = await injectOnce(ws, '((window.__copilotZhInstalled && window.__copilotZhVersion === ' + version + ") ? 'ok' : 'need')");
      if (state !== 'ok') {
        let payload = '';
        try { payload = buildInstallPayload(version); } catch (e) { console.error('[copilot-zh] 读取字典失败: ' + e.message); }
        if (payload) {
          const r = await injectOnce(ws, payload);
          const now = Date.now();
          if (now - lastLog > 10000) { console.log('[copilot-zh] ' + new Date().toLocaleTimeString() + ' 注入: ' + r); lastLog = now; }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

console.log('[copilot-zh] 汉化注入器 v8 已启动');
loop().catch((e) => { console.error(e); process.exit(1); });
