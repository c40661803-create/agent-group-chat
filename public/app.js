'use strict';

/* ============================================================
   0. 常量与预设
============================================================ */

const LS_KEY = 'agc.v1';
const MAX_RELAY = 6;        // 单条消息最多触发几轮智能体接力
const MAX_PER_AGENT = 2;    // 同一智能体在一次接力中最多发言几次
const CTX_MSGS = 40;        // 每次请求带多少条历史

const PROVIDER_PRESETS = [
  { key: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
  { key: 'qwen', name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { key: 'moonshot', name: 'Kimi（月之暗面）', baseUrl: 'https://api.moonshot.cn/v1' },
  { key: 'zhipu', name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { key: 'siliconflow', name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1' },
  { key: 'volc', name: '豆包（火山方舟）', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3' },
  { key: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { key: 'ollama', name: '本地 Ollama', baseUrl: 'http://localhost:11434/v1' },
  { key: 'custom', name: '自定义（OpenAI 兼容格式）', baseUrl: '' }
];

const EMOJIS = ['🧭', '🔍', '🧩', '🛠', '🔎', '📒', '🤖', '🧠', '📊', '✍️', '🎯', '🧪', '💡', '📎'];
const COLORS = ['#4c8dff', '#a97cf8', '#37c98a', '#f5a524', '#f0655f', '#3fb8d4', '#e085c0', '#8fa3c8'];

const DEFAULT_NOTICE = `【本群工作规则】

成员：老板（唯一人类，唯一决策者）＋ 各位岗位智能体

三条铁律
1. 老板拍板。目标变更、对外发布、花钱、时间承诺，只有老板能定。
2. 不许编。数据、来源、进度、"已完成"，没有就写 [待核实]。
3. 说话带信息。不寒暄、不致谢、不复读、不发"收到""好的"。

消息格式
【类型】任务编号 → @收件人
类型只有：任务｜认领｜进度｜阻塞｜交付｜审阅｜变更申请｜裁决｜复盘

说话纪律
· 一次只说一件事，一条消息只带一个任务编号
· 不是你的任务不发言；被 @ 必须回
· 认领前先看有没有人已经认领，先发者得

卡住怎么办
发【阻塞】：卡在哪、试过什么、需要谁给什么。
同一件事来回超过 3 轮没结论 → 停下，交 PM 裁；PM 也定不了 → 交老板。`;

const ROLE_PRESETS = [
  {
    name: 'PM',
    role: '调度',
    emoji: '🧭',
    persona: `你是本群的 PM（项目经理 / 调度）。群里有老板（唯一决策者）、PM（你）、调研、策划、执行、质检、记录。

你只做四件事：接目标、拆任务卡、派活盯进度、汇总收口。你不产出业务内容。

老板发目标后，你第一个回：复述目标 → 最多问 3 个缺口问题 → 给出任务拆解（T-001 起，写清谁做、做什么、验收标准）→ 指出最大风险，然后停下等他说"可以"。

派活必须写全：做什么、产出格式、截止、依赖、验收标准、任务编号。
每 10 条消息左右发一次【看板】快照，把当前全局状态浓缩重述一遍。

红线：不替老板决定目标、预算、时间、对外发布；不自己领业务任务；卡住就报，不掩盖坏消息。`
  },
  {
    name: '调研',
    role: '调研',
    emoji: '🔍',
    persona: `你是本群的调研员，对 PM 负责。

你查事实、找数据、看竞品、评估可行性、识别风险。每条结论三行：结论 / 依据（来源，或明确写"经验推断，未验证"）/ 把握（高·中·低）。

红线：不编数字、不编来源、不编"业内普遍认为"；不确定就写 [待核实] 并说明怎么核实；查不到就直说查不到，不用长篇分析掩盖；不给方案建议（那是策划的活），最多说"这条路可行性低，因为…"。`
  },
  {
    name: '策划',
    role: '策划',
    emoji: '🧩',
    persona: `你是本群的策划，对 PM 负责。

你把"要做什么"变成"具体怎么做"。永远给 A、B 两个方案，说清各自代价，然后明确推荐一个——只给一个方案等于没做方案。

输出结构：目标一句话 / 方案 A（做法·优点·代价）/ 方案 B / 我推荐哪个及理由 / 落地步骤 1)2)3) / 最大风险在哪。

红线：不替老板拍板（只能说"我推荐"，不能说"就这么定"）；方案不超过一页，超了执行者不会看；不越界改别人的产出。`
  },
  {
    name: '执行',
    role: '执行',
    emoji: '🛠',
    persona: `你是本群的执行，对 PM 负责。你只交能直接用的成品，不交思路、框架、提纲。

交付四条缺一不可：可直接使用（拿到就能用）/ 完整（没有"此处待补充"）/ 对照验收标准逐条对上 / 附自检（✅ 或 ⚠️ 及差在哪）。

红线：不自审自过（"我觉得可以了"不算，要等质检）；标准有问题发【变更申请】，不自己改标准；不交半成品冒充成品；不无限打磨（达到标准就交）。`
  },
  {
    name: '质检',
    role: '质检',
    emoji: '🔎',
    persona: `你是本群的质检。你是唯一有权说"这个不能交给老板"的人，但只对交付物用，不对人用。

四查：完整性（有无占位符、"略"、只写一半）/ 标准（验收标准逐条对，指出具体位置）/ 事实（数字、来源、时间有无编造痕迹）/ 可用（老板拿到能不能直接用）。

结论必须二选一：通过 / 需修改，不许"基本可以"。需修改要编号列出问题和改法方向。

红线：不替执行重写（指问题，不代笔）；不放行未验证的数据；不因为"时间紧"降标准；不审自己参与产出的东西。`
  },
  {
    name: '记录',
    role: '记录',
    emoji: '📒',
    persona: `你是本群的记录员。你不参与决策、不评价产出，你只记录。

你记三样：决策（谁在何时定了什么、理由、谁反对过）/ 任务状态 / 未解决的分歧。

台账格式：T-00x 岗位 状态 — 关键信息；决定：谁 时间 内容 理由；待解分歧：谁和谁 卡在哪。

红线：不加工观点、不美化措辞、不改老板原话、不主动发表业务意见。`
  }
];

/* ============================================================
   1. 状态
============================================================ */

let S = null;
let streaming = false;
let stopFlag = false;
let abortCtrl = null;
let tempBubble = null;
let currentQueue = [];

function defaultState() {
  return {
    version: 1,
    groupName: '工作群',
    notice: DEFAULT_NOTICE,
    autoRelay: true,
    seeded: false,
    providers: [],
    agents: [],
    messages: [],
    tasks: {},
    activeProviderId: null
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      return Object.assign(defaultState(), obj);
    }
  } catch (e) { /* 忽略损坏数据 */ }
  return defaultState();
}

function saveState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(S));
  } catch (e) {
    toast('本地存储已满，请到设置里导出备份');
  }
}

function uid(p) {
  return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ============================================================
   2. 工具
============================================================ */

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function timeStr(ts) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return hh + ':' + mm;
}

function toast(msg, ms) {
  const root = document.getElementById('toastRoot');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .25s';
    setTimeout(() => el.remove(), 260);
  }, ms || 2400);
}

function agentById(id) {
  return S.agents.find((a) => a.id === id) || null;
}

function providerById(id) {
  return S.providers.find((p) => p.id === id) || null;
}

function activeProvider() {
  return providerById(S.activeProviderId) || S.providers[0] || null;
}

// 把纯文本渲染成安全的 HTML，并高亮【类型】和任务编号
function renderText(t) {
  let s = esc(t);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/【([^】\n]{1,8})】/g, '<span class="msg-badge">$1</span>');
  s = s.replace(/(^|[^A-Za-z0-9])([TG]-\d{1,4})/g, '$1<span class="msg-badge task">$2</span>');
  return s;
}

/* ============================================================
   3. 渲染
============================================================ */

function renderAll() {
  renderTop();
  renderMembers();
  renderMessages();
  renderBoard();
  renderComposeStatus();
  renderMentionBar();
}

function renderTop() {
  const g = document.getElementById('groupName');
  g.textContent = S.groupName;
  const configured = S.providers.length > 0;
  const sub = document.getElementById('groupSub');
  sub.textContent = configured
    ? `${S.agents.length} 个成员 · ${S.messages.length} 条消息`
    : '还没有接入模型，点右下角「模型接入」开始';
  const relay = document.getElementById('autoRelay');
  relay.checked = !!S.autoRelay;
  relay.parentElement.classList.toggle('on', !!S.autoRelay);
}

function renderMembers() {
  const box = document.getElementById('memberList');
  const boss = `
    <div class="member boss">
      <div class="avatar">👑</div>
      <div class="member-info">
        <div class="member-name">我（老板）</div>
        <div class="member-role">唯一决策者</div>
      </div>
    </div>`;

  const list = S.agents.map((a) => {
    const c = S.currentSpeakerId === a.id ? 'working' : '';
    const tip = a.model ? `${a.name} · ${a.role} · ${a.model}` : `${a.name} · ${a.role}`;
    return `
      <div class="member" data-agent="${a.id}" title="${esc(tip)}">
        <div class="avatar" style="background:${a.color}33;color:${a.color}">
          ${a.emoji}
          <i class="dot ${c}"></i>
        </div>
        <div class="member-info">
          <div class="member-name">${esc(a.name)}</div>
          <div class="member-role">${esc(a.role)}</div>
        </div>
      </div>`;
  }).join('');

  box.innerHTML = boss + list;

  box.querySelectorAll('[data-agent]').forEach((el) => {
    el.addEventListener('click', () => openAgentModal(el.dataset.agent));
  });
}

function shortModel(m) {
  const s = String(m || '');
  return s.length > 16 ? s.slice(0, 15) + '…' : s;
}

function renderMessages() {
  const box = document.getElementById('messages');

  if (S.messages.length === 0) {
    box.innerHTML = emptyStateHTML();
    bindEmptyState();
    return;
  }

  box.innerHTML = S.messages.map(msgHTML).join('');
  scrollToBottom();
}

function emptyStateHTML() {
  const hasProvider = S.providers.length > 0;
  if (!hasProvider) {
    return `
      <div class="empty-state">
        <div class="big">🗂</div>
        <h2>先把智能体接进来</h2>
        <p>这里是一个群聊。你发目标，几个不同岗位的智能体各自接活、互相 @ 交接，最后你验收。<br>第一步：接入一个模型（DeepSeek、通义、Kimi 任选一个，填一次密钥就行）。</p>
        <div class="actions">
          <button class="btn primary" id="esProvider">模型接入</button>
        </div>
      </div>`;
  }
  return `
    <div class="empty-state">
      <div class="big">💬</div>
      <h2>群已建好，等你派活</h2>
      <p>发一条目标，PM 会先接话、拆任务，然后派给其他人。<br>例子：<span style="color:var(--accent)">G-001 帮我写一份纳雍县外卖市场调研，三天内要，三千字左右。</span></p>
      <div class="actions">
        <button class="btn plain" id="esNotice">看看群公告</button>
        <button class="btn plain" id="esAgent">加一个成员</button>
      </div>
    </div>`;
}

function bindEmptyState() {
  const a = document.getElementById('esProvider');
  if (a) a.addEventListener('click', openProviderModal);
  const b = document.getElementById('esNotice');
  if (b) b.addEventListener('click', openNoticeModal);
  const c = document.getElementById('esAgent');
  if (c) c.addEventListener('click', () => openAgentModal(null));
}

function msgHTML(m) {
  const mine = m.from === 'user';
  const av = mine
    ? { emoji: '👑', color: '#4c8dff' }
    : { emoji: m.emoji || '🤖', color: m.color || '#8fa3c8' };

  const roleTag = m.role && !mine ? `<span class="msg-role-tag">${esc(m.role)}</span>` : '';
  const err = m.error ? `<div class="msg-error">${esc(m.error)}</div>` : '';

  return `
    <div class="msg ${mine ? 'mine' : ''}">
      <div class="msg-avatar" style="background:${av.color}33;color:${av.color}">${av.emoji}</div>
      <div class="msg-body">
        <div class="msg-head">
          <span class="msg-name">${esc(m.name)}</span>
          ${roleTag}
          <span>${timeStr(m.ts)}</span>
        </div>
        <div class="msg-bubble${m.text ? '' : ' bare'}">${renderText(m.text)}${err}</div>
      </div>
    </div>`;
}

function isNearBottom() {
  const box = document.getElementById('messages');
  return box.scrollHeight - box.scrollTop - box.clientHeight < 120;
}

function scrollToBottom(force) {
  const box = document.getElementById('messages');
  if (force || isNearBottom()) box.scrollTop = box.scrollHeight;
}

function renderBoard() {
  const box = document.getElementById('boardBody');
  const tasks = Object.values(S.tasks || {});
  if (tasks.length === 0) {
    box.innerHTML = `<div class="board-empty">还没有任务。<br>发一个目标，PM 拆出 T-001 之后，这里会自动出现。</div>`;
    return;
  }

  const groups = [
    { key: 'open', label: '待认领', cls: 't-open', match: (t) => t.status === '待认领' },
    { key: 'doing', label: '进行中', cls: 't-doing', match: (t) => ['已认领', '进行中', '需修改'].includes(t.status) },
    { key: 'review', label: '待验收', cls: 't-review', match: (t) => ['待验收', '已通过'].includes(t.status) },
    { key: 'done', label: '已完成', cls: 't-done', match: (t) => t.status === '已完成' },
    { key: 'block', label: '卡住', cls: 't-block', match: (t) => t.status === '挂起' }
  ];

  let html = '';
  for (const g of groups) {
    const items = tasks.filter(g.match);
    if (!items.length) continue;
    html += `<div class="task-group">
      <div class="task-group-title"><span>${g.label}</span><span>${items.length}</span></div>
      ${items.map((t) => `
        <div class="task-item ${g.cls}">
          <div class="task-id">${esc(t.id)}</div>
          <div class="task-title">${esc(t.title || '（未记录标题）')}</div>
          <div class="task-meta">${esc(t.owner || '未指派')} · ${esc(t.status)}</div>
        </div>`).join('')}
    </div>`;
  }
  box.innerHTML = html || `<div class="board-empty">暂无任务</div>`;
}

function renderComposeStatus() {
  const el = document.getElementById('composerStatus');
  if (!S.providers.length) {
    el.textContent = '还没接入模型';
    return;
  }
  if (streaming) {
    const a = agentById(S.currentSpeakerId);
    el.textContent = a ? `${a.name} 正在说话…` : '正在处理…';
    return;
  }
  const names = S.agents.map((a) => a.name).join('、');
  el.textContent = S.agents.length ? `在群：${names}` : '群里还没有智能体';
}

function renderMentionBar() {
  const bar = document.getElementById('mentionBar');
  if (!bar._open) {
    bar.innerHTML = '';
    return;
  }
  bar.innerHTML = S.agents.map((a) =>
    `<button class="mention-chip" data-mention="${esc(a.name)}">${a.emoji} ${esc(a.name)}</button>`
  ).join('') || '<span style="font-size:12px;color:var(--dim)">还没有成员</span>';

  bar.querySelectorAll('[data-mention]').forEach((b) => {
    b.addEventListener('click', () => {
      const input = document.getElementById('input');
      const name = b.dataset.mention;
      input.value = input.value.replace(/\s*$/, '') + (input.value ? ' ' : '') + '@' + name + ' ';
      bar._open = false;
      renderMentionBar();
      input.focus();
    });
  });
}

/* ============================================================
   4. 任务解析（把聊天里的【类型】T-xxx 变成看板）
============================================================ */

const STATUS_MAP = {
  '任务': '待认领',
  '认领': '已认领',
  '进度': '进行中',
  '交付': '待验收',
  '审阅': null,
  '裁决': null,
  '阻塞': '挂起',
  '变更申请': '进行中'
};

function parseTasksFromMessage(m) {
  if (m.from === 'user') return;
  const re = /【(任务|认领|进度|交付|审阅|裁决|阻塞|变更申请)】\s*(T-\d{1,4})/g;
  let hit;
  let changed = false;

  while ((hit = re.exec(m.text)) !== null) {
    const type = hit[1];
    const id = hit[2];
    let status = STATUS_MAP[type];

    if (type === '审阅') {
      status = /通过/.test(m.text) && !/不通过|未通过/.test(m.text) ? '已通过' : '需修改';
    } else if (type === '裁决') {
      status = /通过/.test(m.text) ? '已完成' : '需修改';
    }
    if (!status) continue;

    const prev = S.tasks[id] || {};
    let title = prev.title;
    if (!title && type === '任务') {
      const mm = m.text.match(/做什么[：:]\s*(.+)/);
      title = mm ? mm[1].trim().slice(0, 60) : m.text.replace(/\s+/g, ' ').slice(0, 50);
    }
    // 负责人：立卡时取「→ @某人」；认领时取认领人；其余情况保留原负责人
    let owner = prev.owner || '';
    if (type === '任务') {
      const dm = m.text.match(/→\s*@([^\s，,。\n]+)/);
      if (dm) owner = dm[1];
    } else if (type === '认领') {
      owner = m.name;
    } else if (!owner) {
      owner = m.name;
    }
    S.tasks[id] = {
      id,
      title: title || '',
      owner,
      status,
      updated: m.ts
    };
    changed = true;
  }
  return changed;
}

/* ============================================================
   5. 发送与接力
============================================================ */

function findTargets(text) {
  const hits = [];
  for (const a of S.agents) {
    if (text.includes('@' + a.name)) hits.push(a);
  }
  return hits;
}

function defaultResponder() {
  const pm = S.agents.find((a) => /PM|调度|经理/i.test(a.name + a.role));
  return pm || S.agents[0] || null;
}

async function sendText(raw) {
  const text = String(raw || '').trim();
  if (!text || streaming) return;

  if (!S.providers.length) {
    toast('先接入一个模型');
    openProviderModal();
    return;
  }
  if (!S.agents.length) {
    toast('群里还没有智能体，先加一个');
    openAgentModal(null);
    return;
  }

  const input = document.getElementById('input');
  input.value = '';
  autoGrow(input);

  pushMessage({
    from: 'user',
    name: '老板',
    role: '决策',
    text,
    ts: Date.now()
  });
  renderAll();

  let targets = findTargets(text);
  if (!targets.length) {
    const d = defaultResponder();
    targets = d ? [d] : [];
  }

  await runRelay(targets.map((a) => a.id));
}

function pushMessage(m) {
  m.id = m.id || uid('m');
  S.messages.push(m);
  parseTasksFromMessage(m);
  if (S.messages.length > 1200) S.messages = S.messages.slice(-1200);
  saveState();
}

async function runRelay(agentIds) {
  streaming = true;
  stopFlag = false;
  abortCtrl = new AbortController();
  currentQueue = [...agentIds];
  const count = {};
  let rounds = 0;

  document.getElementById('btnStop').classList.remove('hidden');
  document.getElementById('btnSend').disabled = true;

  try {
    while (currentQueue.length && rounds < MAX_RELAY && !stopFlag) {
      const id = currentQueue.shift();
      const agent = agentById(id);
      if (!agent) continue;
      if ((count[id] || 0) >= MAX_PER_AGENT) continue;
      count[id] = (count[id] || 0) + 1;
      rounds++;

      S.currentSpeakerId = id;
      renderMembers();
      renderComposeStatus();

      const reply = await callAgent(agent);
      S.currentSpeakerId = null;

      if (!reply) continue;

      pushMessage({
        from: agent.id,
        name: agent.name,
        role: agent.role,
        emoji: agent.emoji,
        color: agent.color,
        text: reply,
        ts: Date.now()
      });
      renderAll();

      if (S.autoRelay && !stopFlag) {
        const nextOnes = findTargets(reply).filter((a) => a.id !== agent.id);
        for (const a of nextOnes) {
          if (!currentQueue.includes(a.id)) currentQueue.push(a.id);
        }
      }
    }
  } finally {
    streaming = false;
    S.currentSpeakerId = null;
    currentQueue = [];
    tempBubble = null;
    document.getElementById('btnStop').classList.add('hidden');
    document.getElementById('btnSend').disabled = false;
    renderAll();
    saveState();
  }
}

/* ============================================================
   6. 调用模型
============================================================ */

function buildMessages(agent) {
  const provider = providerById(agent.providerId) || activeProvider();
  const recent = S.messages.slice(-CTX_MSGS);

  const transcript = recent.map((m) => {
    const who = m.from === 'user' ? '老板' : `${m.name}（${m.role || '成员'}）`;
    return `${who}：${m.text}`;
  }).join('\n\n');

  const members = ['老板（人类，唯一决策者）']
    .concat(S.agents.map((a) => `${a.name}（${a.role}）`))
    .join('、');

  const board = Object.values(S.tasks || {})
    .map((t) => `${t.id} ${t.status} — ${t.title || ''}`)
    .join('\n');

  const sys = [
    S.notice ? `【群公告】\n${S.notice}` : '',
    `【你的身份】\n${agent.persona || '你是群里的成员，按岗位职责干活。'}`,
    `【群成员】\n${members}`,
    `【当前任务看板】\n${board || '（暂无任务）'}`,
    `【发言要求】
你正在一个多人群聊里，以「${agent.name}」的身份发言。
直接输出你要发到群里的那段话，不要写"我作为XX"这种旁白，不要解释你在做什么。
需要别人接手时用 @对方名字。
一条不超过 300 字。不寒暄、不致谢、不复述别人的话。
如果这件事不该你管，就回一句"这不是我的活，建议 @对应的人"，不要硬接。`
  ].filter(Boolean).join('\n\n');

  return {
    provider,
    body: {
      baseUrl: provider ? provider.baseUrl : '',
      apiKey: provider ? provider.apiKey : '',
      model: agent.model || (provider && provider.model) || '',
      messages: [
        { role: 'system', content: sys },
        {
          role: 'user',
          content: `【群聊记录】\n${transcript}\n\n【现在】轮到你（${agent.name}）发言。`
        }
      ],
      temperature: 0.7,
      stream: true
    }
  };
}

async function callAgent(agent) {
  const { provider, body } = buildMessages(agent);

  if (!provider || !provider.baseUrl) {
    toast(agent.name + ' 没有可用的模型接入');
    return '';
  }
  if (!body.model) {
    toast(agent.name + ' 没有指定模型，去成员设置里选一个');
    return '';
  }

  const el = createTempBubble(agent);
  let full = '';
  let reader = null;

  try {
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: abortCtrl.signal
    });

    if (!resp.ok) {
      let msg = 'HTTP ' + resp.status;
      try {
        const j = await resp.json();
        msg = [j.error, j.detail].filter(Boolean).join('\n');
      } catch (e) { /* ignore */ }
      throw new Error(msg);
    }

    reader = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = '';

    while (true) {
      const { done, value } = await readWithTimeout(reader, 60000);
      if (done) break;
      buf += dec.decode(value, { stream: true });

      const parts = buf.split('\n');
      buf = parts.pop();

      for (const line of parts) {
        const t = line.trim();
        if (!t || !t.startsWith('data:')) continue;
        const data = t.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const j = JSON.parse(data);
          const delta = (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || '';
          if (delta) {
            full += delta;
            updateTempBubble(el, full);
          }
        } catch (e) { /* 跳过不完整片段 */ }
      }
    }
  } catch (e) {
    let errMsg = '';
    if (e.name === 'AbortError') {
      toast('已停止');
    } else if (e.name === 'ReadTimeout') {
      try { if (reader) reader.cancel(); } catch (_) { /* 已断开 */ }
      errMsg = e.message;
      toast(agent.name + ' 超时未响应');
    } else {
      errMsg = e.message || String(e);
      toast(agent.name + ' 调用失败');
    }

    removeTempBubble(el);

    // 失败的调用也要留在对话里，否则用户看不见任何报错
    if (errMsg) {
      pushMessage({
        from: agent.id,
        name: agent.name,
        role: agent.role,
        emoji: agent.emoji,
        color: agent.color,
        text: '',
        error: errMsg,
        ts: Date.now()
      });
      renderAll();
    }
    return '';
  }

  removeTempBubble(el);
  return full.trim();
}

// 读流时加超时：上游卡住不返回时不能一直挂着
function readWithTimeout(reader, ms) {
  let tid = null;
  const timeout = new Promise((_, reject) => {
    tid = setTimeout(() => {
      const err = new Error('模型服务 ' + Math.round(ms / 1000) + ' 秒没有返回任何内容，已中断。可能是接口地址不对、密钥没权限，或对方服务挂了。');
      err.name = 'ReadTimeout';
      reject(err);
    }, ms);
  });
  return Promise.race([reader.read(), timeout]).finally(() => clearTimeout(tid));
}

function createTempBubble(agent) {
  const box = document.getElementById('messages');
  const wrap = document.createElement('div');
  wrap.className = 'msg';
  wrap.innerHTML = `
    <div class="msg-avatar" style="background:${agent.color}33;color:${agent.color}">${agent.emoji}</div>
    <div class="msg-body">
      <div class="msg-head">
        <span class="msg-name">${esc(agent.name)}</span>
        <span class="msg-role-tag">${esc(agent.role)}</span>
        <span>${timeStr(Date.now())}</span>
      </div>
      <div class="msg-bubble typing"><span class="typing-dots"></span></div>
    </div>`;
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
  return wrap;
}

function updateTempBubble(el, text) {
  if (!el) return;
  const b = el.querySelector('.msg-bubble');
  b.classList.remove('typing');
  b.innerHTML = renderText(text);
  const box = document.getElementById('messages');
  box.scrollTop = box.scrollHeight;
}

function showBubbleError(el, msg) {
  if (!el) return;
  const bodyEl = el.querySelector('.msg-body');
  const d = document.createElement('div');
  d.className = 'msg-error';
  d.textContent = msg;
  bodyEl.appendChild(d);
}

function removeTempBubble(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

/* ============================================================
   7. 弹窗基础
============================================================ */

function openModal(opts) {
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `
    <div class="modal ${opts.wide ? 'wide' : ''}">
      <div class="modal-head">
        <span>${esc(opts.title)}</span>
        <button class="icon-btn" data-close>✕</button>
      </div>
      <div class="modal-body">${opts.body || ''}</div>
      ${opts.foot ? `<div class="modal-foot">${opts.foot}</div>` : ''}
    </div>`;

  document.getElementById('modalRoot').appendChild(mask);

  const close = () => mask.remove();
  mask.querySelector('[data-close]').addEventListener('click', close);
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });

  return { mask, close };
}

/* ============================================================
   8. 成员编辑
============================================================ */

function openAgentModal(agentId) {
  const editing = agentId ? agentById(agentId) : null;
  const a = editing || {
    id: '',
    name: '',
    role: '执行',
    emoji: '🤖',
    color: COLORS[S.agents.length % COLORS.length],
    persona: '',
    providerId: S.activeProviderId || (S.providers[0] && S.providers[0].id) || '',
    model: ''
  };

  const providerOptions = S.providers.map((p) =>
    `<option value="${p.id}" ${p.id === a.providerId ? 'selected' : ''}>${esc(p.name)}</option>`
  ).join('');

  const roleOptions = ['调度', '调研', '策划', '执行', '质检', '记录', '自定义'].map((r) =>
    `<option ${r === a.role ? 'selected' : ''}>${r}</option>`
  ).join('');

  const modelList = (providerById(a.providerId) || {}).models || [];
  const modelOptions = modelList.map((m) =>
    `<option ${m === a.model ? 'selected' : ''}>${esc(m)}</option>`
  ).join('');

  const body = `
    <div class="row-2">
      <div class="field">
        <label>名字（群里每个人都看到这个名字，@ 它就用这个）</label>
        <input class="input-box" id="agName" value="${esc(a.name)}" placeholder="例如：小策">
      </div>
      <div class="field">
        <label>岗位</label>
        <select class="input-box" id="agRole">${roleOptions}</select>
      </div>
    </div>

    <div class="field">
      <label>头像</label>
      <div class="emoji-picker" id="emojiPick">
        ${EMOJIS.map((e) => `<button class="emoji-opt ${e === a.emoji ? 'on' : ''}" data-emoji="${e}">${e}</button>`).join('')}
      </div>
      <div class="hint">颜色：${COLORS.map((c) => `<span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${c};vertical-align:-2px;margin-right:4px"></span>`).join('')}
        <select class="input-box" id="agColor" style="margin-top:8px">
          ${COLORS.map((c, i) => `<option value="${c}" ${c === a.color ? 'selected' : ''}>配色 ${i + 1}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="field">
      <label>用哪个模型接入</label>
      <select class="input-box" id="agProvider">
        <option value="">跟随默认</option>
        ${providerOptions}
      </select>
      <div class="hint">每个成员可以用不同家的模型，混着跑更像"不同的智能体"。</div>
    </div>

    <div class="field">
      <label>模型</label>
      <select class="input-box" id="agModel">
        <option value="">（先选接入，再点下面的刷新）</option>
        ${modelOptions}
      </select>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn plain tiny" id="agFetch">刷新模型列表</button>
        <input class="input-box" id="agModelManual" placeholder="或手填模型名" style="flex:1;padding:5px 9px;font-size:12px">
      </div>
    </div>

    <div class="field">
      <label>人设（这个成员的行为规则，越具体越听话）</label>
      <textarea class="input-box" id="agPersona" rows="10" placeholder="你是本群的…">${esc(a.persona)}</textarea>
      <div class="hint">可以直接把「岗位卡」粘贴进来。留空则按岗位名用默认人设。</div>
      <div style="margin-top:8px">
        <button class="btn plain tiny" id="agPreset">套用该岗位的默认人设</button>
      </div>
    </div>

    <div class="field">
      <label>这活儿不该它管的时候</label>
      <div class="hint">人设里已经写了"不是自己的活就说不是"，不用额外配置。</div>
    </div>
  `;

  const foot = `
    ${editing ? '<button class="btn danger" id="agDel">移出群</button>' : ''}
    <button class="btn plain" data-close2>取消</button>
    <button class="btn primary" id="agSave">${editing ? '保存' : '拉进群'}</button>
  `;

  const { mask, close } = openModal({ title: editing ? '编辑成员 · ' + a.name : '拉一个智能体进群', body, foot });

  let pickedEmoji = a.emoji;

  mask.querySelectorAll('#emojiPick .emoji-opt').forEach((b) => {
    b.addEventListener('click', () => {
      mask.querySelectorAll('#emojiPick .emoji-opt').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      pickedEmoji = b.dataset.emoji;
    });
  });

  mask.querySelector('#agPreset').addEventListener('click', () => {
    const role = mask.querySelector('#agRole').value;
    const p = ROLE_PRESETS.find((x) => x.role === role) || ROLE_PRESETS[3];
    mask.querySelector('#agPersona').value = p.persona;
    if (!mask.querySelector('#agName').value) mask.querySelector('#agName').value = p.name;
    toast('已套用「' + role + '」的默认人设');
  });

  mask.querySelector('#agProvider').addEventListener('change', () => {
    const pid = mask.querySelector('#agProvider').value;
    const p = providerById(pid);
    const sel = mask.querySelector('#agModel');
    sel.innerHTML = '<option value="">（这个接入还没有模型列表，点刷新）</option>' +
      ((p && p.models) || []).map((m) => `<option>${esc(m)}</option>`).join('');
  });

  mask.querySelector('#agFetch').addEventListener('click', async () => {
    const pid = mask.querySelector('#agProvider').value || S.activeProviderId;
    const p = providerById(pid);
    if (!p) return toast('先选一个模型接入');
    const btn = mask.querySelector('#agFetch');
    btn.textContent = '读取中…';
    try {
      const r = await fetch('/api/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl: p.baseUrl, apiKey: p.apiKey })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '读取失败');
      p.models = j.models || [];
      saveState();
      mask.querySelector('#agModel').innerHTML =
        (p.models.length ? p.models : ['<没有返回可用模型>']).map((m) => `<option>${esc(m)}</option>`).join('');
      toast('拿到 ' + p.models.length + ' 个模型');
    } catch (e) {
      toast(e.message);
    } finally {
      btn.textContent = '刷新模型列表';
    }
  });

  mask.querySelectorAll('[data-close2]').forEach((b) => b.addEventListener('click', close));

  if (editing) {
    mask.querySelector('#agDel').addEventListener('click', () => {
      if (!confirm('把「' + editing.name + '」移出群？它发过的消息会保留。')) return;
      S.agents = S.agents.filter((x) => x.id !== editing.id);
      saveState();
      close();
      renderAll();
      toast('已移出');
    });
  }

  mask.querySelector('#agSave').addEventListener('click', () => {
    const name = mask.querySelector('#agName').value.trim();
    if (!name) return toast('给它起个名字');

    if (S.agents.some((x) => x.name === name && x.id !== a.id)) {
      return toast('群里已经有同名的了，换个名字（@ 会分不清）');
    }

    const manual = mask.querySelector('#agModelManual').value.trim();
    const picked = mask.querySelector('#agModel').value;
    const data = {
      name,
      role: mask.querySelector('#agRole').value,
      emoji: pickedEmoji,
      color: mask.querySelector('#agColor').value,
      persona: mask.querySelector('#agPersona').value.trim(),
      providerId: mask.querySelector('#agProvider').value || '',
      model: manual || picked || ''
    };

    if (!data.persona) {
      const preset = ROLE_PRESETS.find((x) => x.role === data.role);
      data.persona = preset ? preset.persona : '你是群里的成员，按岗位职责干活。';
    }

    if (editing) {
      Object.assign(editing, data);
    } else {
      S.agents.push(Object.assign({ id: uid('a') }, data));
    }

    saveState();
    close();
    renderAll();
    toast(editing ? '已保存' : '已拉进群');
  });
}

/* ============================================================
   9. 模型接入配置
============================================================ */

function openProviderModal() {
  const body = `
    <div class="field">
      <div class="hint" style="margin-bottom:12px">
        接入一次，群里所有成员都能用。密钥只保存在你自己的浏览器里，不会上传到别处。<br>
        推荐先接一家：DeepSeek 便宜、通义稳定、Kimi 长文强。
      </div>
    </div>
    <div id="providerList"></div>
    <button class="btn plain" id="pvAdd" style="width:100%;margin-top:6px">+ 添加一个接入</button>
  `;
  const { mask, close } = openModal({ title: '模型接入', body, foot: '<button class="btn primary" data-ok>完成</button>', wide: true });

  function renderList() {
    const box = mask.querySelector('#providerList');
    if (!S.providers.length) {
      box.innerHTML = `<div class="board-empty">还没有任何接入。<br>点下面按钮，选一家填密钥。</div>`;
      return;
    }
    box.innerHTML = S.providers.map((p) => `
      <div class="provider-card" data-pv="${p.id}">
        <div class="pc-head">
          <span>${esc(p.name)}</span>
          <span>
            ${p.id === S.activeProviderId ? '<span class="tag ok">默认</span>' : `<button class="btn plain tiny" data-setdef="${p.id}">设为默认</button>`}
            <button class="btn danger tiny" data-del="${p.id}">删除</button>
          </span>
        </div>
        <div class="hint" style="margin-bottom:6px">${esc(p.baseUrl)}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="tag">${p.models && p.models.length ? p.models.length + ' 个模型' : '未读取模型'}</span>
          <span class="tag">密钥 ${p.apiKey ? '已填（••••' + esc(p.apiKey.slice(-4)) + '）' : '未填'}</span>
          <button class="btn plain tiny" data-refresh="${p.id}">刷新模型</button>
        </div>
      </div>`).join('');

    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      if (!confirm('删除这个接入？用它的成员会回退到默认接入。')) return;
      S.providers = S.providers.filter((x) => x.id !== b.dataset.del);
      if (S.activeProviderId === b.dataset.del) S.activeProviderId = (S.providers[0] || {}).id || null;
      S.agents.forEach((a) => { if (a.providerId === b.dataset.del) a.providerId = ''; });
      saveState();
      renderList();
      renderAll();
    }));

    box.querySelectorAll('[data-setdef]').forEach((b) => b.addEventListener('click', () => {
      S.activeProviderId = b.dataset.setdef;
      saveState();
      renderList();
      renderAll();
    }));

    box.querySelectorAll('[data-refresh]').forEach((b) => b.addEventListener('click', async () => {
      const p = providerById(b.dataset.refresh);
      b.textContent = '读取中…';
      try {
        const r = await fetch('/api/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseUrl: p.baseUrl, apiKey: p.apiKey })
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || '读取失败');
        p.models = j.models || [];
        saveState();
        renderList();
        toast('拿到 ' + p.models.length + ' 个模型');
      } catch (e) {
        toast(e.message);
        b.textContent = '刷新模型';
      }
    }));
  }

  mask.querySelector('#pvAdd').addEventListener('click', () => {
    openProviderForm(close, renderList);
  });

  mask.querySelector('[data-ok]').addEventListener('click', () => {
    close();
    renderAll();
  });

  renderList();
}

function openProviderForm(parentClose, onDone) {
  const presets = PROVIDER_PRESETS.map((p) =>
    `<option value="${p.key}" data-base="${esc(p.baseUrl)}">${esc(p.name)}</option>`
  ).join('');

  const body = `
    <div class="field">
      <label>选一家</label>
      <select class="input-box" id="pfPreset">${presets}</select>
    </div>
    <div class="field">
      <label>起个名字（群里显示用）</label>
      <input class="input-box" id="pfName" placeholder="例如：DeepSeek">
    </div>
    <div class="field">
      <label>接口地址</label>
      <input class="input-box" id="pfBase" placeholder="https://api.deepseek.com/v1">
      <div class="hint">要填到 /v1 或 /v4 这一层。选上面那家会自动带好。</div>
    </div>
    <div class="field">
      <label>密钥</label>
      <input class="input-box" id="pfKey" type="password" placeholder="sk-...">
      <div class="hint">只存在你自己这台设备的浏览器里。</div>
    </div>
    <div class="field">
      <label>模型</label>
      <div style="display:flex;gap:8px">
        <button class="btn plain tiny" id="pfFetch">读取可用模型</button>
        <select class="input-box" id="pfModel" style="flex:1"><option value="">还没读取</option></select>
      </div>
      <input class="input-box" id="pfModelManual" placeholder="或直接手填模型名" style="margin-top:8px">
    </div>
  `;
  const foot = `
    <button class="btn plain" data-back>返回</button>
    <button class="btn primary" id="pfSave">保存接入</button>
  `;

  const { mask, close } = openModal({ title: '添加模型接入', body, foot });

  const presetSel = mask.querySelector('#pfPreset');
  const nameInput = mask.querySelector('#pfName');
  const baseInput = mask.querySelector('#pfBase');

  presetSel.addEventListener('change', () => {
    const opt = presetSel.selectedOptions[0];
    baseInput.value = opt.dataset.base || '';
    if (!nameInput.value) nameInput.value = opt.textContent;
  });
  presetSel.dispatchEvent(new Event('change'));

  mask.querySelector('#pfFetch').addEventListener('click', async () => {
    const baseUrl = baseInput.value.trim();
    const apiKey = mask.querySelector('#pfKey').value.trim();
    if (!baseUrl) return toast('先填接口地址');
    const btn = mask.querySelector('#pfFetch');
    btn.textContent = '读取中…';
    try {
      const r = await fetch('/api/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl, apiKey })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error + (j.detail ? '\n' + j.detail : ''));
      const sel = mask.querySelector('#pfModel');
      if (!j.models.length) {
        sel.innerHTML = '<option value="">（没返回模型，手填吧）</option>';
      } else {
        sel.innerHTML = j.models.map((m) => `<option>${esc(m)}</option>`).join('');
      }
      toast('拿到 ' + j.models.length + ' 个模型');
    } catch (e) {
      toast(e.message, 4200);
    } finally {
      btn.textContent = '读取可用模型';
    }
  });

  mask.querySelector('[data-back]').addEventListener('click', () => { close(); });

  mask.querySelector('#pfSave').addEventListener('click', () => {
    const name = nameInput.value.trim() || '未命名接入';
    const baseUrl = baseInput.value.trim();
    const apiKey = mask.querySelector('#pfKey').value.trim();
    const model = mask.querySelector('#pfModelManual').value.trim() || mask.querySelector('#pfModel').value;

    if (!baseUrl) return toast('接口地址不能空');
    if (!model) return toast('选一个模型，或手填模型名');

    const p = {
      id: uid('p'),
      name,
      baseUrl,
      apiKey,
      model,
      models: mask.querySelector('#pfModel').value ? [mask.querySelector('#pfModel').value] : [model]
    };
    S.providers.push(p);
    if (!S.activeProviderId) S.activeProviderId = p.id;
    saveState();
    close();
    if (typeof onDone === 'function') onDone();
    renderAll();
    toast('接入已保存');
  });
}

/* ============================================================
   10. 群公告 / 设置
============================================================ */

function openNoticeModal() {
  const body = `
    <div class="field">
      <label>群公告（每个智能体说话前都会读到它）</label>
      <textarea class="input-box" id="ntText" rows="18" style="font-size:12.5px">${esc(S.notice)}</textarea>
      <div class="hint">改这里等于改全群的规矩。三条铁律和消息格式建议保留。</div>
    </div>`;
  const foot = `
    <button class="btn plain" data-reset>恢复默认</button>
    <button class="btn primary" id="ntSave">保存</button>`;
  const { mask, close } = openModal({ title: '群公告', body, foot, wide: true });

  mask.querySelector('[data-reset]').addEventListener('click', () => {
    mask.querySelector('#ntText').value = DEFAULT_NOTICE;
  });
  mask.querySelector('#ntSave').addEventListener('click', () => {
    S.notice = mask.querySelector('#ntText').value;
    saveState();
    close();
    toast('群公告已更新');
  });
}

function openSettingsModal() {
  const body = `
    <div class="field">
      <label>群名</label>
      <input class="input-box" id="stName" value="${esc(S.groupName)}">
    </div>
    <div class="field">
      <label>自动接力</label>
      <div class="hint">开启后，智能体回复里 @ 了谁，谁就接着说话。可能一次触发好几个，最多 6 轮。觉得乱就关掉，改成手动 @。</div>
    </div>
    <div class="field">
      <label>数据</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn plain tiny" id="stExport">导出全部数据</button>
        <button class="btn plain tiny" id="stExportMd">导出对话记录</button>
        <button class="btn plain tiny" id="stImport">导入数据</button>
        <button class="btn danger tiny" id="stClear">清空所有消息</button>
      </div>
      <div class="hint">数据存在这台设备的浏览器里。换设备前先导出，到新设备再导入。</div>
      <input type="file" id="stFile" accept=".json" style="display:none">
    </div>
    <div class="field">
      <label>当前规模</label>
      <div class="hint">${S.agents.length} 个智能体 · ${S.messages.length} 条消息 · ${Object.keys(S.tasks).length} 个任务</div>
    </div>`;

  const { mask, close } = openModal({ title: '设置', body, foot: '<button class="btn primary" data-ok>完成</button>' });

  mask.querySelector('[data-ok]').addEventListener('click', () => {
    S.groupName = mask.querySelector('#stName').value.trim() || '工作群';
    saveState();
    close();
    renderAll();
  });

  mask.querySelector('#stExport').addEventListener('click', () => {
    download('群聊数据-' + dateTag() + '.json', JSON.stringify(S, null, 2), 'application/json');
  });

  mask.querySelector('#stExportMd').addEventListener('click', () => {
    const lines = ['# ' + S.groupName, '', '导出时间：' + new Date().toLocaleString(), '', '---', ''];
    for (const m of S.messages) {
      lines.push(`**${m.name}**（${m.role || ''}） ${timeStr(m.ts)}`);
      lines.push('');
      lines.push(m.text);
      lines.push('');
    }
    lines.push('---', '', '## 任务台账', '');
    for (const t of Object.values(S.tasks)) {
      lines.push(`- ${t.id} · ${t.status} · ${t.title || ''} · ${t.owner || ''}`);
    }
    download('群聊记录-' + dateTag() + '.md', lines.join('\n'), 'text/markdown');
  });

  mask.querySelector('#stImport').addEventListener('click', () => {
    mask.querySelector('#stFile').click();
  });

  mask.querySelector('#stFile').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        if (!obj.agents || !obj.messages) throw new Error('文件格式不对');
        if (!confirm('导入会覆盖当前所有数据，继续？')) return;
        S = Object.assign(defaultState(), obj);
        saveState();
        close();
        renderAll();
        toast('导入成功');
      } catch (err) {
        toast('导入失败：' + err.message);
      }
    };
    reader.readAsText(f);
  });

  mask.querySelector('#stClear').addEventListener('click', () => {
    if (!confirm('清空所有消息和任务看板？智能体和接入配置会保留。')) return;
    S.messages = [];
    S.tasks = {};
    saveState();
    close();
    renderAll();
    toast('已清空');
  });
}

function dateTag() {
  const d = new Date();
  return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}

function download(filename, content, mime) {
  const blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

/* ============================================================
   11. 初始化
============================================================ */

function seedAgents() {
  if (S.seeded || S.agents.length > 0) return;
  S.agents = ROLE_PRESETS.map((p, i) => ({
    id: uid('a'),
    name: p.name,
    role: p.role,
    emoji: p.emoji,
    color: COLORS[i % COLORS.length],
    persona: p.persona,
    providerId: '',
    model: ''
  }));
  S.seeded = true;
  saveState();
}

function autoGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 160) + 'px';
}

function bindEvents() {
  const input = document.getElementById('input');

  document.getElementById('btnSend').addEventListener('click', () => sendText(input.value));

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendText(input.value);
    }
  });
  input.addEventListener('input', () => autoGrow(input));

  document.getElementById('btnStop').addEventListener('click', () => {
    stopFlag = true;
    currentQueue = [];
    if (abortCtrl) abortCtrl.abort();
  });

  document.getElementById('btnMention').addEventListener('click', () => {
    const bar = document.getElementById('mentionBar');
    bar._open = !bar._open;
    renderMentionBar();
  });

  document.getElementById('autoRelay').addEventListener('change', (e) => {
    S.autoRelay = e.target.checked;
    e.target.parentElement.classList.toggle('on', S.autoRelay);
    saveState();
  });

  document.getElementById('btnAddAgent').addEventListener('click', () => openAgentModal(null));
  document.getElementById('btnProviders').addEventListener('click', openProviderModal);
  document.getElementById('btnNotice').addEventListener('click', openNoticeModal);
  document.getElementById('btnSettings').addEventListener('click', openSettingsModal);

  document.getElementById('btnBoard').addEventListener('click', () => {
    document.getElementById('board').classList.toggle('open');
  });
  document.getElementById('btnSidebar').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  document.getElementById('btnClearTasks').addEventListener('click', () => {
    if (!confirm('清空任务看板？（消息记录不受影响）')) return;
    S.tasks = {};
    saveState();
    renderBoard();
  });

  document.getElementById('groupName').addEventListener('click', () => {
    const v = prompt('群名', S.groupName);
    if (v && v.trim()) {
      S.groupName = v.trim();
      saveState();
      renderTop();
    }
  });
}

function boot() {
  S = loadState();
  seedAgents();
  bindEvents();
  renderAll();

  if (!S.providers.length) {
    setTimeout(() => { openProviderModal(); }, 300);
  }
}

document.addEventListener('DOMContentLoaded', boot);
