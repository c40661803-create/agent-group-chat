/**
 * 多智能体群聊工作台 · 服务端
 * 零第三方依赖，仅使用 Node 内置模块（需要 Node 18+，推荐 22）
 *
 * 职责只有两件事：
 *   1. 托管 public/ 下的静态页面
 *   2. 把前端发来的对话请求转发给各家模型接口（解决浏览器跨域 + 隐藏密钥）
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('请求内容过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('请求格式不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

// 把用户填的接口地址补全成 /chat/completions
function completionsUrl(baseUrl) {
  let u = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!u) throw new Error('缺少接口地址');
  if (!/^https?:\/\//i.test(u)) throw new Error('接口地址要以 http:// 或 https:// 开头');
  if (/\/chat\/completions$/i.test(u)) return u;
  return u + '/chat/completions';
}

function modelsUrl(baseUrl) {
  let u = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(u)) u = u.replace(/\/chat\/completions$/i, '');
  return u + '/models';
}

/* ---------------- 对话转发（支持流式） ---------------- */
async function handleChat(req, res) {
  let payload;
  try {
    payload = await readBody(req);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }

  const { baseUrl, apiKey, model, messages, temperature, maxTokens, stream } = payload;
  if (!model) return sendJson(res, 400, { error: '没有选择模型' });
  if (!Array.isArray(messages) || messages.length === 0) {
    return sendJson(res, 400, { error: '对话内容为空' });
  }

  let url;
  try {
    url = completionsUrl(baseUrl);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }

  const body = JSON.stringify({
    model,
    messages,
    temperature: typeof temperature === 'number' ? temperature : 0.7,
    max_tokens: maxTokens || 2048,
    stream: stream !== false
  });

  const ctrl = new AbortController();
  req.on('close', () => ctrl.abort());

  let upstream;
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (apiKey || ''),
        Accept: stream !== false ? 'text/event-stream' : 'application/json'
      },
      body,
      signal: ctrl.signal
    });
  } catch (e) {
    if (ctrl.signal.aborted) return;
    return sendJson(res, 502, {
      error: '连不上模型服务，请检查接口地址。原始信息：' + (e.message || '')
    });
  }

  if (!upstream.ok) {
    const txt = await upstream.text().catch(() => '');
    let hint = '';
    if (upstream.status === 401 || upstream.status === 403) {
      hint = '密钥无效或没有权限';
    } else if (upstream.status === 404) {
      hint = '接口地址或模型名不对';
    } else if (upstream.status === 429) {
      hint = '触发限流或额度用完';
    }
    return sendJson(res, upstream.status, {
      error: `${hint || '模型服务返回错误'}（HTTP ${upstream.status}）`,
      detail: String(txt || '').slice(0, 800)
    });
  }

  res.writeHead(200, {
    'Content-Type': stream !== false ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  if (stream === false) {
    const txt = await upstream.text().catch(() => '');
    return res.end(txt);
  }

  try {
    for await (const chunk of upstream.body) {
      if (ctrl.signal.aborted) break;
      res.write(chunk);
    }
  } catch (e) {
    // 上游中途断开，已经推给前端的内容保留
  }
  res.end();
}

/* ---------------- 拉取可用模型列表 ---------------- */
async function handleModels(req, res) {
  let payload;
  try {
    payload = await readBody(req);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }
  const { baseUrl, apiKey } = payload;
  let url;
  try {
    url = modelsUrl(baseUrl);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }

  try {
    const r = await fetch(url, {
      headers: { Authorization: 'Bearer ' + (apiKey || '') }
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      return sendJson(res, r.status, {
        error: `读取模型列表失败（HTTP ${r.status}）`,
        detail: String(t).slice(0, 500)
      });
    }
    const j = await r.json();
    const list = (j.data || j.models || [])
      .map((m) => (typeof m === 'string' ? m : m.id || m.name))
      .filter(Boolean)
      .sort();
    sendJson(res, 200, { models: list });
  } catch (e) {
    sendJson(res, 502, { error: '连不上接口：' + (e.message || '') });
  }
}

/* ---------------- 静态文件 ---------------- */
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('禁止访问');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('页面不存在');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

/* ---------------- 启动 ---------------- */
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;

  if (p === '/api/health') return sendJson(res, 200, { ok: true, ts: Date.now() });
  if (p === '/api/chat' && req.method === 'POST') return handleChat(req, res);
  if (p === '/api/models' && req.method === 'POST') return handleModels(req, res);
  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, p);

  sendJson(res, 404, { error: '未知接口' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('群聊工作台已启动：http://localhost:' + PORT);
});
