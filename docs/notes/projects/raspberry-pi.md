---
title: "树莓派 4B 安装 Node.js 与 Pi Coding Agent"
date: 2026-12-16
description: 在 64 位树莓派 4B 上安装 Node.js 22 LTS，并部署轻量终端编码代理 Pi Coding Agent 的完整操作流程
tags:
  - 树莓派
  - Node.js
  - Pi Coding Agent
  - 部署
---

# 树莓派 4B 安装 Node.js 与 Pi Coding Agent 操作文档

> 适用设备：树莓派 4B。
> 系统前提：64 位 Raspberry Pi OS。
> 目标：安装 Node.js 22 LTS，并部署轻量终端编码代理 Pi Coding Agent（`@earendil-works/pi-coding-agent`）。
> 安装前确认：系统必须是 64 位

---

## 一、安装 Node.js 22 LTS

### 1. 更新系统并安装基础依赖

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential
```

`build-essential` 用于保证后续部分需要本地编译的 npm 包能正常安装。

### 2. 添加 NodeSource 源并安装 Node.js 22

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

如果希望跟随最新 LTS，也可以把 `setup_22.x` 换成 `setup_lts.x`。
考虑到 Pi Agent 的兼容性，**Node 22 LTS 是稳妥选择**。

### 3. 验证安装

```bash
node --version
npm --version
node -p "process.arch"
```

预期结果：

- `node --version` 输出 `v22.x.x`
- `npm --version` 正常输出版本号
- `node -p "process.arch"` 输出 `arm64`

### 4. 备选方案：手动安装 ARM64 预编译二进制

如果不想引入 NodeSource APT 源，或需要精确指定版本，可从 Node.js 官网下载 **Linux ARM64 预编译包**：

1. 在 `nodejs.org/dist` 找到对应的 `linux-arm64.tar.xz` 文件。
2. 下载并解压到 `/usr/local/` 或自定义路径。
3. 将 `bin` 目录加入 `PATH`。

这种方式不涉及源码编译，解压即用，但后续更新需要手动重复操作。

---

## 二、安装 Pi Coding Agent

### 1. 确认 Node.js 版本满足要求

Pi 要求 **Node.js 22.19 或更新版本**。先检查：

```bash
node --version
```

如果低于 `v22.19.0`，请先升级 Node.js 22.x。

### 2. 确认要安装的包

npm 生态中存在多个与“pi”相关的包，建议以官方包为准：

```text
@earendil-works/pi-coding-agent
```

其他如 `@vaayne/pi-coding-agent`、`@dannote/pi-agent` 多为 fork 或变体，核心功能相近，但官方包的扩展和社区支持更稳定。

### 3. 推荐安装方式一：一键脚本

```bash
curl -fsSL https://pi.dev/install.sh | sh
```

安装完成后，在终端输入：

```bash
pi
```

即可启动。

### 4. 推荐安装方式二：npm 全局安装

如果希望用 npm 统一管理，或一键脚本网络不畅：

```bash
npm install -g --ignore-scripts @earendil-works/pi-coding-agent
```

`--ignore-scripts` 是官方文档推荐的默认形式，用于关闭依赖包的生命周期脚本，降低供应链攻击风险。

安装后验证：

```bash
pi --version
```

### 5. 备选方式：ARM64 独立二进制

Pi 官方也为 Linux ARM64 提供预编译独立二进制文件 `pi-linux-arm64.tar.gz`，可从 GitHub Releases 或官方分发页面下载。解压后直接运行 `./pi`，不依赖 Node.js 运行时。

对于树莓派 4B 4G，**优先推荐一键脚本或 npm 安装**，因为后续扩展和包管理依赖 Node 生态；独立二进制更适合“只想跑一个极简 Pi、不打算深度扩展”的场景。

---

## 三、首次配置：登录模型提供商

Pi 本身不内置模型，需要配置 AI 提供商 API 密钥。

启动 Pi：

```bash
pi
```

在交互界面输入：

```text
/login
```

按提示选择“使用 API 密钥”，粘贴密钥。Pi 会将其保存到：

```text
~/.pi/agent/auth.json
```

后续无需重复设置。Pi 支持 DeepSeek、OpenAI、Anthropic、Google、Groq、OpenRouter、Ollama 等多家提供商，可在会话中用 `/model` 切换。

---

## 四、树莓派 4B 4G 资源优化建议

### 1. 限制 Node.js 堆内存

建议在启动 Pi 或运行 Node 应用时显式限制 V8 堆上限：

```bash
export NODE_OPTIONS="--max-old-space-size=512"
```

512MB 对大多数轻量 Agent 网关/编排层通常足够，同时为系统和其他服务留出余量。可根据实际占用在 `384` 到 `768` 之间调整。

### 2. 保持 Pi 扩展精简

Pi 默认只加载最少扩展。建议不要一开始就安装大量第三方扩展或 skills，保持 `~/.pi/agent/` 目录干净，按需添加。

### 3. 可选：Docker 资源限制

如果后续把 Pi 放在 Docker 中运行，可用：

```bash
--memory 1536m --cpus 1
```

为容器设置硬上限。但 Pi 的终端交互模式通常直接运行在宿主机上即可，容器化并非必需。

---

## 五、安全提醒

Pi 的设计哲学是“没有沙箱、没有权限弹窗”，默认信任你让它执行的任务。因此需要自行把关 API 密钥和文件访问范围：

- 不要在 Pi 的工作目录中放置敏感文件，如 SSH 私钥、密码本。
- API 密钥保存到 `~/.pi/agent/auth.json` 后，确保权限为 `600`：

```bash
chmod 600 ~/.pi/agent/auth.json
```

---

## 七、最终检查清单

| 检查项 | 命令/操作 | 预期 |
|---|---|---|
| 系统架构 | `getconf LONG_BIT` | `64` |
| Node 版本 | `node --version` | `v22.19.0` 或更高 |
| Node 架构 | `node -p "process.arch"` | `arm64` |
| npm 版本 | `npm --version` | 正常输出版本 |
| Pi 安装 | `pi --version` | 正常输出版本 |
| 模型登录 | `pi` 后执行 `/login` | API 密钥保存成功 |
| 内存限制 | `export NODE_OPTIONS="--max-old-space-size=512"` | 生效 |
| 密钥权限 | `chmod 600 ~/.pi/agent/auth.json` | 仅当前用户可读写 |

---

## 七、总结

树莓派 4B 上的推荐路径为：

**64 位系统 → NodeSource 安装 Node.js 22 LTS → 确认 Node 版本达到 22.19+ → 使用一键脚本或 npm 全局安装 Pi Coding Agent → `/login` 配置 API 密钥 → 设置 `NODE_OPTIONS` 限制堆内存 → 保持扩展精简并保护 `auth.json` 权限。**

按此流程，Pi 可以作为轻量终端编码助手在树莓派 4B 上稳定运行。
