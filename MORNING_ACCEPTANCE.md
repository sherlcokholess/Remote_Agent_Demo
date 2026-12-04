# Remote Agent 手机控制台 — 早间验收指南

生成时间：2026-12-04 凌晨  
项目路径：`/home/gao/remote_agent_demo/Remote_Agent_Demo`

## 1. 服务状态（已部署，持续运行）

| 项 | 值 |
|---|---|
| 网关地址（局域网） | `http://192.168.3.10:8765` |
| 网关地址（Tailscale） | `http://100.99.151.52:8765` |
| 登录 PIN | `8888` |
| 服务 | Docker `opencode-gateway`（restart unless-stopped）+ systemd `opencode-serve` |

浏览器/PWA 直接打开上述任一地址即可（建议添加到主屏幕，全屏独立窗口）。

## 2. 安卓备用机 APK（已构建）

- 文件：`dist-apk/remote-agent-debug.apk`（约 37KB，debug 签名）
- 包名：`com.remoteagent.demo`
- 功能：WebView 壳加载网关；顶部可改地址（默认 `http://192.168.3.10:8765`）；返回键回退页面，双击退出
- 安装：
  1. 将 APK 拷到安卓手机
  2. 允许「安装未知应用」
  3. 安装后打开，确认地址栏指向网关，点「打开」
  4. 输入 PIN `8888`
- 重建：`bash android/build-apk.sh`

## 3. 鸿蒙手机（HarmonyOS 7.0 = NEXT，不能装 APK）

### 方案 A：浏览器/PWA（最快，推荐先试）
1. 手机浏览器打开 `http://192.168.3.10:8765`（同 Wi-Fi）或 `http://100.99.151.52:8765`
2. 登录 PIN `8888`
3. 浏览器菜单 →「添加到主屏幕」→ 独立全屏窗口

### 方案 B：Tailscale 组网（跨楼层/不在同一 Wi-Fi 时）
1. 应用市场搜索安装 **MeshArc**（Tailscale 客户端，首选）
2. 登录同一 tailnet 账号
3. 浏览器访问 `http://100.99.151.52:8765`
- 备选：HarmoTail / TailMesh（需侧载 .hap，见下）

### 方案 C：原生 WebView 壳（.hap，已构建）
- 工程：`harmonyos/`（ArkTS 全屏 Web，可改地址、刷新、返回）
- 构建：`bash harmonyos/build-hap.sh`（CLT 26.0.0 + API 26 SDK，`sdk.dir` 已配）
- 产物：`dist-hap/entry-default-unsigned.hap`（约 121KB，**未签名**）
- 安装：hdc 或 小白调试助手侧载（未签名，用调试助手自动签名）

## 4. 鸿蒙工具链（已就绪）

- Command Line Tools **26.0.0.461**：`/home/gao/tools/harmonyos/unzipped-26/command-line-tools`
- SDK：`sdk/26.0.0`（ets/js/native 等组件已符号链接）
- 构建脚本自动设置 `OHOS_BASE_SDK_HOME`、JDK 21、ohpm

## 5. 功能验收清单

- [ ] 手机打开网关，PIN 登录成功
- [ ] 会话列表加载，新建会话
- [ ] 发送消息，流式回复（思考过程默认隐藏）
- [ ] 权限请求弹窗 → 允许/拒绝生效
- [ ] 任务页面（Todos）显示
- [ ] 终端页可连接 PTY 执行命令
- [ ] 断网重连后状态自动恢复
- [ ] 安卓 APK 安装后打开即达网关
- [ ] 鸿蒙：PWA 可用（方案 A）；有条件再装 MeshArc 走 Tailscale
- [x] 聊天页工具输出默认折叠（单行，点击展开，截断 4000 字）
- [x] 网关三端可达（127.0.0.1 / 192.168.3.10 / 100.99.151.52 均 HTTP 200）
- [x] 鸿蒙 .hap 构建成功（`dist-hap/entry-default-unsigned.hap`，未签名）

## 6. 常用命令

```bash
# 网关日志
docker logs -f opencode-gateway

# 重启网关
docker restart opencode-gateway

# 前端重建（改 web/ 后）
export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh"
cd web && npm run build

# 安卓 APK
bash android/build-apk.sh

# 鸿蒙 HAP
bash harmonyos/build-hap.sh
```
