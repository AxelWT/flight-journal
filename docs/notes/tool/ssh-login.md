---
title: "SSH 免密登录指南"
date: 2026-12-16
description: 多机之间 SSH 免密登录的完整指南，涵盖密钥配置、主机别名、主机指纹变化处理与常见问题排查
tags:
  - SSH
  - 工具
  - 远程连接
---

# SSH 免密登录指南

> **最后更新**: 2026-12-16

> 适用场景：同一局域网内的多台机器，实现控制方（A）通过 SSH 免密登录被控方（B），并用主机别名简化日常连接。

---

## 一、原理

免密登录基于**非对称密钥**：

1. 控制方（A）生成一对密钥：私钥 + 公钥。
2. 把公钥放到被控方（B）的 `~/.ssh/authorized_keys` 文件中。
3. A 连接 B 时，用私钥证明身份，B 校验公钥通过后直接放行，无需输入密码。

> 私钥自己保管，绝不外传；公钥可以公开复制到任意被控机器。

---

## 二、控制方操作

### 2.1 生成密钥对（如果还没有）

```bash
ssh-keygen -t ed25519
```

- 连续按三次回车即可（默认路径、不设密码）。
- 生成结果：
  - `~/.ssh/id_ed25519` —— 私钥（自己留着）
  - `~/.ssh/id_ed25519.pub` —— 公钥（复制到对方）

### 2.2 把公钥复制到被控方

```bash
ssh-copy-id 用户名@对方IP
```

示例：

```bash
ssh-copy-id pi@192.168.1.100
```

- 会提示输入**对方**的密码（这是最后一次输密码）。
- 执行成功后，公钥自动追加到对方的 `~/.ssh/authorized_keys`。

### 2.3 测试免密登录

```bash
ssh 用户名@对方IP
```

不再提示输入密码、直接进入即表示成功。

---

## 三、被控方前提

被控方只需满足两个前提：

### 3.1 已启用 SSH

```bash
sudo systemctl enable --now ssh
```

### 3.2 确保 `~/.ssh` 目录存在

通常 `ssh-copy-id` 会自动创建，无需手动操作。若手动准备：

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
touch ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

---

## 四、手动复制公钥（无 ssh-copy-id 时的替代方案）

1. 在控制方查看公钥：

```bash
cat ~/.ssh/id_ed25519.pub
```

2. 复制输出的整行内容，登录到被控方执行：

```bash
mkdir -p ~/.ssh && chmod 700 ~/.ssh
echo "粘贴那行公钥" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

---

## 五、可选优化

### 5.1 配置 SSH 别名（推荐）

在控制方编辑 `~/.ssh/config`，添加别名配置：

```text
Host g2
    HostName 192.168.1.13
    User g2
```

保存后即可用简短别名登录：

```bash
ssh g2
```

> 别名 `g2` 可自由修改（如 `pi2`、`rpi`、`nas`）。此配置对 `ssh`、`scp`、`rsync`、`sftp` 等所有基于 SSH 的工具同时生效。

```bash
# 传文件到对方
scp 本地文件 g2:/目标路径

# 目录同步
rsync -avz 本地目录/ g2:/远程目录/

# sftp
sftp g2
```

权限设置：

```bash
chmod 600 ~/.ssh/config
```

### 5.2 用主机名代替 IP

双方都支持 mDNS 主机名解析（如装有 `avahi-daemon`）时：

```bash
ssh 用户名@对方主机名.local
```

---

## 六、权限与安全要点

| 项目 | 要求 |
|------|------|
| `~/.ssh` 目录 | 权限 `700` |
| `authorized_keys` 文件 | 权限 `600` |
| 私钥 `id_ed25519` | 权限 `600`，不要外传 |

若权限不对导致免密失效，可修复：

```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/authorized_keys
chmod 600 ~/.ssh/id_ed25519
```

---

## 七、常见问题排查

| 现象 | 可能原因 | 解决 |
|------|---------|------|
| 仍提示输入密码 | 公钥未正确写入或权限不对 | 检查 `authorized_keys` 内容与权限 |
| `Permission denied (publickey)` | 私钥不匹配、对方未启用 SSH | 确认公钥配对、执行 `sudo systemctl status ssh` |
| 连接超时 | IP 错误 / 不在同一网段 | 核对 `hostname -I` 输出 |
| 首次连接提示指纹 | 正常现象 | 输入 `yes` 确认即可 |
| `REMOTE HOST IDENTIFICATION HAS CHANGED`（主机指纹变化） | 对方重装系统 / 重新生成主机密钥，或 IP 被别的设备占用 | `ssh-keygen -R 对方IP` 后重连，输入 `yes` 接受新指纹 |

### 7.1 主机指纹变化（REMOTE HOST IDENTIFICATION HAS CHANGED）

> 现象：`ssh` 时报 `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!`，随后 `Host key verification failed`。

**原因**：被控方重装系统或重新生成 SSH 主机密钥，导致主机指纹变化；SSH 为防止中间人攻击而拒绝连接。也可能是该 IP 现在被其他设备占用（需警惕）。

报错示例：

```text
@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @
@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
The fingerprint for the ED25519 key sent by the remote host is
SHA256:cdIiZ9wsf8MGk6wb00gOK6B57NQhoZ8/3RvJHHC2dXQ.
Offending ECDSA key in /Users/xxx/.ssh/known_hosts:12
Host key for 192.168.1.13 has changed and you have requested strict checking.
Host key verification failed.
```

**解决**：

```bash
# 删除旧指纹（注意：在报错信息里 known_hosts 路径所在的那台机器上执行，不是本机）
ssh-keygen -R 192.168.1.13

# 重新连接，首次提示时输入 yes 接受新指纹
ssh g2
```

> 若对方并未重装却出现此提示，先确认该 IP 是否被其他设备占用，再决定是否接受新指纹。

---

## 八、常用命令速查

```bash
# 登录
ssh 用户名@IP

# 配置别名后登录
ssh g2

# 传文件（本机 → 对方）
scp 本地文件 用户名@IP:目标路径
scp 本地文件 g2:目标路径

# 从对方下载文件
scp 用户名@IP:远程文件 本地路径
scp g2:远程文件 本地路径

# 目录同步（-r 递归）
rsync -avz 本地目录/ 用户名@IP:远程目录/
rsync -avz 本地目录/ g2:远程目录/

# 远程执行一条命令
ssh 用户名@IP "命令"
ssh g2 "命令"

# 删除 known_hosts 中某台机器的旧指纹
ssh-keygen -R 对方IP
```

---
