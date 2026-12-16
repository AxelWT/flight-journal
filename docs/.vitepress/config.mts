import {defineConfig, createContentLoader} from 'vitepress'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
// @ts-ignore
import {lockPlugin} from './lock-plugin.mts'

export default defineConfig({
    lang: 'zh-CN',
    title: 'Flight Journal',
    description: 'Felix的个人博客',
    base: '/flight-journal/',
    vite: {
        plugins: [lockPlugin()],
        preview: {
            host: '127.0.0.1',
        },
    },
    head: [
        ['link', {rel: 'icon', href: '/flight-journal/favicon.svg', type: 'image/svg+xml'}],
        ['link', {rel: 'alternate', type: 'application/rss+xml', title: 'Flight Journal RSS', href: '/flight-journal/feed.xml'}],
        ['link', {rel: 'preconnect', href: 'https://fonts.googleapis.com'}],
        ['link', {rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: ''}],
        ['link', {
            rel: 'stylesheet',
            href: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Noto+Serif+SC:wght@400;500;600;700;900&family=Inter:wght@400;500;600&display=swap'
        }],
    ],
    themeConfig: {
        nav: [
            {text: '首页', link: '/'},
            {text: '探索', link: '/explore/index'},
            {text: '笔记', link: '/notes/'},
            {text: '读书', link: '/read/'},
            // {text: '指南', link: '/guide/getting-started'},
            {text: '介绍', link: '/about'},
        ],
        sidebar: {
            '/explore/': [
                {
                    text: '',
                    items: [
                        {text: '快速开始', link: '/explore/'},
                    ],
                },
                {
                    text: '技术',
                    collapsed: true,
                    items: [
                        {text: 'DeepSeek Harness 与 Cordis 技术解读', link: '/explore/tech/DeepSeek-Harness与Cordis技术解读'},
                        {text: '一致性哈希：一个环 + 顺时针找主人', link: '/explore/tech/一致性哈希-一个环加顺时针找主人'},
                        {text: 'LSM-Tree（日志结构合并树）', link: '/explore/tech/LSM-Tree-日志结构合并树'},
                        {text: 'AgentDNS：给AI装上"电话号码本"', link: '/explore/tech/AgentDNS-给AI智能体装上电话号码本'},
                        {text: '网络攻击与防御全景报告', link: '/explore/tech/网络攻击与防御全景报告'},
                        {text: '从机器学习到深度学习：技术进化路线全景', link: '/explore/tech/从机器学习到深度学习-技术进化路线全景调研'},
                        {text: 'GitLab-CI-CD与GitHub-Actions对比', link: '/explore/tech/GitLab-CI-CD与GitHub-Actions对比'},
                        {text: '微服务 · 服务网格 · 云原生', link: '/explore/tech/微服务-服务网格-云原生-概念核心技术与发展全景'},
                        {text: 'AI全产业链全景调研', link: '/explore/tech/AI全产业链全景调研'},
                        {text: '大数据处理技术全景调研', link: '/explore/tech/大数据处理技术全景调研'},
                        {text: '推送网关技术全景调研', link: '/explore/tech/推送网关技术全景调研'},
                        {text: 'HTMX 技术介绍', link: '/explore/tech/HTMX-让HTML重新成为Web开发的主角'},
                        {text: '互联网软件行业发展史', link: '/explore/tech/互联网软件行业发展史'},
                        {text: 'Raft 共识算法', link: '/explore/tech/Raft共识算法让一群机器说同样的话'},
                        {text: '分布式系统与微服务核心技术全景', link: '/explore/tech/分布式系统与微服务核心技术全景'},
                        {text: '零知识证明：证明「我知道」却不用「告诉你」', link: '/explore/tech/零知识证明-证明我知道却不用告诉你'},
                        {text: 'OLTP VS OLAP', link: '/explore/tech/oltp-vs-olap'},
                        {text: 'WebAssembly：从浏览器小工具到改变软件世界的"万能运行时"', link: '/explore/tech/WebAssembly从浏览器小工具到改变软件世界的万能运行时'},
                        {text: 'eBPF——Linux 内核的超能力', link: '/explore/tech/eBPF-Linux-内核的超能力'},
                        {text: 'WebTransport：Web 实时通信的下一次进化', link: '/explore/tech/WebTransport-Web-实时通信的下一次进化'},
                        {text: '油猴（Tampermonkey）：浏览器里的瑞士军刀', link: '/explore/tech/油猴-Tampermonkey-浏览器里的瑞士军刀'},
                        {text: 'AI Agent：从"问答工具"到"数字员工"的进化', link: '/explore/tech/AI-Agent-人工智能智能体-从问答工具到数字员工的进化'},
                        {text: '后量子密码学（PQC）', link: '/explore/tech/后量子密码学-PQC-Post-Quantum-Cryptography'},
                        {text: '费曼学习法四步法', link: '/explore/tech/费曼学习法四步法-Feynman-Technique'},
                        {text: 'CRDT：让多人协作"无冲突"同步的数学魔法', link: '/explore/tech/CRDT-让多人协作无冲突同步的数学魔法'},
                        {text: 'gRPC — 把远程调用做成"本地函数"', link: '/explore/tech/gRPC-把远程调用做成本地函数'},
                        {text: 'Play Agents App', link: '/explore/tech/play-agents-app'},
                        {text: 'Claude Code 切换模型供应商', link: '/explore/tech/claude-provider-switch'},
                    ],
                },
                {
                    text: '大佬',
                    collapsed: true,
                    items: [
                        {text: '拯救Intel的男人：66岁陈立武的14个月生死时速', link: '/explore/tycoon/陈立武-Lip-Bu-Tan-拯救Intel的男人'},
                        {text: '沃伦·巴菲特：奥马哈先知的价值投资传奇', link: '/explore/tycoon/沃伦-巴菲特-Warren-Buffett'},
                        {text: '林君叡 Alfred Lin：红杉资本掌舵者的点金之路', link: '/explore/tycoon/林君叡Alfred-Lin-红杉资本掌舵者的点金之路'},
                        {text: '西格蒙德·弗洛伊德：精神分析之父的思想图谱', link: '/explore/tycoon/西格蒙德弗洛伊德-Sigmund-Freud'},
                        {text: '埃隆·马斯克：给人类文明上保险的人', link: '/explore/tycoon/埃隆马斯克-Elon-Musk'},
                        {text: '互联网技术领域大师图谱：Martin Fowler 与同时代思想领袖群像', link: '/explore/tycoon/互联网技术领域大师图谱-Martin-Fowler与同时代思想领袖群像'},
                        {text: 'Andrej Karpathy：AI圈最"任性"的技术传奇', link: '/explore/tycoon/andrej-karpathy-ai圈最任性的技术传奇'},
                        {text: 'Gavin Baker：科技投资界的"逆向大师"', link: '/explore/tycoon/gavin-baker-科技投资界的逆向大师'},
                        {text: 'Sam Altman：AI 时代的造船人', link: '/explore/tycoon/Sam Altman：AI 时代的造船人'},
                        {text: '沈南鹏：中国创投教父的四十年', link: '/explore/tycoon/沈南鹏：中国创投教父的四十年'},
                        {text: '姜诚：中泰资管百亿基金经理深度调研', link: '/explore/tycoon/姜诚：中泰资管百亿基金经理深度调研'},
                        {text: '王贵重：嘉实基金百亿科技舵手', link: '/explore/tycoon/王贵重：嘉实基金百亿科技舵手'},
                        {text: '黄仁勋（Jensen Huang）', link: '/explore/tycoon/黄仁勋-jensen-huang'},
                        {text: '硅谷"SPAC之王"——Chamath Palihapitiya', link: '/explore/tycoon/硅谷spac之王-chamath-palihapitiya'},
                        {text: '从"最聪明的人"到AGI预言家：Demis Hassabis', link: '/explore/tycoon/从最聪明的人到AGI预言家DemisHassabis'},
                        {text: '温斯顿·丘吉尔：坐在火山口上的铁血首相', link: '/explore/tycoon/温斯顿丘吉尔坐在火山口上的铁血首相'},
                        {text: 'Dario Amodei：AI时代的冷峻预言者', link: '/explore/tycoon/Dario-Amodei-AI时代的冷峻预言者'},
                        {text: '理查德·费曼', link: '/explore/tycoon/理查德费曼-Richard-Feynman'},
                        {text: 'Marc Andreessen', link: '/explore/tycoon/Marc-Andreessen-马克-安德森'},
                    ],
                },
                {
                    text: '书籍',
                    collapsed: true,
                    items: [
                        {text: '《芯片战争》', link: '/explore/book/《芯片战争》'},
                        {text: '《技术的本质》', link: '/explore/book/《技术的本质》'},
                        {text: '《日常生活中的自我呈现》——欧文·戈夫曼', link: '/explore/book/日常生活中的自我呈现'},
                        {text: '《信息简史》——詹姆斯·格雷克', link: '/explore/book/信息简史-The-Information'},
                        {text: '《枪炮、病菌与钢铁：人类社会的命运》', link: '/explore/book/枪炮病菌与钢铁'},
                        {text: '《活出生命的意义》——维克多·弗兰克尔', link: '/explore/book/活出生命的意义-Mans-Search-for-Meaning'},
                        {text: '《博弈论》（Game Theory）', link: '/explore/book/博弈论-Game-Theory-完整调研报告'},
                        {text: '《钱从哪里来7：重置》', link: '/explore/book/钱从哪里来7-重置-香帅'},
                        {text: '《进化心理学》（第6版）', link: '/explore/book/进化心理学-第6版-David-Buss'},
                        {text: '《真实世界的脉络》', link: '/explore/book/真实世界的脉络-完整调研'},
                        {text: '《自私的基因》— 理查德·道金斯', link: '/explore/book/自私的基因-理查德道金斯'},
                        {text: '情绪轮盘：一张图看懂人类所有情感', link: '/explore/book/robert-plutchik与情绪轮盘'},
                        {text: '《Atlas of the Heart》', link: '/explore/book/atlas-of-the-heart深度调研'},
                        {text: '为机器立心：迈向通用人工智能的中国路线', link: '/explore/book/为机器立心：迈向通用人工智能的中国路线'},
                        {text: '《有限与无限的游戏》完整深度解读', link: '/explore/book/有限与无限的游戏-完整深度解读'},
                        {text: '《思考，快与慢》', link: '/explore/book/思考快与慢-你的大脑其实有两个你'},
                        {text: '《被讨厌的勇气》', link: '/explore/book/被讨厌的勇气'},
                        {text: '《人类简史：从动物到上帝》', link: '/explore/book/人类简史从动物到上帝-Sapiens'},
                    ],
                },
                {
                    text: '研报',
                    collapsed: true,
                    items: [
                        {text: '从通缩螺旋到产业升级', link: '/explore/research/从通缩螺旋到产业升级'},
                        {text: 'AI 浪潮下的中国经济与资产配置', link: '/explore/research/AI 浪潮下的中国经济与资产配置'},
                        {text: '从高股息到利率敏感性的深度拆解', link: '/explore/research/从高股息到利率敏感性的深度拆解'},
                        {text: '财经金融与股市投资：完整入门路线图', link: '/explore/research/财经金融与股市投资-完整入门路线图'},
                        {text: '固态电池全景调研报告：技术路线·全产业链·行业格局', link: '/explore/research/固态电池全景调研报告-技术路线-全产业链-行业格局'},
                        {text: '专业机构投资者行业研究：数据源全景调研', link: '/explore/research/专业机构投资者行业研究-数据源全景调研'},
                        {text: 'AI全产业链全景调研', link: '/explore/research/AI全产业链全景调研'},
                        {text: '估值推动与业绩推动', link: '/explore/research/估值推动与业绩推动'},
                    ],
                },
            ],
            '/notes/': [
                {
                    text: '',
                    items: [
                        {text: '快速开始', link: '/notes/'},
                    ],
                },
                {
                    text: 'Agent',
                    collapsed: true,
                    items: [
                        {text: 'AI Agents In Depth 上篇', link: '/notes/agent/ai-agents-in-depth'},
                        {text: 'AI Agents In Depth 下篇', link: '/notes/agent/ai-agents-in-depth-II'},
                        {text: 'Learn Claude Code', link: '/notes/agent/learn-claude-code'},
                        {text: 'DeepSeek Harness Analysis', link: '/notes/agent/deepseek-harness'},
                        {text: 'DeepSeek Harness-Cordis', link: '/notes/agent/deepseek-harness-cordis'},
                        {text: 'AI Continuous Learning', link: '/notes/agent/continuous-learning'},
                        {text: 'pi | pi-main-flow', link: '/notes/agent/pi-main-flow'},
                        {text: 'pi | pi-session-manager', link: '/notes/agent/pi-session-manager'},
                        {text: 'pi | pi-extension-system', link: '/notes/agent/pi-extension-system'},
                        {text: 'pi | pi-terminal-mechanisms', link: '/notes/agent/pi-terminal-mechanisms'},
                        {text: 'pi | pi-summary', link: '/notes/agent/pi-summary'},
                    ],
                },
                {
                    text: 'LLM',
                    collapsed: true,
                    items: [
                        {text: '微调课程 Part 1：微调基础', link: '/notes/llm/llm-course-part-1-fine-tuning'},
                        {text: '微调课程 Part 2：数据处理', link: '/notes/llm/llm-course-part-2-data-processing'},
                        {text: '微调课程 Part 3：分词器', link: '/notes/llm/llm-course-part-3-tokenizers'},
                        {text: '微调课程总结', link: '/notes/llm/llm-course微调课程总结'},
                        {text: 'NLP 发展全览', link: '/notes/llm/nlp-development'},
                        {text: 'LLM 工程开发全览', link: '/notes/llm/llm-engineering-development'},
                        {text: 'LLM 输出结构化 JSON', link: '/notes/llm/llm-json-schema'},
                    ],
                },
                {
                    text: 'Architecture',
                    collapsed: true,
                    items: [
                        {text: '互联网软件行业发展史', link: '/notes/arch/互联网软件行业发展史'},
                        {text: '分布式系统与微服务技术全景', link: '/notes/arch/分布式系统与微服务技术全景'},
                        {text: '从微服务到云原生', link: '/notes/arch/从微服务到云原生'},
                        {text: '网络攻击与防御全景', link: '/notes/arch/网络攻击与防御全景'},
                        {text: 'Raft共识算法', link: '/notes/arch/Raft共识算法'},
                        {text: '大数据处理技术全景', link: '/notes/arch/大数据处理技术全景'},
                        {text: 'OLTP VS OLAP', link: '/notes/arch/oltp-vs-olap'},
                        {text: '推送网关技术全景', link: '/notes/arch/推送网关技术全景'},
                        {text: '12306 系统抢票原理', link: '/notes/arch/12306系统抢票原理'},
                    ],
                },
                {
                    text: 'Python',
                    collapsed: true,
                    items: [
                        {text: '环境变量作用域与存储', link: '/notes/python/environment-variables-scope-storage'},
                        {text: 'Monkey Patch 指南', link: '/notes/python/monkey-patch-guide'},
                        {text: 'Asyncio 事件循环指南', link: '/notes/python/asyncio-event-loop-guide'},
                        {text: 'Psutil 系统监控', link: '/notes/python/psutil-system-monitor'},
                        {text: 'Pydantic 指南', link: '/notes/python/pydantic-guide'},
                        {text: 'Python 经典技巧', link: '/notes/python/python-classic-techniques'},
                        {text: 'Python 语法笔记', link: '/notes/python/python-syntax-notes'},
                        {text: '爬虫指南', link: '/notes/python/scraper-guide'},
                        {text: '爬虫模板/干活', link: '/notes/python/scraper-guide-template'},
                        {text: 'Python vs Java 异常体系', link: '/notes/python/python-vs-java-exception'},
                        {text: 'Python vs Java Web', link: '/notes/python/asgi'},
                    ],
                },
                {
                    text: 'Java',
                    collapsed: true,
                    items: [
                        {text: 'Java 服务调优', link: '/notes/java/Java服务调优'},
                        {text: 'Java Web 发展', link: '/notes/java/JavaWeb发展'},
                        {text: 'JVM 分析工具', link: '/notes/java/JVM分析工具'},
                        {text: 'APM 工具', link: '/notes/java/APM工具'},
                        {text: 'Dubbo 框架', link: '/notes/java/Dubbo框架'},
                        {text: '服务限流组件', link: '/notes/java/服务限流组件'},
                        {text: 'Redis 缓存数据库', link: '/notes/java/Redis缓存数据库'},
                        {text: 'Kafka 消息队列', link: '/notes/java/kafka消息队列'},
                        {text: 'MySQL 数据库', link: '/notes/java/mysql数据库'},
                        {text: '加解密服务', link: '/notes/java/加解密服务'},
                        {text: '实战踩坑', link: '/notes/java/实战踩坑'},
                        {text: '项目构建工具', link: '/notes/java/项目构建工具'},
                        {text: 'K8s管理', link: '/notes/java/K8S管理'},
                        {text: '网站搭建流程', link: '/notes/java/网站搭建流程'},
                        {text: '事务方案', link: '/notes/java/事务方案'},
                    ],
                },
                {
                    text: 'JavaScript',
                    collapsed: true,
                    items: [
                        {text: 'JavaScript 核心语法', link: '/notes/javascript/js'},
                        {text: 'ES6+ 与 ESM 模块', link: '/notes/javascript/esm6'},
                        {text: 'TypeScript 核心', link: '/notes/javascript/typescript'},
                        {text: 'Node 网络调用方案', link: '/notes/javascript/node-http-call'},
                    ],
                },
                {
                    text: 'C++',
                    collapsed: true,
                    items: [
                        {text: 'C++ 学习笔记', link: '/notes/cpp/C++学习笔记'},
                    ],
                },
                {
                    text: 'Tool',
                    collapsed: true,
                    items: [
                        {text: 'Git Worktree 指南', link: '/notes/tool/git-worktree-guide'},
                        {text: 'Tmux 指南', link: '/notes/tool/tmux-guide'},
                        {text: '网页颜色自定义油猴脚本', link: '/notes/tool/网页颜色自定义油猴脚本'},
                        {text: 'SSH 免密登录指南', link: '/notes/tool/ssh-login'},
                    ],
                },
                {
                    text: 'Projects',
                    collapsed: true,
                    items: [
                        {text: '内网穿透工具 | frp | 部署', link: '/notes/projects/frp-deploy'},
                        {text: '内网穿透工具 | pipegate', link: '/notes/projects/pipegate'},
                        {text: '腾讯云建站', link: '/notes/projects/tencent-cloud-website'},
                        {text: '腾讯云 COS 私有桶 | CDN 加速', link: '/notes/projects/tencent-cloud-cos-cdn'},
                        {text: 'TradingAgents | LangGraph', link: '/notes/projects/tradingagents'},
                        {text: 'Resume-gpt', link: '/notes/projects/resume-gpt'},
                        {text: '树莓派 4B | Pi Coding Agent', link: '/notes/projects/raspberry-pi'},
                        {text: '一台树莓派四件作品 | AI 硬件工具箱', link: '/notes/projects/rapsberry-hardware'},
                    ],
                },
            ],
            '/read/': [
                {
                    text: '',
                    items: [
                        {text: '快速开始', link: '/read/'},
                    ],
                },
                {
                    text: '投资',
                    collapsed: true,
                    items: [
                        {text: '《经济学原理》', link: '/read/invest/《经济学原理》'},
                        {text: '《经济学的思维方式》', link: '/read/invest/《经济学的思维方式》'},
                        {text: '《富爸爸穷爸爸》', link: '/read/invest/《富爸爸穷爸爸》'},
                        {text: '《聪明的投资者》', link: '/read/invest/《聪明的投资者》'},
                        {text: '《巴菲特致股东的信》', link: '/read/invest/《巴菲特致股东的信》'},
                        {text: '《穷查理宝典》', link: '/read/invest/《穷查理宝典》'},
                        {text: '《段永平投资问答录》', link: '/read/invest/《段永平投资问答录》'},
                        {text: '《原则：应对变化中的世界秩序》', link: '/read/invest/《原则：应对变化中的世界秩序》'},
                        {text: '《纳瓦尔宝典》', link: '/read/invest/《纳瓦尔宝典》'},
                        {text: '《非对称风险》', link: '/read/invest/《非对称风险》'},
                        {text: '《炒股的智慧》', link: '/read/invest/《炒股的智慧》'},
                        {text: '《交易心理分析》', link: '/read/invest/《交易心理分析》'},
                        {text: '《这世界既残酷也温柔》', link: '/read/invest/《这世界既残酷也温柔》'},
                        {text: '《周期、估值与人性》', link: '/read/invest/周期、估值与人性'},
                        {text: '指数学习笔记', link: '/read/invest/指数学习笔记'},
                        {text: '基金知识笔记', link: '/read/invest/基金知识笔记'},
                        {text: '如何读懂经济和金融指标', link: '/read/invest/如何读懂经济和金融指标'},
                        {text: '利率和汇率变动的影响', link: '/read/invest/利率和汇率变动的影响'},
                        {text: '货币政策和中央银行', link: '/read/invest/货币政策和中央银行'},
                        {text: '如何看懂企业财报', link: '/read/invest/如何看懂企业财报'},
                        {text: '税相关笔记', link: '/read/invest/税相关笔记'},
                        {text: '稳定币学习笔记', link: '/read/invest/稳定币学习笔记'},
                        {text: '登链笔记', link: '/read/invest/登链笔记'},
                    ],
                },
                {
                    text: '沟通',
                    collapsed: true,
                    items: [
                        {text: '《清醒者书单', link: '/read/dialogue/清醒者书单'},
                        {text: '《道德经》', link: '/read/dialogue/《道德经》'},
                        {text: '《人的正确思想是从哪里来的》', link: '/read/dialogue/《人的正确思想是从哪里来的》'},
                        {text: '《圆圈正义》', link: '/read/dialogue/《圆圈正义》'},
                        {text: '《有限与无限的游戏》', link: '/read/dialogue/《有限与无限的游戏》'},
                        {text: '《情绪是如何被建构的》', link: '/read/dialogue/《情绪是如何被建构的》'},
                        {text: '《Atlas of the Heart》', link: '/read/dialogue/《Atlas of the Heart》'},
                        {text: '《Wheel of Emotions》', link: '/read/dialogue/《Wheel of Emotions》'},
                        {text: '《蛤蟆先生去看心理医生》', link: '/read/dialogue/《蛤蟆先生去看心理医生》'},
                        {text: '《活出生命的意义》', link: '/read/dialogue/《活出生命的意义》'},
                        {text: '《How to Win Friends and Influence People》', link: '/read/dialogue/《How to Win Friends and Influence People》'},
                        {text: '《好好说话》', link: '/read/dialogue/《好好说话》'},
                        {text: '《观点-不要陷入对方的节奏', link: '/read/dialogue/不要陷入对方的节奏'},
                        {text: '《观点-不要总想在对话中争输赢', link: '/read/dialogue/不要总想在对话中争输赢'},
                        {text: '《观点-不要害怕别人会超过我', link: '/read/dialogue/不要害怕别人会超过我'},
                        {text: '《观点-你越是放松，结果往往越好', link: '/read/dialogue/你越是放松，结果往往越好'},
                        {text: '《观点-小菜一碟的心态是好是坏', link: '/read/dialogue/小菜一碟的心态是好是坏'},
                        {text: '《观点-情绪粒度之你到底在感受什么', link: '/read/dialogue/情绪粒度-你到底在感受什么'},
                        {text: '《观点-职场', link: '/read/dialogue/观点-职场'},
                    ],
                },
                {
                    text: '艺术',
                    collapsed: true,
                    items: [
                        {text: '音乐基础知识', link: '/read/art/音乐基础知识'},
                        {text: '《美国纽约摄影学院摄影教材》', link: '/read/art/《美国纽约摄影学院摄影教材》'},
                    ],
                },
            ],
            '/guide/': [
                {
                    text: '指南',
                    collapsed: true,
                    items: [
                        {text: '快速开始', link: '/guide/getting-started'},
                        {text: 'VitePress 使用指南', link: '/guide/vitepress-guide'},
                        {text: '写作与部署教程', link: '/guide/workflow'},
                    ],
                },
            ],
        },
        socialLinks: [
            // {icon: 'github', link: 'https://github.com/AxelWT/flight-journal'},
            {icon: 'rss', link: '/flight-journal/feed.xml'},
        ],
        footer: {
            message: 'Move fast and break things',
            copyright: 'Copyright © 2026. All Rights Reserved.',
        },
        search: {
            provider: 'local',
        },
    },
    async buildEnd(siteConfig) {
        const posts = await createContentLoader('explore/**/*.md', {
            excerpt: true,
            render: true,
        }).load()

        const articles = posts
            .filter(p => p.frontmatter.date)
            .filter(p => !p.frontmatter.lock)
            .sort((a, b) => +new Date(b.frontmatter.date) - +new Date(a.frontmatter.date))
            .slice(0, 20)

        const base = siteConfig.site.base.replace(/\/$/, '')
        const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Flight Journal</title>
    <link>https://axelwt.github.io${base}/</link>
    <description>基于 VitePress 的个人博客</description>
    <language>zh-CN</language>
    <atom:link href="https://axelwt.github.io${base}/feed.xml" rel="self" type="application/rss+xml"/>
${articles.map(p => `    <item>
      <title>${escapeXml(p.frontmatter.title ?? '')}</title>
      <link>https://axelwt.github.io${base}${p.url}</link>
      <pubDate>${new Date(p.frontmatter.date).toUTCString()}</pubDate>
      <description><![CDATA[${p.html ?? ''}]]></description>
    </item>`).join('\n')}
  </channel>
</rss>`

        writeFileSync(resolve(siteConfig.outDir, 'feed.xml'), rss)
    },
})

function escapeXml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')
}

