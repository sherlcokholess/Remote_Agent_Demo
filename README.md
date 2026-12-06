# OpenCode 手机控制台

用手机（浏览器/PWA）控制本机 [opencode](https://opencode.ai) agent：对话指挥、审批改动、查看状态、远程终端。支持**局域网**与 **Tailscale** 两种访问方式。

## 架构

```
手机浏览器 (http://192.168.3.10:8765 或 http://100.99.151.52:8765)
        │  HTTP + WebSocket（Token 认证）
        ▼
FastAPI 网关 (Docker, :8765)
  ├─ 托管 PWA 静态文件
  ├─ PIN 配对签发 token
  ├─ REST 反向代理 → opencode
  ├─ WS /api/events   （opencode SSE → 手机实时推送）
  └─ WS /api/pty/{id} （终端双向代理）
        │ 127.0.0.1:4096
        ▼
opencode serve (systemd user 服务, 仅本机监听)
```

## 快速开始

### 前置条件

- 本机已安装 opencode（已配置好模型）
- Docker、nvm + Node 22（`ops/setup.sh` 会处理 Node 依赖安装）

### 一键部署

```bash
./ops/setup.sh
```

该脚本会：

1. 安装并启用 `opencode-serve` systemd 用户服务（开机自启）
2. 构建前端 PWA（`web/dist`）
3. 启动网关 Docker 容器（开机自启 `restart: unless-stopped`）

### 手机访问

**方式一：局域网**
1. 手机与电脑连同一 WiFi
2. 浏览器打开 `http://192.168.3.10:8765`

**方式二：Tailscale（跨网络）**
1. 手机安装 Tailscale 客户端并登录同一 tailnet
2. 浏览器打开 `http://100.99.151.52:8765`

**通用**
3. 输入 PIN 完成配对（默认 **8888**）
4. 浏览器菜单 →「添加到主屏幕」→ 全屏 PWA 体验

### 修改 PIN

```bash
cd server
GATEWAY_PIN=你的新PIN docker compose up -d
```

## 功能

| Tab | 说明 |
|-----|------|
| 对话 | 会话列表/新建、流式回复、todos、中断执行 |
| 审批 | 权限请求批准/拒绝、会话 diff、按消息 diff |
| 状态 | agent 状态、todos、git 改动、文件树、文件搜索 |
| 终端 | 多 PTY 终端（xterm.js），手机上直接跑命令 |

## 开发

```bash
# 终端 1：网关
cd server && docker compose up

# 终端 2：前端热更新（代理到 :8765）
cd web && npm run dev
# 手机访问 http://192.168.3.10:5173
```

## 服务管理

```bash
# opencode serve
systemctl --user status opencode-serve
systemctl --user restart opencode-serve

# 网关
cd server && docker compose logs -f
cd server && docker compose restart
```

## 安全说明

- opencode 仅监听 `127.0.0.1`，不直接暴露网络
- 网关所有 `/api/*`（除配对）需要 `Bearer token`
- 配对接口有速率限制（10 次/分钟/IP）
- token 为 HMAC 签名，30 天有效；换 PIN 并重启网关后旧 secret 仍在——如需作废所有 token：`rm server/data/secret.key && docker compose restart`
- 仅设计为局域网 / Tailscale 内网使用，请勿将网关端口映射到公网

## 目录结构

```
├── ops/          # systemd 单元 + 一键安装脚本
├── server/       # FastAPI 网关（Docker）
└── web/          # React PWA（Vite + xterm.js）
```
