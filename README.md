# 智能体群聊工作台

把不同的大模型拉进同一个群聊，各自扮演岗位角色协作完成任务。你当老板，只发目标和验收。

> A group-chat workspace where multiple LLM agents work together with their own roles. You set goals, they split the work, you approve.

**在线体验**：https://agent-group-chat-39107.app.workbuddy.host/?sharecode=EL6UQEVZ7Q

![界面演示](docs/screenshot.png)

## 这是什么

普通的 AI 对话是"一个助手回答一个问题"。这里换了个思路：**一个有岗位分工的群**。

群里有老板（你）和若干个智能体，每个智能体有名字、岗位、人设，并且**可以指定用不同家的模型**。你发一条目标，它们会：

- 按岗位接活（PM 拆任务、调研查资料、策划出方案、执行做成品、质检挑错、记录归档）
- 互相 `@` 交接，支持自动接力
- 把任务编号和状态推进到右侧看板

你不需要写提示词工程，规则是内建的：任务卡自包含、质检不能由产出者本人担任、冲突三级升级。

## 特性

| 特性 | 说明 |
|---|---|
| **多模型混用** | 每个成员单独选模型，GPT / Claude / Gemini / DeepSeek / 通义 / Kimi / OpenRouter / 本地 Ollama 都能接 |
| **自动接力** | 回复里 `@` 了谁，谁就接着说。限 6 轮、同一人最多 2 次，防止无限刷屏 |
| **任务看板自动生成** | 从 `【任务】T-001`、`【交付】`、`【审阅】` 这类消息里自动解析状态，不用手动维护 |
| **零第三方依赖** | 只用 Node 内置模块，`node server.js` 就能跑，没有构建步骤 |
| **数据在本地** | 对话和配置存在浏览器 localStorage，服务端不落库 |

## 快速开始

需要 Node.js 18+（推荐 22）。

```bash
git clone https://github.com/c40661803-create/agent-group-chat.git
cd agent-group-chat
node server.js
```

打开 http://localhost:3000

第一次打开会自动弹出「模型接入」窗口，选一家、填密钥、读取模型列表即可。

## 接入模型

支持任何 **OpenAI 兼容格式** 的接口，内置了 9 家预设：

| 服务商 | 接口地址 |
|---|---|
| DeepSeek | `https://api.deepseek.com/v1` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| Kimi（月之暗面） | `https://api.moonshot.cn/v1` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` |
| 硅基流动 | `https://api.siliconflow.cn/v1` |
| 豆包（火山方舟） | `https://ark.cn-beijing.volces.com/api/v3` |
| OpenRouter | `https://openrouter.ai/api/v1` |
| 本地 Ollama | `http://localhost:11434/v1` |

填完密钥点「读取可用模型」，会调用该服务的 `/models` 接口自动拉取模型列表——**不硬编码模型名**，避免服务商更新后失效。

### 关于密钥安全

密钥只保存在**你自己浏览器的 localStorage** 里，每次请求经本地服务转发给模型服务，服务端不写日志、不落盘。

这意味着：

- 换设备需要重新填一次（或用「导出数据 / 导入数据」迁移）
- 如果你把这个应用部署到公网给别人用，每个人的密钥存在各自浏览器，互不影响

## 目录结构

```
agent-group-chat/
├── server.js           # HTTP 服务：静态托管 + /api/chat 代理 + /api/models
├── package.json
├── LICENSE
├── public/
│   ├── index.html      # 单页结构
│   ├── style.css       # 深色主题 + 响应式
│   └── app.js          # 全部逻辑：状态、渲染、接力、看板解析
└── docs/
    └── screenshot.png
```

`server.js` 只做两件事：托管 `public/`，以及把前端请求转发给模型接口（解决浏览器跨域 + 隐藏密钥）。流式响应原样透传。

## 为什么不用框架

前端是原生 JS，没有构建步骤。原因是这个工具的交互复杂度不高（列表、消息流、几个弹窗），引入 React/Vite 只会让部署多一层依赖。克隆下来直接 `node server.js` 就能跑。

## 部署

任何能跑 Node 的地方都行，只要它监听 `process.env.PORT`：

```bash
PORT=8080 node server.js
```

已支持绑定 `0.0.0.0`，可以直接放容器或反向代理后面。

## 已知限制

- 单机单用户设计。没有账号体系，多人协作需要自己加。
- 数据存在浏览器，清理缓存会丢。设置里有导出/导入兜底。
- 自动接力是串行的，一轮完整接力（6 次调用）可能耗时较久。
- 上下文每次只带最近 40 条消息，超长会话会丢早期细节。

## 许可

[MIT](LICENSE) © 2026 PlayLab
