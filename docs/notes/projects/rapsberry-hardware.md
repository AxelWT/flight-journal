---
title: "一台树莓派，四件作品：从语音对话到 AI 硬件工具箱"
date: 2026-12-16
description: 围绕同一台 Raspberry Pi 4B 的四个项目汇总：离线语音助手 voice-pi、云端多模态 xiaoyun、HDMI 小屏安装包 pi4-hdmi-lcd、MCP 硬件服务器 rpi-mcp，附 MQTT 主从架构设计
tags:
  - 树莓派
  - AI 硬件
  - 语音助手
  - MCP
  - GPIO
---

# 一台树莓派，四件作品：从语音对话到 AI 硬件工具箱

> 本文汇总了围绕同一台 Raspberry Pi 4B 做的四个项目：
>
> 1. **voice-pi** —— 本地离线语音助手（ASR → pi agent → TTS）
> 2. **xiaoyun** —— 接入阿里云百炼多模态交互套件（端侧唤醒 + 云端对话 + 拍照问答）
> 3. **pi4-hdmi-lcd** —— 给 Pi 4B 装 3.5 寸 HDMI 小屏的一键安装包
> 4. **rpi-mcp** —— 把树莓派变成 AI 可直接调用的 MCP 硬件服务器
>
> 外加一份尚未落地的 **MQTT 主从架构设计**。
>
> 每章都按“背景 → 设计思路 → 踩过的问题 → 解决方案 → 可复用的结论”来组织，
> 所有数据来自实机测量与原始项目文档。

---

## 第 0 章 引言：四块拼图与一条主线

起点很普通：一块 Raspberry Pi 4B、一个 USB 麦克风、一块 3.5 寸 HDMI 小屏、一个 CSI 摄像头。

然后问题一个个冒出来：

- 能不能让它**听见我说话、替我干活、再用语音回答**？—— 于是有了 `voice-pi`。
- 本地大模型太弱、音色太少，能不能**接上云端的一站式语音大模型，还能看图**？—— 于是有了 `xiaoyun`。
- 接上小屏一片漆黑，折腾半天才发现是**线坏了**，能不能把这次排查固化成一个**装好即用的工具包**？—— 于是有了 `pi4-hdmi-lcd`。
- AI 能聊天了，但让它“把 17 号引脚拉高”还得我手动敲命令，能不能**让 AI 直接动手，又不给它失控的权限**？—— 于是有了 `rpi-mcp`。

| 项目 | 一句话定位 | 项目地址 | 联网 | AI 参与方式 | 产物形态 | 状态 |
|---|---|---|---|---|---|---|
| voice-pi | 全离线语音对话闭环 | **https://github.com/AxelWT/voice-pi** | 仅 LLM 需要 | pi agent 作大脑（RPC 长驻） | Python 应用 + systemd | ✅ 已验证 |
| xiaoyun | 端侧唤醒 + 云端多模态 | —（本地项目，暂无公开仓库） | 会话时联网 | 云端 ASR + LLM + TTS | Python 应用 + CLI | ✅ 已验证 |
| pi4-hdmi-lcd | HDMI 小屏安装/验收/回滚 | —（本地项目，暂无公开仓库） | 否 | 无 | 安装脚本 + 库 + 文档 | ✅ 实机验证 |
| rpi-mcp | 树莓派 MCP 硬件服务器 | **https://github.com/AxelWT/rpi-mcp** | 局域网 | LLM 是客户端，调用固定工具 | Python 包 + systemd + HTTP | ✅ 0.2.0 |
| MQTT 方案 | 多板/多设备消息总线 | —（仅设计文档） | 局域网 | hub 管确定性、LLM 管语义 | 设计文档（v1/v2） | ⬜ 未落地 |

这五件事拼起来，是一条完整的边缘 AI 能力链：**会说（voice-pi）→ 会看会聊（xiaoyun）→ 能显示（pi4-hdmi-lcd）→ 能执行（rpi-mcp）**，而 MQTT 方案是设想中的“神经系统”，负责把它们连起来。

贯穿全篇的主线只有几句话：

- 本地优先，云端兜底；
- 确定性逻辑交给程序，语义理解才交给大模型；
- 给 AI 一份**能力菜单**，而不是一个 shell；
- 先测量，再优化；
- 先把“可见性”做好（doctor / verify / 自检日志），比堆功能更重要。

---

## 第 1 章 共同底座：这台 Pi 与环境基线

### 1.1 硬件与系统基线

四个项目都跑在同一台机器上：

| 项目 | 值 |
|---|---|
| 硬件 | Raspberry Pi 4 Model B Rev 1.5，4GB |
| 内存 / 存储 | 3.7 GiB 可用 / 29 GB microSD |
| 系统 | Debian 13 (trixie) aarch64，内核 6.18.65+rpt-rpi-v8 |
| Python | 3.13.5 |
| 网络 | wlan0 `192.168.1.11/24`（eth0 未接） |
| GPIO | `/dev/gpiochip0` = `pinctrl-bcm2711`，58 lines，line 编号 == BCM 编号 |
| 音频 | card0 = 3.5mm 耳机孔（纯输出）；USB 麦克风 Timesintelli `plughw:CARD=Device,DEV=0` |
| 摄像头 | OV5647（官方 v1 排线），`/dev/video0` |

### 1.2 四个反复咬人的系统级限制

这四条是后面每个项目都会撞上的“环境税”，提前理解能省掉大量时间：

1. **PEP 668：系统 pip 不能装包**
   Debian 13 系统 Python 被标记为 externally-managed，`pip install` 直接报错。
   于是每个项目自带 venv：ASR 用 `~/asr/sherpa-venv`，TTS 用 `~/piper-venv`，
   xiaoyun 用 `~/xiaoyun/.venv`。两个 venv **绝不混用**——它们依赖的 onnxruntime、
   g2pW、transformers 版本各不相同。顺带一个坑：rpi-mcp 的 venv 必须
   `--system-site-packages`，否则继承不到系统装的 `lgpio`。

2. **HuggingFace 直连不通**
   Sherpa-onnx 和 Piper 的模型都托管在 HuggingFace，直连不可达但 `hf-mirror.com`
   可达，下载脚本统一走镜像。

3. **3.5mm 耳机孔是纯输出**
   `arecord -l` 里原本空无一物，做 ASR 必须外接 USB 麦克风；而且这个 USB 麦只支持
   `16 kHz / 2 声道 / S16_LE`，必须用 `plughw` 让 ALSA 自动把双声道转单声道。

4. **ALSA 设备号会漂移**
   USB 麦克风曾在 card 3，重启后重新枚举成了 card 1。所以
   `~/.asoundrc` 一律用**卡名**而不是卡号路由：

   ```
   pcm.!default {
       type asym
       playback.pcm "plughw:0,0"       # 耳机孔
       capture.pcm  "plughw:Device,0"  # USB 麦克风，按卡名
   }
   ```

   这一条同样的思路后来也出现在 xiaoyun 的 `MIC_DEV` 配置里。

另外，两台 Pi 之间用 `ssh-keygen -t ed25519` + `ssh-copy-id` 配好免密登录——
这是后面 rpi-mcp 要让“另一台机器上的 pi”访问 GPIO 服务器的伏笔。

### 1.3 本章可复用结论

- 每个子系统一个 venv，不要为了省事共用。
- 引用硬件一律用**名字**（卡名、gpiochip label），不要用会漂移的序号。
- 先跑 `arecord -l` / `aplay -l` / `gpioinfo` 记录基线，再写代码。

---

## 第 2 章 项目一：voice-pi —— 听 → pi agent → 说

> 项目地址：https://github.com/AxelWT/voice-pi
> （`git clone https://github.com/AxelWT/voice-pi.git`，目录内提供 `install.sh` 一键安装）

### 2.1 背景与目标

目标一句话：**说话 → 语音识别 → 交给 pi agent 干活 → 回复经 Piper TTS 播报**。

几个硬性约束决定了后面所有设计：

- **全离线可运行**：ASR、TTS 都放在本地推理，只有 LLM 部分需要网络；
- **半双工**：听的时候不说、说的时候不听，从根上杜绝回声；
- **跨句记忆**：能说“接着刚才那个继续”；
- **不误触发**：不是“永远在听”，要有唤醒词门槛；
- **能真正干活**：不是固定问答，pi agent 可以调 bash 等工具；
- **响应要快**：最早一轮对话实测 32 秒，用户体感是“没反应”。

最终形态是一个七状态的主循环：

```
等唤醒词(KWS) → 播"在的" → 听一句指令(ASR) → 播"好的"∥pi 工作
   → 播报回复 → 回到听指令(连续对话) → 超时(--cmd-timeout)回睡眠
```

### 2.2 方案选型：每一步都有对比

**ASR：Vosk vs Sherpa-onnx**

| 维度 | Vosk | Sherpa-onnx |
|---|---|---|
| 中文准确率 | 轻量模型一般、**无标点** | Zipformer 明显更准、**带标点** |
| 模型大小 | 42MB（弱）～ 1.4GB | 14～70MB 即可实时 |
| 实时流式 | ✅ | ✅，且内置 VAD / 端点检测 / 唤醒词 |
| 生态一致性 | 独立生态 | 与 Piper 同为 onnx 离线体系 |
| 维护活跃度 | 较慢 | 非常活跃 |

结论：**Sherpa-onnx**。理由不只是准确率，更是它自带 VAD、端点检测、KWS，
后来唤醒词功能直接复用了同一条流水线。

**TTS：pip venv vs 官方二进制**

Piper 的 `piper-tts` PyPI 包提供 `cp39-abi3` 的 aarch64 wheel，Python 3.13 可直接用；
官方 GitHub 也有 `piper_linux_aarch64.tar.gz`。选了 **pip + venv**：安装简单、
能编程调用、便于做常驻 worker。模型托管在 HuggingFace，走 `hf-mirror.com`。

**pi agent 的四种程序化调用方式**

| 方案 | 调用方式 | 跨句记忆 | 复杂度 |
|---|---|---|---|
| A. Print 一次性 | 每句 `pi --print "文本"` | ❌ | ⭐ |
| B. RPC + Node 客户端 | 官方 `RpcClient` | ✅ | ⭐⭐ |
| **C. RPC + Python 客户端** | `pi --mode rpc` 长驻 + Python 读 JSONL | ✅ | ⭐⭐ |
| D. SDK 内嵌 | Node SDK | ✅ | ⭐⭐⭐ |

结论：**选 C**。既保留了跨句记忆，又和 ASR/TTS 统一在 Python 栈里。
pi 以 `--session-id voice` 长驻，同一会话上下文连续。
协议本身很简单：stdin 写 `{"id":"x","type":"prompt","message":"..."}`，
stdout 读事件，`agent_settled` 表示本次运行结束。

**唤醒词：KWS 模型，不是热词**

一个常见误解是把 `--hotwords` 当唤醒词。热词只是让 ASR **更倾向**识别某个词，
不会触发任何动作。真正的唤醒词需要专用的 KWS（Keyword Spotting）模型：

- 第一级 KWS 模型 `sherpa-onnx-kws-zipformer-wenetspeech-3.3M`：3.3M 参数、约 13MB，
  7×24 常驻，CPU 占用几乎可以忽略；
- 第二级主 ASR 模型（~70MB）：被唤醒后才真正去听指令。

唤醒词不用重新训练模型，加载时用 keywords 文件指定，格式是拼音声韵母加显示文本：

```
n ǐ h ǎo x iǎo p ài @你好小派
```

### 2.3 架构与关键设计

三个常驻组件，各自有各自的 venv：

| 组件 | 技术 | 模型 | 环境 |
|---|---|---|---|
| 唤醒词 KWS | sherpa-onnx KeywordSpotter | 3.3M zipformer（~13MB） | `~/asr/sherpa-venv` |
| ASR 识别 | sherpa-onnx 流式 Zipformer | 中文 int8 流式（~70MB） | `~/asr/sherpa-venv` |
| TTS 合成 | Piper + 常驻 worker | `zh_CN-huayan-medium`（63MB） | `~/piper-venv` |

关键设计按重要性排列：

1. **模型常驻内存**。KWS 和主 ASR 都在启动时各加载一次
   （实测 ASR 加载 12.2 秒、KWS 加载 2.5 秒），之后每轮直接复用。
   这一条是“能听见指令”的前提——早期版本每次听指令都新起子进程加载模型，
   等加载完用户早就说完了。

2. **半双工，真的关麦克风**。麦克风只在“等唤醒词”和“听指令”两个阶段打开，
   所有播报阶段完全关闭。不依赖事后丢弃回声，也就不需要复杂的 drain 逻辑。
   状态机如下：

   | 阶段 | 麦克风 | 动作 |
   |---|---|---|
   | 等唤醒词 | 🎙️ 开 | KWS 常驻监听“你好小派” |
   | 播报“在的” | 🔇 关 | 已唤醒提示 |
   | 听指令 | 🎙️ 开 | ASR 听一句，端点自动结束 |
   | 提示音 ∥ pi 工作 | 🔇 关 | “好的”与 RPC 请求**并发** |
   | 播报回复 | 🔇 关 | 清洗 + 限长后 TTS |
   | 超时睡眠 | — | `--cmd-timeout` 秒无指令回到等待唤醒 |

3. **连续对话**。唤醒一次后进入内层循环，可以连着说多条指令，直到超时才重新需要唤醒词。

4. **回复清洗 + 限长**。pi 的回复带 Markdown、表格、emoji，先清洗成可朗读纯文本，
   再硬性限制在 80 字以内。原因在 2.5 节：TTS 的“合成 + 播放”约 0.26 秒/字，
   长回复是最大的延迟来源。

5. **播报规则走用户消息附注，不走 system prompt**。`voice_instructions.md`
   的内容拼在用户消息后面传给 pi：

   ```python
   reply = client.prompt(text + VOICE_PROMPT_RULES)
   ```

   这条规则背后有一整个事故（见 2.4 问题 13），也是整个项目最有价值的教训。

6. **常驻 TTS worker**。`tts_worker.py` 用 `~/piper-venv/bin/python` 常驻，
   Piper 模型只加载一次，按句回传 WAV，父进程**边收边播**；固定短语
   （“在的”“好的，我来处理”）合成一次后存入 `~/.cache/voice-tts/`，
   之后直接 `aplay`；worker 挂了自动回退到 `~/.local/bin/speak`。

7. **文本清洗的兜底**。`text_clean.py` 会把 DSML 残留从首个标记处截断，
   清洗后为空时用兜底话术播报，避免把协议碎片念出去。

### 2.4 问题与解决方案

从十几条排查记录里挑出八条最有代表性的，每条都按“现象 → 根因 → 修法”来写。

**问题 1：USB 麦克风只支持 16kHz / 2 声道**

- 现象：`arecord -r 44100` 或 `-c 1` 报 `Channels count non available`。
- 根因：硬件只支持 `16000Hz / 2ch / S16_LE`。
- 修法：用 `plughw:Device,0` 让 ALSA 自动转换，采样率固定 16000。
  `hw:` 直接开会报错，`plughw:` 才是对的。

**问题 2：默认录音设备打不开**

- 现象：不带 `-D` 的 `arecord` 报 `audio open error`。
- 根因：ALSA 默认设备指向 card 0 耳机孔，而它不能录音。
- 修法：`~/.asoundrc` 用 asym 把 playback 和 capture 分别路由。

**问题 3：唤醒词“小派”检测不到**

- 现象：真人语音和 TTS 合成音都触发不了。
- 排查：用模型自带测试音频验证 KWS 本身正常；再对照测试多组词——
  “小派”（2 音节）❌、“小派小派”（4 音节）❌、“你好小派” ✅、“小爱同学” ✅。
- 根因：`pài` 是短促爆破音，孤立的 2 音节这个词识别不了。
- 修法：改成 4 音节的“你好小派”，真人实测稳定触发。
- 教训：KWS 是拼音建模，唤醒词要选音节清晰、至少 3~4 个音节的词。

**问题 4：每次听指令重新加载模型 11 秒 → 漏听指令**

- 根因：旧版每次新起 `asr_once.py` 子进程重载模型，加载完用户早说完了。
- 修法：主循环内模型常驻（见 2.3-1）。

**问题 5：识别结果重复输出两次**

- 根因：端点检测分支打印后 `return`，`finally` 又把流里剩余内容打印一遍，
  导致同一句话发给 pi 两次。
- 修法：端点检测后 `recognizer.reset(stream)` 清空流。

**问题 6：`Device or resource busy`**

- 根因：`plughw` 是独占设备，快速开关 arecord 存在竞态，而主循环失败后
  `continue` 死循环重试，疯狂刷错。
- 修法：`open_recorder()` 带延时重试（最多 30 次，间隔 0.2~0.3 秒），
  并在 listen 阶段用 `finally` 确保释放设备。

**问题 7 / 8：drain 回声清理方案的两连败**

- 问题 7：试图“常驻录音 + 播报后丢弃回声”，结果 `BufferedReader.peek()`
  在缓冲区为空时阻塞，麦克风又一直产生数据，`while peek()` 永远退不出来。
- 问题 8：改成按“播报总时长 + 0.3 秒”丢弃回声，但播报总时长里包含了 Piper
  的合成时间（这期间扬声器无声），于是**多丢了约 0.6 秒**，把用户刚开口的指令
  开头也丢了——短指令被截断（“现在几点”→“七点”）。
- 最终修法：放弃常驻录音和 drain，改回**真正的半双工**，播报期间关麦克风。
  从根源上不存在回声，也就不需要任何清理逻辑。

**问题 9 / 10：连续对话的两处逻辑错误**

- 问题 9：刷新后每轮都回到“等唤醒词”，第二条指令无反应 → 改连续对话内层循环。
- 问题 10：回复后 2~3 秒就报超时，而不是 `--cmd-timeout` 的 60 秒。
  根因是 ASR 端点检测 rule1：静音超过 2.4 秒就判句子结束，哪怕一个字都没识别到。
  修法：端点触发后**只有识别到非空文本才返回**，纯静音空端点忽略并 reset：

  ```python
  if recognizer.is_endpoint(stream):
      text = ... 
      recognizer.reset(stream)
      if text:
          return text
  ```

**问题 11：重启后录音设备打不开**

- 根因：`.asoundrc` 写死了 `plughw:3,0`，重启后 USB 麦重新枚举成 card 1。
- 修法：改用卡名 `plughw:Device,0`（即 1.2 节那条规则）。

**问题 13（全篇最重要）：`--append-system-prompt` 导致模型吐原始 DSML**

- 现象：为了自动缩短回复，用 `pi --append-system-prompt` 注入播报规则后，
  模型不再调工具，而是把工具调用标记当正文吐出来被 TTS 原样念：

  ```
  <｜｜DSML｜｜ invoke name="bash"><｜｜DSML｜｜ parameter ...>date "+%H点%M分"...
  ```

- 排查过程：
  1. 全新会话（`--no-session`）完全正常，**只有带历史的长会话**出问题；
  2. 对比两种会话重建出的消息列表，发现长会话里多了一条 `system` 消息
     （`addendum` 段），而且位于 `compactionSummary` **之后**——
     也就是 system 消息夹在了对话中间；
  3. 根因：`--append-system-prompt` 会往会话里追加一条 system 消息。
     deepseek 的 chat template 要求 system 在最前，中间夹一条就失效，
     模型退回输出原始 DSML 文本。而 pi 只认 API 的 `tool_calls` 字段，
     这些文本就被原样当回复返回；
  4. 也排除了其他假设：`toolsAdded` 两版一致；与 compaction 本身无关
     （压缩前的 213 条原始会话同样中招）；换 `deepseek-v4-pro` 不吐 DSML，
     但也不调工具，属于沉默失败。
- 验证（同一会话、`deepseek-flash`，各 3 次）：

  | 会话状态 | 查到时间 | DSML 泄漏 |
  |---|---|---|
  | 删掉中间的 system 消息 + 不加指令 | 3/3 | 0/3 |
  | 保留中间的 system 消息 | 0/3 | 2/3 |
  | 删掉后仍用 `--append-system-prompt` | 0/3 | 0/3（工具仍失效） |

- 修法：
  1. 播报规则改成**用户消息附注**（`VOICE_PROMPT_RULES`），不再追加 system 消息；
  2. 清理会话里已有的 `addendum` 条目（注意把它的子节点 `parentId` 重新接到
     其父节点上，否则会脱链丢失 compaction 摘要）；
  3. `text_clean.py` 增加 DSML 标记截断兜底。
- 教训：**不要随意改变会话的消息结构**。哪怕只是“追加一条 system 提示”，
  也可能在不报任何错的情况下破坏底层模型的协议解析。

### 2.5 时延工程：从 32 秒到 8 秒

这一节是 voice-pi 最有方法价值的部分：**先分节点测量，再谈优化**。

**第一步：各节点实测**

| 节点 | 实测值 | 结论 |
|---|---|---|
| pi agent（无工具“讲个笑话”） | 1.45 s | 不是瓶颈 |
| pi agent（带 bash“现在几点”） | 1.08 s | 不是瓶颈 |
| 取最终文本 `get_last_assistant_text` | < 0.01 s | 可忽略 |
| ASR 流式解码实时率 | 1.8~2.0x | 与说话并行，不构成串行延迟 |
| ASR 模型加载（仅启动一次） | 12.2 s | 常驻即可 |
| 端点判定静音 | 2.4 s（原） | 纯等待 |
| TTS 固定开销（huayan） | 2.6 s/次 | **真瓶颈** |
| TTS 固定开销（xiao_ya / chaowen） | 7.6 s/次 | 需加载 g2pW + bert |
| TTS 合成 + 播放 | ≈ 0.26 s/字（播放本身约 0.17 s/字） | 长文本是第二大来源 |

**第二步：优化前的时间账（默认参数，huayan，两提示音全开，回复约 77 字）**

| 阶段 | 耗时 |
|---|---|
| 播报“在的” | 3.3 s |
| 重开麦克风 | 0.4 s |
| 端点静音判定 | 2.4 s |
| 播报“好的，我来处理”（含 piper 加载 2.6 + 合成 0.7 + 播放 1.2） | 4.5 s |
| pi agent | 1.5 s |
| 播报回复（77 字：合成 7~9 + 播放 12~13） | 20.2 s |
| **合计（不含用户说话）** | **≈ 32 s** |

结论很清楚：真正干活的只有 1~3 秒，剩下二三十秒全是 **Piper 进程启动开销**
和 **播报长文本**。

**第三步：六项优化与收益**

| # | 改动 | 收益 |
|---|---|---|
| 1 | 播报规则改 prompt 附注（不走 `--append-system-prompt`） | 回复 77 → 26 字 |
| 2 | 播报文本硬上限 400 → 80 字（`REPLY_MAX_LEN`） | 兜底防长篇 |
| 3 | 端点静音 2.4 → 1.2 秒（`ENDPOINT_SILENCE`） | -1.2 s/轮 |
| 4 | “好的，我来处理”与 pi 请求**并发** | -1.5 s/轮 |
| 5 | 固定短语 WAV 缓存（“在的”“好的”） | 再播 0.00 s |
| 6 | 常驻 Piper worker（模型只加载一次，逐句流式回传） | **-8 ~ -23 s/轮** |

两个实现细节值得单独说：

- **并发提示音必须先 `join` 再播回复**，否则两段音频叠加：

  ```python
  ack = threading.Thread(target=speak, args=("好的，我来处理",), daemon=True)
  ack.start()                              # 提示音开始播
  reply = client.prompt(text + VOICE_PROMPT_RULES)   # 同时 pi 已在思考
  ack.join()                               # 等播完，避免叠音
  speak(clean(reply))
  ```

- **常驻 TTS worker 的两个 venv 不混**：父进程在 sherpa venv，worker 在 piper venv，
  用 JSON 行协议通信。`PiperVoice.synthesize()` 天然按句产出音频块，
  父进程收到一块就 `aplay` 一块，合成与播放重叠。启动后先合一个“啊”预热，
  把懒加载成本付掉（`xiao_ya` 首句 5.26 s → 预热后 0.67 s）。

**第四步：优化后的时间账**

| 阶段 | 优化后 | 原始 |
|---|---|---|
| 播报“在的”（缓存命中，纯播放） | 0.55 s | 3.75 s |
| 重开麦克风 | 0.4 s | 0.4 s |
| 端点静音判定 | 1.2 s | 2.4 s |
| 提示音 ∥ pi agent | 2.3 s | 6.0 s |
| 播报回复（合成 1.0 + 播放 3.0） | 4.0 s | 21 s |
| **合计** | **≈ 8.5 s** | **≈ 32 s（-73%）** |

“你停嘴 → 听到真正的答案”：**8.4 s → 3.5 s**。

**剩余耗时里几乎全是语音的物理时长**（播放 0.17 秒/字压不掉），可选的进一步优化：
去掉提示音（`--no-good`）可省 1.5 s、端点静音降到 0.9 s（有误切风险）、
用 RPC `abort` 支持“停/别说了”打断播报。

### 2.6 本章可复用结论

- **先测量再优化**：凭直觉优化容易去改 ASR 和 LLM，而真正瓶颈在 TTS 进程启动。
- **热路径里不要有“每次重新加载”**：模型、进程、缓存都常驻。
- **提示音与被调用方并发**，但播报不能叠加。
- **不要改动会话消息结构**；需要注入指令时用用户消息附注。
- **半双工比回声消除简单可靠得多**：能从物理上避免的问题，不要用软件去猜。
- 回复长度就是延迟：把“说短点”写进 prompt，同时设置硬性上限兜底。

---

## 第 3 章 项目二：xiaoyun —— 接入阿里云百炼多模态交互套件

> 代码位置：`~/docs/xiaoyun/`（本地项目，暂无公开仓库；`ARCHIVE.md` 记录了新机器还原步骤）
> 上游平台：阿里云百炼「多模态交互开发套件」——https://www.aliyun.com/product/bailian/multi-modal-app

### 3.1 背景与取舍

voice-pi 跑通后暴露出本地栈的天花板：

| 维度 | 本地栈 voice-pi | 云端 xiaoyun |
|---|---|---|
| 中文大模型能力 | deepseek-flash + 工具 | 百炼多模态大模型，带视觉 |
| 音色 | Piper 本地方案，可选少 | 云端多音色 |
| 多模态 | 无 | 拍照问答 |
| 延迟 | 首字约 3.5 s（优化后） | 首字 0.9~1.8 s |
| 成本 | 0（除 LLM） | 轻量组合 ≈ 2.3 元/千轮；待机 0 成本 |
| 依赖 | 本地模型，断网可用（LLM 除外） | 云端 WebSocket，断网不可用 |

结论不是二选一，而是分工：**待机唤醒留在本地（免费、能过滤误触发），
唤醒后的对话交给云端（能力、音质、视觉）**。项目名 `xiaoyun`，云端人格叫“小云”。

### 3.2 整体架构

```
待机（本地 sherpa-onnx KWS，不联网、0 云端费用）
  └「你好小云」→ 880Hz 提示音
      └ 会话窗口（默认 10s 内可直接追问）
          ├ 每轮：本地判停 → WS 上行 → 云端 ASR→大模型→TTS → 流式播放
          ├「再见/拜拜/退出对话/不聊了」→ 结束
          └ 10s 无人说话 → 520Hz 低音 → 回待机
```

端侧只做三件事：**收音、判停、放音**。ASR、大模型、TTS 都在云端，
通过一条 WebSocket 流式交互。两个唤醒词互不干扰：
“你好小云”走语音对话，“小云看一看”走看图问答。

### 3.3 设计思路

**为什么“本地唤醒 + 云端对话”**

- 云端按量计费，待机不停调用会持续烧钱；本地 KWS 模型只有 13MB，
  常驻几乎无成本；
- 误触发从源头减少：只有本地确认唤醒才建立云端会话；
- 会话窗口机制：唤醒后默认 10 秒内可直接追问，说“再见”或超时回待机。

**回声防护：四道防线**

这是 xiaoyun 里最复杂也最值得写的设计。问题表现为两种症状：
“上一轮尾巴混进下一轮输入”和“小云的回答变成下一轮你说的话”（回授/自问自答）。

| 防线 | 做什么 | 防什么 |
|---|---|---|
| ① 电平门 `MIN_SPEECH_RMS=250` | 片段 p90 电平低于阈值直接丢弃，不上传 | 上传近乎静音的音频（服务端会把上一轮识别结果再吐一遍） |
| ② 文本门 | 本轮 ASR 与上一轮回答字符重合度 > 0.7 丢弃，连续 3 次结束会话 | 服务端 ASR 缓冲/物理回授 |
| ③ 时间门 | 播放等 aplay 真退出 → `mic.flush()` → 静默 `ECHO_GUARD` 才开始听 | 播报期间录音队列积压 |
| ④ `wait_quiet` | 开录前等连续 3 个 chunk 低于阈值 | 扬声器尾音长度不确定（比固定 sleep 稳） |

采集侧还有三个关键实现：

1. `Mic` 直接读**原始 fd**（不是 BufferedReader），`flush()` 同时清空
   Python 队列、内核管道和半截缓冲——只清队列会漏掉管道里最多 1 秒的残留；
2. `talk_round` 等 aplay 进程真正退出才返回；
3. 子进程用 `PR_SET_PDEATHSIG` 跟父进程一起退出，修掉“python 被 kill 后
   arecord 变孤儿进程永久占住声卡”的坑。

**可调试性设计**

每轮上传的音频都存到 `/tmp/xiaoyun_last.wav`，让“回声问题出在哪一侧”可以秒判：

```bash
xiaoyun last        # 打印时长/峰值/能量包络
xiaoyun last --play # 亲耳听这一轮到底上传了什么
```

- 开头包络脏（有声音）→ **客户端侧**：扬声器尾音/队列残留，调 `ECHO_GUARD`；
- 开头干净但 `[你]` 里出现上一轮的字 → **服务端侧**：ASR 缓冲，靠文本门兜住。

**命令与配置设计**

- 多种启动方式：`xiaoyun`（常驻唤醒对话）、`--wav`（用 wav 自测全链路）、
  `--no-kws`（调试）、`say "现在几点"`（只测云端，不碰麦克风）、
  `level 8`（麦克风电平自检，本地不花钱）、`doctor`（全检）、`last`。
- 配置优先级：环境变量 > `config.env` > `~/.config/xiaoyun/env` > 默认值；
  三个敏感参数单独放 `chmod 600` 的文件里，不进 git；
  麦克风/扬声器设备用卡名（`plughw:CARD=Device,DEV=0`）。

### 3.4 问题与解决方案：官方文档没写、写错的地方

落地时踩到 12 个原始方案文档没写或写错的坑，全部修正并固化在 README 和代码注释里。
挑六个最关键的：

1. **WS `run-task` 里 `model` 必填**。不传直接 `BadRequest.EmptyModel` 断连。
   传 `"multimodal-dialog"` 即可（服务端只校验非空，实测穷举 8 个候选全部通过）。
2. **回调模块名写错**。`dashscope.multimodal.multimodal_callback` 不存在；
   正确的是 `...multimodal_dialog`，且类名是 `MultiModalCallback`（大写 M）。
3. **`dialog.start(api_key=...)` 报 TypeError**。`api_key` 要传给构造函数，
   `start(None)` 只收 `dialog_id`；而且 `start()` 是异步的，必须轮询等 `on_started`。
4. **`on_responding_ended(self, payload)` 必须收 `payload`**；
   `RespondingContent` 可能早于 `RespondingStarted`，播放器要在首帧音频处兜底创建，
   否则掉帧。
5. **多轮必须发 `local_responding_started()` / `local_responding_ended()`**。
   不发的话第二轮起服务端**静默丢弃**音频：上行正常、无报错、30 秒内零事件——
   是最难查的一类失败。
6. **`error_code 451 / NoSpeechRecognized` 必须当作本轮结束**。
   不处理的话 `talk_round` 会干等 40 秒，之后整个会话哑掉。

其他几条同样重要但更偏细节：`on_speech_content` 返回累计全量文本，
`finished=True` 那条与上一条完全相同（要按 finished 标志打印而不是按文本变化）；
延迟要从“上行结束 → 首个音频包”算（0.9~1.8 s），从“服务端检测到说话”算会得到假的 9 秒；
树莓派上必须 venv（PEP 668）；Python 3.13 删了 `audioop`，增益用 numpy 做；
上传近静音音频时服务端会重吐上一轮识别结果；以及孤儿 `arecord` 占声卡。

**采集侧的实用发现**：这个 USB 麦静音时输出**精确的 0**（硬件噪声门），
所以固定阈值 VAD 会失效——这也是为什么电平门用“片段的 p90 电平”，
以及为什么每轮按唤醒词那一秒的实际电平做自适应阈值。

**成本视角**：失败最贵的不是一次回答，而是“自问自答”无限循环。
所以三重门不仅是体验保护，也是费用保护；控制台还设了消费上限。

### 3.5 阶段二：拍照问答（视觉）

摄像头到位后先做了三条路线的对比：

| 路线 | 能力 | 新增依赖 | 工时 | 风险 | 建议 |
|---|---|---|---|---|---|
| **A 端侧触发拍照问答** | 喊“小云看一看”/按键 → 抓帧 → 云端回答 | **0**（现有应用即可） | 1 天 | 低 | ⭐ 先做 |
| B 云端指令触发拍照 | 自然说“前面有什么”自动拍照 | 新建多模态应用 + 裸 WS 客户端 | 2~3 天 | 中（协议字段需现场探测） | 想要自然交互再做 |
| C 实时视频通话（LiveAI） | 持续推帧，边看边聊 | 多模态应用 + `AudioAndVideo` 上游 + 推帧协议；Python SDK 不支持 | 3~5 天 | 高 | 最后做或不做 |

关键实测数据决定了这个排序：

| 实测项 | 结果 | 影响 |
|---|---|---|
| OV5647 `rpicam-still` 1280×720 q80 | 131KB，抓帧 0.93 s | 单帧满足 ≤180KB，不需要压缩库 |
| 现有“语音交互应用”直接发图 | ✅ 成功 | **A 路线不需要新建应用** |
| 图片问答延迟 | 首字 2.14 s，全轮 4.80 s | 要有“我在看”的提示音 |
| 裸 WS 发 `SendImage` | ❌ `DirectiveNotSupported` 并断连 | **不能“边说边发图”**，图只能随 `request_to_respond` 发 |
| SDK 的 `commands` / `visual_qa` | ❌ 不存在 | B/C 必须自研协议层 |

最终 A 路线落地为三个触发点、同一句“小云看一看”：

1. 待机时喊 → 本地 KWS 命中 → 抓帧 → 看图回答；
2. 会话中说“拍张照/看看这个” → 先用**本地 int8 ASR** 判意图（约 200ms），
   识别出视觉意图就**不上传这段音频**，直接切拍照（省一次调用，
   也避免被当成普通问题答一遍）；
3. 命令行 `xiaoyun vision` 单独验证链路。

`camera.py` 会自适应降质量/分辨率到 `CAM_MAX_KB`（175KB）以内——
因为服务端单图上限是 180KB。待机唤醒必须说全“小云看一看”：
3.3M 的小 KWS 模型对短词分辨力有限（实测把“小云看一看”听成“小兵看一看”）；
会话内则用本地大模型 ASR 判意图，能容忍“拍张照”“看看这个”“镜头”等说法。

### 3.6 运维与成本

- `setup.sh` 一键装依赖、链接命令、生成配置骨架；
  `xiaoyun doctor` 自检架构/声卡/出网/参数/唤醒词/摄像头；
  `xiaoyun install` 装 systemd 服务开机自启。
- 成本：待机 0 成本，轻量组合 ≈ 2.3 元/千轮，一天 100 轮约 7 元/月；
  服务端首帧超时 `REPLY_TIMEOUT=8` 防止“卡 30 秒”；
  控制台设消费上限，欠费会直接断链。

### 3.7 本章可复用结论

- **云端方案要先写清“哪些留在端侧”**：唤醒、判停、电平门、放音必须本地，
  否则成本和误触发都不可控。
- **遇到“静默失败”先怀疑协议状态机**：多轮不结束、451 不处理，
  表现都是“没反应”而不是报错。
- **官方文档要当作待验证假设**：12 条坑几乎全是文档没写或写错，
  验证方法就是最小可运行脚本 + 实测数据。
- **把诊断做成 CLI 子命令**（`last` / `level` / `doctor`），比在代码里加 print 好一百倍。
- 物理回授软件防不住时，最省事的方案是戴耳机；彻底方案是端侧 AEC。

---

## 第 4 章 项目三：pi4-hdmi-lcd —— 点亮 3.5 寸小屏

> 代码位置：`~/docs/pi4-hdmi-lcd/`（本地项目，暂无公开仓库）
> 相关项目：Waveshare LCD-show ——https://github.com/goodtft/LCD-show（见 4.7 节的遗留问题说明）

### 4.1 背景：屏幕全黑

给 Pi 4B 接了一块 Waveshare 3.5 寸 HDMI 屏（MPI3508，480×320），
屏全黑。系统侧表现：`status=disconnected`、`modes` 为空、`edid` 0 字节。

按 Waveshare 官方文档改了 `config.txt`——`hdmi_force_hotplug=1`、
`hdmi_group=2`、`hdmi_mode=87`、`hdmi_cvt 480 320 60 6 0 0 0`、
`hdmi_timings=...`、`config_hdmi_boost=7`——**全部没有任何效果**。

整个排查持续多轮，最后结论是一个**硬件问题**。这个项目就是把所有踩过的坑
固化成脚本的判定逻辑和 `docs/`。

### 4.2 核心排查方法论：HPD / DDC / TMDS 三条独立通道

理解这三者是分开的，是排查 HDMI 问题的前提。它们走不同的引脚，**可以一部分好、一部分坏**：

| 通道 | 引脚 | 作用 | 坏的后果 |
|---|---|---|---|
| **TMDS** | 1–12（4 对差分） | 传输图像与音频 | 画面全黑 / 花屏 |
| **DDC** | 15, 16, 18(+5V) | 读 EDID、DDC/CI 通信 | 系统不知道屏支持什么分辨率 |
| **HPD** | 19 | 热插拔检测（电平中断） | 系统认为没接屏 |

排查路径：

1. **确认驱动正常**：`dmesg | grep vc4` 显示两个 HDMI 控制器都 bound。
   `Cannot find any crtc or sizes` 是“没显示器”的正常提示，不是故障。
2. **发现 HPD 从未触发**：`grep "hdmi hpd" /proc/interrupts`，开机 34 小时
   两个口 4 个中断计数全是 0——屏在电气上从未让 Pi 感知到“我接上了”。
3. **但 DDC 是通的**（矛盾点）：直接探 i2c-20 上的 0x50，ACK 且读出完整
   256 字节有效 EDID（厂商 MPI、产品码 0x3508、首选时序 1280×720@60、74.25MHz）。
4. **定位引脚**：DDC 用 15/16/18 引脚，图像用 1–12，HPD 用 19。
   “EDID 读得到 + HPD=0” 精确指向：**线只通了 3 根针，TMDS 和 HPD 全断**。
5. **验证 Pi 侧确实在出图**：强制点亮连接器后读 vc4 寄存器——
   `HDMI_FRAME_COUNT` 每秒 +60、`VID_CTL` 的 VID_EN=1、PHY 四对 lane 未 powerdown，
   对照空闲的 HDMI1 是全部 powerdown。Pi 端 TMDS 信号完全正常。
6. **换线**：换一根 micro HDMI 线，屏幕立刻亮了，`HDMI_HOTPLUG` 从 0 变 1。

**教训：先把“硬件坏了”排除掉，再改配置。** 这个教训后来变成了脚本里的
“硬件闸门”：`EDID 能读 + HPD=0` → 判定线材断针，**中止安装**并给出换线指引。

### 4.3 为什么 `config.txt` 的 `hdmi_*` 全都不生效

树莓派有两代显示初始化方式：

| | 传统固件栈(legacy/FKMS) | 全 KMS(当前默认) |
|---|---|---|
| 谁初始化 HDMI | VideoCore 固件 | Linux 内核 `vc4` 驱动 |
| 配置位置 | `config.txt` 的 `hdmi_*` | 内核命令行 / EDID / DRM |
| 开启方式 | 默认 / `vc4-fkms-v3d` | `dtoverlay=vc4-kms-v3d` |
| 状态 | 已废弃 | Bookworm 起默认 |

用户实测的官方镜像里是 `dtoverlay=vc4-kms-v3d` + `disable_fw_kms_setup=1`：
**`config.txt` 里的 `hdmi_*` 只被固件读取**，全 KMS 下它们变成了纯装饰，
不报错、不生效。逐条对应关系：

| config.txt 参数 | KMS 下的等价做法 |
|---|---|
| `hdmi_force_hotplug=1` | `video=<conn>:<mode>@60D`（`D` = 无视 HPD 强制点亮） |
| `hdmi_group/mode` | 不适用，模式来自 EDID 或 `video=` |
| `hdmi_cvt` / `hdmi_timings` | 自定义 EDID，或 `video=` 引用 EDID 里已有模式 |
| `hdmi_drive=2` | 由 EDID 是否含 HDMI VSDB 决定 |
| `config_hdmi_boost` | 无对应，vc4 用 PHY 寄存器自动配置 |
| `display_rotate` | Wayland `wlr-randr` / X `xrandr`，或 `video=...,rotate=90` |

还有一个陷阱：**`video=` 会锁死模式列表**。一旦在 cmdline 指定
`video=HDMI-A-1:640x480@60`，`modes` 就只剩这一个模式，即使同时用
`drm.edid_firmware` 提供了含 960×640 的 EDID，960×640 也不会出现，
永远不会被选中。所以 `install.sh` 的规则是二选一：
用 `drm.edid_firmware`（多模式、支持热插拔）就**主动移除 `video=`**。

### 4.4 自定义 EDID：做出整数倍清晰模式

**问题**：面板物理只有 480×320，但 EDID 声明的 HDMI 输入原生是 1280×720，
屏内部控制电路把 1280×720 缩到 480×320（缩放比 0.375）。结果 8×16 的控制台字体
到屏上只剩宽 3 像素、高 7 像素，约 1.1mm 高，完全看不清。

**思路**：让 Pi 输出 2 倍物理分辨率。

| 输出 | 屏的缩放 | 16×32 字体的物理字形 | 字符网格 |
|---|---|---|---|
| 1280×720 | 0.375 / 0.444 非整数 | 6×14（插值，发糊） | 80×22 |
| 640×480 | 0.75 / 0.667 非整数 | 12×21（插值，发糊） | 40×15 |
| **960×640** | **0.5 整数** | **8×16 恰好** | **60×20** |

960×640 = 480×320 × 2，屏做整数 2:1 缩放——**每个源像素精确落在 2×2 物理像素上，
零插值**；再配 Terminus 16×32 字体，字形正好 8×16 物理像素，锐利。

**最容易踩错的地方：物理分辨率无法从 EDID 推出。**

EDID 的首选 DTD 描述的是 HDMI 输入侧模式（1280×720），不是面板物理像素；
这块屏的 EDID 物理尺寸字段还填了 700×390mm（厂家从 80 寸电视模板抄来的，
真实屏约 74×49mm）。所以“2 × EDID 原生”= 2560×1440 必然超限
（hfreq 91.8kHz 超 60kHz，pclk 274.67MHz 超 110MHz）。

正确做法是由已知面板表或人工声明物理分辨率：

1. `KNOWN_PANELS`（`bin/gen-edid.py`）按 `(EDID 厂商 ID, 产品码)` 查，
   实测验证过的面板（MPI3508 → 480×320，74×49mm，触控 ads7846）；
2. 命令行显式声明 `--phys 800x480`；
3. 都没有时退化为“EDID 里最小的可用模式”（比 1280×720 字大，但不是整数倍）。

**时序推导（已实机验证）**：

```
约束：V 50–75Hz，H 24–60kHz，max pclk 110MHz

hblank = max(80, ceil(w/6) 向上取整到 8 的倍数)
hfp = hsw = round(hblank × 0.25 / 8) × 8
hbp = hblank - hfp - hsw

vblank = max(20, ceil(h/16))
vsw = 5
vfp = max(3, round(vblank × 0.1))
vbp = vblank - vfp - vsw

pclk = htotal × vtotal × vfreq
```

代入 960×640@60：hblank 160（hfp 40 / hsw 40 / hbp 80）→ htotal 1120；
vblank 40（vfp 4 / vsw 5 / vbp 31）→ vtotal 680；
pclk = 1120 × 680 × 60 = 45.696 MHz；hfreq 40.80 kHz ✓；vfreq 60.000 Hz ✓。
同步极性沿用面板原生 DTD 的 +H +V。

EDID 构造本身也有讲究：基础块 128 字节 + CEA 扩展块 128 字节，厂商/产品码/色度/
物理尺寸尽可能沿用源屏，DTD#1 换成目标时序，其余描述符放范围限制和显示器名。
两个坑：

- **标准时序的 aspect 编码**：`bit7:6` 是 00=16:10、01=4:3、10=5:4、11=16:9，
  按直觉写成 `00` 以为是 4:3，会得到 800×500 这种怪模式（开发时就误写过一次）；
- **HDMI VSDB（OUI 0x000C03）**决定 vc4 走 HDMI 模式还是 DVI 模式，
  面板是 HDMI 输入就保留它。

### 4.5 工程化设计

这个项目的交付物不是“一份配置”，而是一个**装好即用、错了能回滚**的安装包：

- **硬件闸门**：在动任何配置之前，检查 DDC 是否应答、EDID 能否读完、HPD 是否拉高；
  `EDID 能读 + HPD=0` 直接中止并提供换线指引（可 `--force-hotplug` 兜底）。
  **坏线的情况在改配置前就被拦下。**
- **幂等**：重复运行不叠加改动；`--dry-run` 打印每一步要执行的命令，不落盘。
- **先备份后改动**：全程备份到 `/var/backups/pi4-hdmi-lcd/<时间戳>/`，
  含 `manifest.txt` 记录当时选中的连接器/总线/目标模式。
- **一键回滚**：`uninstall.sh` 按备份还原 + 指纹清理，**即使备份丢失也能清理残留**。
- **不自动重启**；重启后 `verify.sh` 打印 PASS/FAIL 验收。
- **体检工具**：`display-doctor.py` 一次看清 HPD / DDC / EDID / 时序 / 字体
  哪一层有问题；`detect-connector.py`、`edid-decode.py`、`gen-edid.py` 各司其职。
- **字号由分辨率反算**，触摸自动检测 `ads7846`。

### 4.6 控制台中文：不是编码问题，是字形问题

副屏镜像里英文、符号、颜色全部正常，中文全是乱码（`ä¸­æ–‡æµ‹è¯•`）。

**第一层排除**：`default_utf8=1`、`CHARMAP=UTF-8`、`LANG=en_GB.UTF-8`
三项全对，不是 locale/编码配置问题。

**第二层定位**：直接解析当前控制台字体的 Unicode 映射表，`中 U+4E2D`、
`文 U+6587` 等码点全部缺失 → **字体里没有中文字形**。

**为什么会“乱码”而不是空白**：一个汉字在 UTF-8 里占 3 个字节，
控制台找不到字形时退化成逐字节查字符集表，3 个字节变成 3 个拉丁/西里尔字母。
这是一个很有用的判断依据：逐字节乱码 = 字体缺字形；空白/方框 = 字形存在但为空。

**为什么不能“换个带中文的字体”**：Linux 控制台（fbcon）不是图形终端——
它只接受 **PSF 位图字体**，内核里没有 FreeType，不支持矢量字体、缩放、缺字回退，
双宽字符需要字体本身是双宽的。扫描系统全部 **744 个**控制台字体文件，
没有一个覆盖中文（console-setup 只提供拉丁/希腊/西里尔子集）。

**四个方案对比**：

| 方案 | 中文效果 | 这块屏的实际可读性 |
|---|---|---|
| **A. fbterm**（采用） | ✅ 完整 Unicode + 双宽 + 抗锯齿 | ✅ 30 列×20 行，16 物理像素 |
| B. `unifont` 点阵 | ✅ 覆盖 BMP | ❌ 16×16 字形 → 屏上 8×8，糊成一团 |
| C. 自制 32×32 点阵 | ✅ 可读 | ⚠️ 拉丁变粗块，6~8MB 进内核内存 |
| D. 图形终端(Wayland/X) | ✅ 完美 | ❌ 为 3.5 寸屏跑合成器不值 |

**fbterm 架构**：

```
systemd unit (TTYPath=/dev/tty2)
  User=root                       ← 有 CAP_SYS_TTY_CONFIG，能 KDSETMODE 接管 VT
  ├─ fbterm -s 32 -n "WenQuanYi Micro Hei Mono" --
  │     └─ setpriv --reuid=<你> --init-groups   ← 降权，连上 /tmp/tmux-<uid>
  │            └─ tmux-mirror.sh work
  └─ stderr → /var/log/tmux-mirror-fbterm.log
```

字号 32 的来历：framebuffer 960×640（屏内 2:1 缩放），32px 字号 → 30 列 × 20 行，
每字在屏上 16×16 物理像素，是中文可读下限；脚本按 `fb高 / 20` 自动算。

**踩过的四个坑**：

1. **字体名没加引号** → `-n WenQuanYi Micro Hei Mono` 被拆成 4 个参数，
   后三个变成“要执行的命令”。生成 `ExecStart` 时加引号，并用
   `sh -c 'set -- ...'` 验证 argv。
2. **fbterm 秒退但 journal 空白** → 主单元 `StandardError=tty`，
   报错被写进了黑屏本身。把 stderr 显式重定向到文件，读取时优先看这个文件。
3. **日志文件属主不对** → 脚本以 root 创建日志、服务以普通用户运行，
   `sh -c 'exec cmd 2>log'` 重定向失败导致 **cmd 根本不执行**，屏幕只剩一行
   `Permission denied`。修法：`chown` 给服务的 `User=`，改用 `2>>` 追加。
4. **`KDSETMODE` 返回 EPERM（核心）**。内核 `vt_ioctl.c` 要求
   “进程的控制终端就是该 tty，或者有 `CAP_SYS_TTY_CONFIG`”。
   systemd 只打开 `/dev/tty2` 但不设为控制终端 → 第一条不成立；
   普通用户运行 → 第二条不成立。试过 `setsid --ctty`，报
   `TIOCSCTTY: Operation not permitted`（该 tty 已被别的 session 占用）。
   最终修法：**fbterm 以 root 跑**（有 `CAP_SYS_TTY_CONFIG`），
   再用 `setpriv` 把镜像子进程降权回普通用户——`setpriv` 只改 uid/gid，
   已打开的 tty fd 继续有效，而 uid 变成 1000 后 tmux 才会去
   `/tmp/tmux-1000` 找 socket。

### 4.7 副产品与历史遗留

- **`mirror` 一条命令**：不在 tmux 里就 `tmux new -A -s <会话>`，
  已在 tmux 里只打印当前会话名不嵌套；镜像自动跟随“最近活动的会话”，
  不用记会话名。
- **Waveshare `LCD-show` 的遗留问题**：它创建的 `~/.bash_profile`
  会让 bash 登录 shell 跳过 `~/.profile`，导致 `~/.local/bin` 不在 PATH，
  `voice`/`xiaoyun`/`asr`/`speak` 全部“命令找不到”。G 节专门写了诊断与修复。
  但也要公平地说它并非一无是处——它写入的 `ads7846` 触摸 overlay 是正确的，
  `hdmi_cvt 480 320` 也提供了 EDID 里查不到的关键信息（面板物理分辨率），
  本项目 `KNOWN_PANELS` 里 MPI3508 的 `(480, 320)` 即源自此。

### 4.8 本章可复用结论

- **HPD/DDC/TMDS 三条通道分开测**：先分清哪一层坏，再改配置。
- **全 KMS 下 `config.txt` 的 `hdmi_*` 是装饰**；`video=` 和
  `drm.edid_firmware=` 不能共存。
- **小屏清晰靠“整数倍缩放 + 双倍分辨率 EDID”**，物理分辨率必须人工声明。
- **幂等、备份、硬件闸门、可回滚**：把一次排查的经验做成标准交付物。
- **fbcon 的乱码是字形问题不是编码问题**；需要中文和缩放就上 fbterm，
  并注意 systemd 下 tty 权限的内核依据。

---

## 第 5 章 项目四：rpi-mcp —— 树莓派作为 MCP 服务器

> 项目地址：https://github.com/AxelWT/rpi-mcp
> （`git clone https://github.com/AxelWT/rpi-mcp.git ~/rpi-mcp`；或 `git@github.com:AxelWT/rpi-mcp.git`）

### 5.1 背景与核心主张

前面三个项目里，AI 是“大脑”，但它的手只能通过 pi agent 的 bash 去敲命令。
rpi-mcp 换了个思路：**把树莓派本身变成一个 MCP 服务器**，
让任何 MCP 客户端（本机 pi、局域网另一台 pi、Claude Desktop、VS Code）
直接调用 GPIO、I2C、1-Wire、系统诊断等能力。

它有三个角色：

| 角色 | 是什么 | 能做什么 |
|---|---|---|
| Brain | 客户端里的 LLM | 只能输出文本，不能执行任何东西 |
| Transport | 客户端进程 | 把“调用工具 X，参数 Y”变成 MCP 请求，把结果变回文本 |
| Hands | `rpi-mcp`（本项目） | 唯一接触硬件的进程 |

**核心主张：为什么不直接给模型一个 shell？**

如果给 shell，所有安全属性都退化成“提示词工程的一厢情愿”。固定工具集则不同：

- 参数有类型、有范围，在服务端校验；
- 保留引脚在代码里拒绝，不靠指令；
- 每个动作有名字，可以审计和记录日志；
- 模型无法“即兴发挥”出另一种点灯方法。

用作者的话说：**模型唯一的权力是从菜单里点菜**。菜单上没有 `run_shell`、`rm`、
`apt install`，这些动作就根本不存在。

### 5.2 架构：单实例双入口

```
                    ┌──────────────────────────────┐
local client ──────▶│ 127.0.0.1:8799/mcp           │
   (pi)             │                              │
                    │  rpi-mcp.service (systemd)   │──▶ lgpio ──▶ /dev/gpiochip0
remote client ─────▶│ <lan-ip>:8799/mcp            │
   (another pi)     │ bearer token required        │
                    └──────────────────────────────┘
```

**为什么必须只有一个实例**：GPIO 是物理独占资源，一根线同时只能被一个进程
claim，第二个 claimant 会得到 `GPIO busy`；两个实例还会互相打断 PWM 周期。
所以本机和所有远程客户端都连**同一个常驻进程**，而不是各起各的。
这也是本机客户端用 `http://127.0.0.1:8799/mcp` 而不是 stdio 的原因——**一个主人，多个客户端**。

stdio 仅保留为开发调试模式，不进 systemd。

**一次 `gpio_write` 调用的完整流程**：

```
user: "把 GPIO17 拉高"
  ├─ initialize      → 服务端声明自己（name "rpi", version）
  ├─ tools/list      → 18 个工具描述符
  ├─ 客户端把描述符放进模型 prompt
  ├─ 模型输出：call gpio_write(pin=17, value=1)
  ├─ tools/call      → 服务端
  │     ├─ 校验：BCM 范围 0-27、非保留脚、已 claim 为 output
  │     ├─ lgpio.gpio_write(chip, 17, 1)
  │     └─ 回读该线确认
  └─ 结果 {"bcm":17,"value":1,"confirmed":1}
        └─ 模型："GPIO17 已拉高，回读确认为 1。"
```

**HTTP 请求路径**：

1. `BearerAuth`（纯 ASGI 中间件）检查 `Authorization`，返回 401 或放行；
2. MCP SDK 检查 `Host` 是否在允许列表（允许 `127.0.0.1`、`localhost`、`[::1]`、
   主机名、本机 IPv4，可用 `RPI_MCP_ALLOWED_HOSTS` 扩展），
   不匹配返回 421，防 DNS rebinding；
3. 传输层解码 JSON-RPC，分发到工具函数；
4. 工具校验参数、调 `hw.py`/`sysinfo.py`、返回 JSON 字符串；
   错误一律返回 `{"error": ..., "hint": ...}` 而不是抛异常——
   抛异常在客户端会变成难读的 traceback。

**18 个工具，分两层**：

| 层 | 工具 |
|---|---|
| L1 只读（两种 profile 都可用，12 个） | `pinout`、`gpio_read`、`gpio_read_all`、`system_info`、`cpu_temp`、`throttled`、`disk_usage`、`network_info`、`i2c_scan`、`service_status`、`list_services`、`read_1wire` |
| L2 写操作（仅 `control`，6 个） | `gpio_setup`、`gpio_write`、`gpio_pwm`、`gpio_release`、`gpio_release_all`、`service_restart` |

工具描述里写死 3.3V 和 GPIO0/1 禁用说明——因为模型读的是描述，不是文档。
`annotations` 的 `readOnlyHint` 帮模型区分风险。

### 5.3 安全模型

这是 rpi-mcp 最下功夫的部分。

**威胁模型**（防什么、明确不防什么）：

| 威胁 | 防御 |
|---|---|
| 局域网内任何人调用服务 | Bearer token，fail-closed |
| DNS rebinding（网页钻进 `127.0.0.1`） | `Host`/`Origin` 允许列表，421 |
| 模型自创不安全动作 | 固定工具菜单，无 shell |
| 模型驱动错误的引脚 | BCM 0–27 校验、保留脚拒绝、显式 claim |
| 5V 烧 SoC | 每个工具描述都写 3.3V |
| token 经客户端配置泄露 | token 只存 `.env`，客户端连接时用 `!command` 读 |

不防的：拿到 root 或物理接触、能读 `.env` 的人、明文局域网上的中间人、
持有有效 `control` token 的恶意远程客户端（它按设计就拥有 GPIO）。

**五层纵深**：

1. **传输**：只在你选择的接口上跑 HTTP；无未认证回退。
2. **认证**：常量时间比较；token 为空或过短时进程**拒绝启动**，
   而不是开放运行（fail closed）。32 字节随机 token（`token_urlsafe(32)`，43 字符），
   只存 `.env`（mode 600，git-ignored）。
3. **Host 校验**：防 DNS rebinding。
4. **Profile**：`readonly` 是**根本不暴露写工具**，而不是调用时拒绝
   （所以 readonly 是 12 个工具，`Unknown tool`）。
5. **参数校验**：BCM 范围、保留脚、claim 状态、PWM 边界、systemd 单元白名单。

**电气约束硬编码**：

- **BCM0/1 拒绝**：它们是板载 HAT ID EEPROM 的 `ID_SD`/`ID_SC`，驱动会破坏 HAT 自动识别；
- 3.3V 逻辑，5V 输入烧 SoC；
- `claim_output` 默认输出低电平，释放时归还输入，避免掉电瞬间误触发；
- `gpio_setup` 对 UART 控制台 / I2C1 / SPI0 引脚在对应外设启用时返回警告；
- 写操作必须先 `gpio_setup` claim，不能隐式占用；
- 写完回读确认。

**token 为什么不走环境变量**：`--bearer-token-env-var` 只记录变量名，
要求客户端进程环境里有该变量。从 `.bashrc` export 的 token 在桌面启动的
会话里是空的，在 export 之前打开的终端里也是空的——
典型报错 `Failed to resolve MCP server "rpi" header "Authorization" from environment variable`。
改用 `"Authorization": "!/path/to/scripts/auth-header.sh"`，客户端连接时执行脚本
直接读 `.env`，无论怎么启动都有效。**这一条特别值得记**，因为它是
“配置看起来没错但就是连不上”的高频原因。

**sudoers 最小权限**：`service_restart` 需要 root，但服务本身不以 root 跑，
而是 `sudo -n systemctl restart --no-block <unit>`，sudoers 只授权
`MANAGED_UNITS` 里那 10 个单元，**没有通配符**。代价是 unit 里**不能**加
`NoNewPrivileges=true`，否则 sudo 直接失效——这是刻意记录的取舍。

### 5.4 工程化与可迁移性（0.2.0 重构）

0.1.0 是个能跑的原型；0.2.0 的目标是**把它 clone 到另一台 Pi 上不用改代码**：

- `src/rpi_mcp/` 包 + `rpi-mcp` console script；根 `server.py` 保留为兼容 shim；
- **GPIO chip 运行时发现**：遍历 `/dev/gpiochip0..11`，接受第一个满足
  ①能打开、②label 包含 `bcm2835/2836/2837/2711/2712/rp1`、
  ③至少 28 lines 的 chip。因为某些内核上 `gpiochip0`/`gpiochip4` 是卸载 overlay
  留下的陈旧节点（`gpioinfo` 报 `cannot find line`），盲开 0 号可能打到错误的 chip；
  而驱动一个非排针 chip 比拒绝启动更糟。`RPI_GPIO_CHIP` 可强制指定，
  但仍要通过 label 白名单校验。
- 去掉所有硬编码路径；`.env` 从项目根或 `RPI_MCP_HOME` 定位；
- `deploy/*.in` 模板由 `install.sh` 用真实用户、目录、补充组渲染；
- **`scripts/bootstrap.sh`**：venv、可编辑安装、token 生成、chip 探测、
  打印客户端 `mcp.json` 片段——**两条命令装好**：`./scripts/bootstrap.sh` +
  `sudo ./scripts/install.sh`；
- **`scripts/doctor.py`**：一屏健康检查，失败退出码 1；
- **27 个不依赖硬件的单元测试**，包括 `test_deploy_consistency.py`——
  当 `sysinfo.MANAGED_UNITS` 与 sudoers 白名单漂移、出现通配符、
  或 `ExecStart` 不再匹配 `pyproject.toml` 里的 console script 时，测试失败。
  这是把“安全靠约定”变成“安全靠测试”。

一些实现细节：`hw.py` 单例 + `threading.Lock` 保护 claim 表，
重复 claim 返回明确错误而非静默覆盖；`gpio_pwm` 对 BCM12/13/18/19 走硬件 PWM，
其余用软件 PWM 并在返回值注明；Bearer 中间件是纯 ASGI 层包在
`streamable_http_app()` 外面（不用 SDK 的 `token_verifier`，避免引入 OAuth
metadata 路由）；SDK 版本 `mcp>=1.9.4`（老版本 `initialize` 会卡死），
2.3.0 里 `FastMCP` 已改名 `MCPServer`。

### 5.5 踩坑与排错要点

- **`exposure` 默认是 `codemode` 不是 `direct`**。默认情况下工具不会直接声明给模型，
  只能从 codemode 脚本里调 `api()`，对硬件这种需要即时反馈的场景不合适——
  必须显式 `--exposure direct`，否则会以为“工具没生效”。
- **协议版本** `2025-11-25`，SDK 2.3.0 兼容，无需干预。
- **venv 必须 `--system-site-packages`**，否则 `import lgpio` 失败。
- **421 Invalid Host header**：客户端用了未在允许列表里的 Host/Origin。
- **`GPIO busy` / claim 失败**：引脚已被别的进程占用，或两个实例在抢。
- **读数与写入相反**：多数是继电器低电平触发，或者引脚模式没切成 output。
- **`i2c_scan` 返回 `enabled: false`**：I2C 未启用，需 `raspi-config` + 重启；
  1-Wire 需要 `dtoverlay=w1-gpio`。工具没崩，返回带 hint 的结构化错误。
- **服务 active 但 unit 看起来是旧的**：改代码后没 `systemctl restart`，或跑了旧 shim。
- **Pi 5 移植**：排针 GPIO 挪到了 RP1 后面（`gpiochip4`，label `pinctrl-rp1`，
  line 编号仍等于 BCM（bank 0））。`gpio_chip.py` 已接受 `rp1`，
  但 discovery 之后的一切在 Pi 5 上**未验证**；`lgpio` 需要较新的 `liblgpio`。

### 5.6 与语音助手的呼应

把第 2 章和本章接起来：pi 作为 MCP 客户端加载 `rpi` 的 18 个工具后，
用户说“把 17 号引脚拉高”→ ASR → pi agent → `mcp__rpi__gpio_write` →
`lgpio` → 物理引脚动作 → 回读确认 → TTS 播报“GPIO17 已拉高”。
**这正是四项目的闭环**：说、想、做、反馈，全部落在同一台树莓派上。

### 5.7 本章可复用结论

- **给 AI 菜单，不给 shell**：安全属性必须在代码里，不在提示词里。
- **单实例**：物理资源只能有一个主人；多客户端共享同一个常驻进程。
- **fail closed**：认证缺失时拒绝启动，不静默降级。
- **token 要用 `!command` 运行时读取**，不要依赖进程环境变量。
- **可迁移性靠测试保证**：运行时发现芯片、模板渲染、部署一致性测试。

---

## 第 6 章 延伸设计：MQTT 主从架构（未落地）

这一章不在四个已落地项目里，但它是这套系统里缺失的“连接层”：
目前语音、GPIO 控制、云服务、MCP 各自是孤岛，相关方案文档出了两版。

### 6.1 为什么需要

- 设备会变多：不止一块 Pi、不止一盏灯；
- 接口会变多：语音节点、手机、浏览器、ESP32 都想控制同一批设备；
- 不能让每个节点互相点对点耦合，需要一条消息总线。

v1 方案：单板做 Broker + 主控 + AI 大脑，Mosquitto 做消息总线，
自写 `mqtthub` 做设备控制面，zeroclaw 的 MQTT fan-in 做智能面，
语音助手改为 MQTT 节点。调研中发现的关键事实是：**zeroclaw 只能订阅、
进 SOP 引擎，没有发布能力**，所以必须有桥接；由此提炼出一条原则：
**确定性控制不该交给 LLM**——灯的开合、定时、GPIO 由 hub 直接做，
LLM 只处理语义指令。

v2 方案进一步把边界切干净：**副板的外设全部归副板自己管**，
主板不认识引脚、不存设备映射。

### 6.2 v2 关键设计

| 事项 | 主板 Pi4B | 副板 Pi4B(2G) |
|---|---|---|
| MQTT Broker | ✅ 独占（mosquitto） | — 只当客户端 |
| 引脚/继电器/I2C/1-Wire | ❌ 不接触、不知道 | ✅ 完全自己管 |
| 设备清单/引脚号/触发极性/去抖 | ❌ 不知道 | ✅ 在本地 `config.toml` |
| 命令发起、策略、日志、告警 | ✅ | — |
| 校验、执行、回执、掉线自愈 | — | ✅ |
| 能力声明 | 只“读”（自动发现） | 连接时发布一次 |

一句话：**主板是“指挥”，副板是“手脚 + 自己的说明书”**。
以后副板加设备、换引脚、换触发极性，只改副板一个配置文件，主板完全不用动。

**先定契约，再写代码**：7 个主题全部 `ctl/<node>/…`：

| 主题 | 方向 | QoS | retain | 用途 |
|---|---|---|---|---|
| `cmd` | 主板 → 副板 | 1 | ❌ | 指令：`set/toggle/get/describe` |
| `ack` | 副板 → 主板 | 1 | ❌ | 回执，带同一个 `id` |
| `state` | 副板 → 主板 | 1 | ✅ | 设备当前状态（订阅即知） |
| `availability` | 副板 LWT | 1 | ✅ | online / offline |
| `describe` | 副板 → 主板 | 1 | ✅ | 能力声明（一次发布，永久可读） |
| `event` | 副板 → 主板 | 1 | ❌ | 输入类事件（门开、PIR、按键） |
| `telemetry` | 副板 → 主板 | 0 | ❌ | 高频连续量（温度曲线） |

几个契约设计上的讲究：

- **`value` 是泛型的**（switch 用 `"on"/"off"`，number 用数字，pulse 忽略），
  合法性由副板判断并回报——因为执行端在副板；
- **`ack` 的错误码固定**（`unknown_device`、`bad_value`、`unsupported_action`、
  `hardware_error`、`busy`、`readonly`），方便主板做逻辑；
- **副板对最近 200 个 `id` 去重**，网络重投不会抖两次继电器；
- **retained 恢复策略**：“任何变化 + 连接时全量重发一遍”，broker 用
  `persistence false`（保护 SD 卡），重启丢 retained 靠副板重连补回；
- **`describe` 是“外设归副板”的落地方式**：主板 `mctl nodes` 直接读这个主题，
  没有任何硬编码；副板加设备 → 重启服务 → 主板自动看见；
- **副板主动出站连接**（连主板 1884，账号 + ACL），不需要固定 IP、不需要开放端口。

**配置即外设知识**：副板 `/etc/mnode/config.toml` 是唯一的“外设知识”来源，
继电器、点动、门磁、只读 shell/I2C/1-Wire 传感器都在里面声明。
主板、副板是同一份代码（`mnode`），差别只是两份配置。
`mctl` 是主板唯一的运维界面：`nodes / show / do / toggle / watch`。

### 6.3 风险登记与分阶段

| 风险 | 影响 | 对策 |
|---|---|---|
| SD 卡写坏 | 系统挂、全屋失联 | broker `persistence false`、日志 volatile/限额、长期换 USB SSD |
| WiFi 单链路 | 抖动 → 全部节点掉线 | 接 eth0、LWT + 自动重连、hub 掉线时本地规则仍生效 |
| Broker 单点 | 全瘫 | `Restart=always`；本场景不必双 broker bridge |
| retained 丢失 | 状态错乱 | 副板重连重放 retained 真值 |
| LLM 被传感器刷爆 | 烧钱/延迟 | 只有语义事件进 agent 输入；遥测先聚合；SOP 带条件与冷却 |
| AI 误操作硬件 | 灯乱闪/继电器抖 | hub 白名单 + 速率限制 + TTL；危险设备二次确认 |
| 未授权接入 | 邻居控你家灯 | `allow_anonymous false` + 每设备账号 + ACL +（可选）TLS |

落地分五阶段：P0 传输（装 broker/账号/ACL）→ P1 控制面（`mqtthub`）→
P2 智能面（zeroclaw SOP 桥接）→ P3 语音节点（`kws_wake`/`asr_once` 改 publish）→
P4 加固（TLS、口令轮换、日志限额、演练）。

### 6.4 本章可复用结论

- **先定主题契约，再写代码**：主题树、载荷、QoS、retain、错误码先统一。
- **确定性控制不交给 LLM**：hub 管 GPIO/定时/联动，LLM 只翻译语义。
- **能力声明自动发现**取代主板硬编码设备表。
- **契约里要包含幂等**（id 去重）和**离线语义**（LWT、retained 重放）。
- 方案文档本身也有价值：v1 → v2 的边界调整记录，比代码注释更能说明“为什么这样切”。

---

## 第 7 章 横向复盘

### 7.1 四项目同维度对比

| 维度 | voice-pi | xiaoyun | pi4-hdmi-lcd | rpi-mcp |
|---|---|---|---|---|
| 解决的问题 | 本地语音对话闭环 | 云端多模态对话 | 小屏装好即用 | AI 硬件执行能力 |
| 架构形态 | Python 主循环 + 常驻模型 | 端侧唤醒 + 云 WS | 安装脚本 + Python 库 | MCP 服务（systemd 常驻） |
| 是否联网 | 仅 LLM | 会话时 | 否 | 局域网 |
| AI 参与度 | 高（作大脑） | 中（云端处理） | 无 | 中（作客户端/工具调用） |
| 延迟/性能指标 | 32 s → 8.5 s | 首字 0.9~1.8 s；视觉 2.1 s | 960×640 零插值 | 工具调用毫秒级 |
| 代码量级 | 中（多脚本） | 中（6 模块） | 小（脚本 + 库） | 中（包 + 测试） |
| 文档量 | 大（5 篇） | 大（README+存档+方案） | 大（6 篇 docs） | 大（8 篇 docs） |
| 状态 | ✅ 已验证 | ✅ 已验证 | ✅ 实机验证 | ✅ 0.2.0 |

### 7.2 六条反复出现的设计原则

1. **本地优先、云端兜底**：xiaoyun 待机跑本地 KWS（0 成本），
   voice-pi 全离线；只有真正需要大模型能力时才联网。
2. **给能力菜单，不给 shell**：rpi-mcp 的 18 个固定工具、无 `run_shell`；
   语音助手也只让模型在既定循环里说话。
3. **模型和进程常驻**：ASR、KWS、TTS worker、rpi-mcp 的 systemd 服务、
   GPIO claim 表——启动成本只付一次。
4. **接口约定先行**：MQTT 主题契约、MCP tool schema、EDID 字节布局、
   pi RPC JSONL、xiaoyun 的配置优先级——先定接口，再写实现。
5. **先测量再优化**：时延章节（每个节点实测）是最典型的一次；
   视觉方案也是先测抓帧/首字延迟再排序路线。
6. **幂等、备份、可回滚**：`install.sh` / `verify.sh` / `uninstall.sh` 三件套、
   `--dry-run`、备份 manifest、指纹清理。

### 7.3 踩坑分类学

把四项目的问题按层次归类，会发现同类问题在不同项目里反复出现：

| 层次 | 典型问题 | 关键词 |
|---|---|---|
| 硬件层 | 劣质 HDMI 线、3.3V/5V、无麦克风输入 | 先排除硬件，再改配置 |
| 系统层 | 全 KMS 下 `hdmi_*` 失效、PEP 668、PATH 被 `.bash_profile` 劫持、`KDSETMODE` EPERM、ALSA 独占与枚举漂移 | 用名字不用序号；查内核依据 |
| 协议层 | WS `model` 必填、多轮必须发 `local_respond*`、451 不处理、MCP `exposure` 默认 codemode、Host 421、DSML 标记 | 静默失败先怀疑状态机 |
| 模型层 | 长会话 system 消息位置破坏 chat template、KWS 短词辨不出、热词不等于唤醒词 | 不要改消息结构；理解模型假设 |
| 工程层 | 孤儿 `arecord` 占声卡、`peek()` 阻塞、引用/重定向失败导致命令不执行、日志属主不对、模板与白名单漂移 | 进程生命周期、权限、一致性测试 |

### 7.4 一条贯穿的教训：可见性比聪明更重要

四个项目里最实用的产出，往往不是功能，而是**自检工具**：

- `voice --help` 之外的分层测试脚本（单独测 KWS、ASR、RPC、TTS）；
- xiaoyun 的 `doctor` / `level` / `last` / `last --play`；
- pi4-hdmi-lcd 的 `display-doctor.py` / `verify.sh` / `--dry-run`；
- rpi-mcp 的 `doctor.py` / 部署一致性测试 / 结构化 error+hint。

它们把“玄学问题”变成“一眼就能定位到哪一层”。这也是这套项目文档量大的原因：
**记录问题的成本，远低于重新排查的成本。**

### 7.5 未竟事项与下一步

- **MQTT 落地**：P0/P1 是当前最明确的下一步；语音节点改造放 P3。
- **视觉路线 B/C**：自然语言触发拍照需要新建多模态应用 + 裸 WS 客户端；
  LiveAI 需要 Go/C++ SDK 或自研推帧，投入产出比待评估。
- **能力整合**：voice-pi 与 xiaoyun 目前是两套语音栈，
  可考虑共用唤醒/音频层；把 rpi-mcp 接进语音助手，形成“说 → 想 → 做 → 反馈”。
- **rpi-mcp 加固**：按 token 区分 profile（本地读写、远程只读）、TLS、
  审计日志；Pi 5 实测验证。
- **voice-pi 体验**：打断播报、更短提示音、端点静音再降。

---

## 第 8 章 附录

### A. 项目地址与参考链接

**本项目产出的公开仓库**

| 项目 | 地址 |
|---|---|
| voice-pi | https://github.com/AxelWT/voice-pi |
| rpi-mcp | https://github.com/AxelWT/rpi-mcp |

**本地项目（暂无公开仓库，见本目录）**

| 项目 | 本地位置 |
|---|---|
| xiaoyun | `~/docs/xiaoyun/`（含代码、存档、阶段二方案） |
| pi4-hdmi-lcd | `~/docs/pi4-hdmi-lcd/` |
| MQTT 方案 | `mqtt-hub-plan.md`、`mqtt-pi-link-plan.md`（仅设计文档） |

**依赖与上游项目**

| 项目 | 地址 |
|---|---|
| Sherpa-onnx（ASR/KWS） | https://github.com/k2-fsa/sherpa-onnx |
| Piper（TTS） | https://github.com/rhasspy/piper ｜ PyPI：https://pypi.org/project/piper-tts/ |
| MCP 协议 | https://modelcontextprotocol.io ｜ Python SDK：https://github.com/modelcontextprotocol/python-sdk |
| 阿里云百炼多模态交互套件 | https://www.aliyun.com/product/bailian/multi-modal-app |
| 百炼 Python SDK 文档 | https://docs.bailian.console.aliyun.com/zh/model-studio/multimodal-sdk-python |
| 百炼 WebSocket 接入指南 | https://help.aliyun.com/zh/document_detail/2923542.html |
| 百炼 HTTP 拍照问答 | https://help.aliyun.com/zh/document_detail/3004599.html |
| Waveshare LCD-show | https://github.com/goodtft/LCD-show |
| 模型镜像 | https://hf-mirror.com |

### B. 文件地图

| 文档 | 内容 |
|---|---|
| `voice-pi/README.md` | 语音助手总览、功能特性、安装步骤 |
| `voice-assistant.md` | 语音助手总体架构与方案选型 |
| `voice-assistant-debug-fixes.md` | 完整流程 + 13 条问题排查全过程 + 核心源码 |
| `voice-assistant-latency.md` | 各节点实测、优化前后时间账、测量方法 |
| `wake-word.md` | KWS 原理、模型、keywords 格式、自定义 |
| `asr-sherpa-install.md` / `piper-tts-install.md` | ASR / TTS 安装与选型 |
| `xiaoyun/README.md` | 云端方案用法、配置、回声诊断、12 条坑、成本 |
| `xiaoyun/ARCHIVE.md` | 存档说明、新机器还原、与原始方案的差异 |
| `xiaoyun/PLAN-stage2-vision.md` | 视觉三路线方案与实测数据 |
| `树莓派4B接入阿里云百炼多模态交互开发套件方案.md` | 最初的接入方案 |
| `pi4-hdmi-lcd/README.md` + `docs/01~06` | 线材故障、三通道、KMS、自定义 EDID、排错、中文 |
| `rpi-mcp/README.md` + `docs/` | 架构、工具、安全、移植、客户端配置、排错、迁移、设计 |
| `mqtt-hub-plan.md` / `mqtt-pi-link-plan.md` | MQTT 主控方案 v1 / v2 |

### C. 命令速查

```bash
# 克隆项目
git clone https://github.com/AxelWT/voice-pi.git
git clone https://github.com/AxelWT/rpi-mcp.git ~/rpi-mcp

# 语音助手
voice                       # 默认唤醒词"你好小派"
voice --no-good             # 跳过"好的，我来处理"
voice --cmd-timeout 60      # 超时回睡眠

# xiaoyun
xiaoyun doctor              # 架构/声卡/出网/参数/唤醒词/摄像头 全检
xiaoyun level 8             # 麦克风电平自检（本地不花钱）
xiaoyun last --play         # 听上一轮实际上传的音频
xiaoyun vision              # 单测视觉链路

# 小屏
sudo ./install.sh --dry-run
sudo ./verify.sh
sudo bin/display-doctor.py
mirror                      # tmux 副屏镜像

# rpi-mcp
./scripts/bootstrap.sh
sudo ./scripts/install.sh
./scripts/doctor.py
.venv/bin/python -m pytest -q
pi mcp list                 # rpi: connected, 18 tools (direct)
```

### D. 实测数据汇总

| 项 | 值 |
|---|---|
| 音频采集 | USB 麦 16kHz/2ch/S16_LE，`plughw` 转单声道 |
| ASR 实时率 | 1.8~2.0x；模型加载 12.2 s（一次） |
| KWS 模型 | 3.3M 参数 / ~13MB；加载 2.5 s |
| Piper 固定开销 | huayan 2.6 s；xiao_ya/chaowen 7.6 s |
| TTS 逐字成本 | 合成+播放 ≈ 0.26 s/字（播放 ≈ 0.17 s/字） |
| pi agent | 1.1~1.5 s/次；取文本 < 0.01 s |
| 语音一轮 | 32 s → 8.5 s |
| 云端首字 | 0.9~1.8 s（视觉 2.1~2.2 s） |
| 摄像头抓帧 | OV5647 1280×720 q80：0.94 s / 85~131KB |
| 图片上限 | 180KB（自适应压到 175KB） |
| 成本 | ≈ 2.3 元/千轮；100 轮/天 ≈ 7 元/月 |
| 小屏 | MPI3508 480×320 → 输出 960×640@60，pclk 45.696MHz |
| 小屏字体 | Terminus 16×32 → 60 列 × 20 行 |
| 小屏镜像 | fbterm + 文泉驿微米黑，字号 32 |
| rpi-mcp 工具 | control 18 / readonly 12 |
| GPIO chip | `pinctrl-bcm2711`，58 lines，line == BCM |
| rpi-mcp 端口 | 8799 |

### E. 时间线

| 时间 | 事件 |
|---|---|
| 12-06 | 语音栈搭建：ASR（Sherpa-onnx）、TTS（Piper）、唤醒词、语音助手主循环；SSH 免密；MQTT 调研方案 |
| 12-09 | 语音助手完整流程与 13 条问题解决记录 |
| 12-10 | 阿里云百炼接入方案；xiaoyun 落地与存档；视觉阶段二方案；CSI 摄像头测试图 |
| 12-11 | 时延分析与优化（32 s → ≈8 s） |
| 12-12 | pi4-hdmi-lcd v1.3.0（fbterm 中文）；rpi-mcp 0.2.0 项目化重构 |

---

*项目仓库：voice-pi — https://github.com/AxelWT/voice-pi ｜ rpi-mcp — https://github.com/AxelWT/rpi-mcp 。其余项目代码与文档位于 `~/docs/` 下对应目录。*
