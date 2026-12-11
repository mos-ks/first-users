# first-users

一个 Claude Code skill：像第一次使用的用户那样，在手机和笔记本电脑上使用你的 Web 应用，在真实用户之前告诉你他们会卡在哪里。

[English](README.md) | 中文 | [日本語](README.ja.md) | [한국어](README.ko.md)

## 安装

在 Claude Code 中，以插件方式安装：

```
/plugin marketplace add mos-ks/first-users
/plugin install first-users@first-users
```

对于 Claude Code、Codex、Cursor 和其他能读取 skill 的 agent，使用 [skills CLI](https://github.com/vercel-labs/skills)：

```
npx skills add mos-ks/first-users
```

或者直接克隆到你的 skills 文件夹：

```
git clone https://github.com/mos-ks/first-users ~/.claude/skills/first-users
```

在 Windows PowerShell 中，克隆目标路径是 `$HOME\.claude\skills\first-users`；如果只用于单个项目，请使用该仓库内的 `.claude/skills/first-users`。安装后请开启新会话。当你让 Claude 像新用户那样试用一个应用时，它会加载该 skill，你也可以用 `/first-users` 直接调用。它需要 Node.js 和 Playwright，见[运行要求](#运行要求)。


下面是你会得到的结果。这是在 [`evals/`](evals/) 附带的演示应用（一个有十处预设问题的小型工具借用网站）上运行后，`report.md` 的真实节选：

```
# First-users report: Shedshare (bundled demo app)

3 simulated first-time users, 8 goals: 1 done, 3 done with friction, 4 given up.
10 distinct stuck points from 11 reports.

| User | Screen | Goal | Verdict | Steps |
|---|---|---|---|---|
| After-work borrower | phone | borrow the ladder for tomorrow after work | gave up | 9 |
| After-work borrower | phone | offer my own drill to the street | gave up | 7 |
| Never seen it | desktop | borrow a ladder for this afternoon | gave up | 8 |
| Never seen it | desktop | book it for tomorrow instead | done | 9 |
| Never seen it | desktop | cancel the booking | done with friction | 3 |
| First-time lender | desktop | list my stud finder | done with friction | 12 |

## Batch 1. Fix first: people could not finish, or lost something

1. **Control does nothing** on `#/tool/2` (major; 2 of 3 users, 2 goals, 1 blocked; seen on desktop, phone; merged from 2 reports)
   Save for later does nothing at all: no change, no message. It only starts working after a first booking, which the screen never says.
2. **Cut off or unreachable** on `#/borrow/2` (blocker; 1 of 3 users, 1 goal, 1 blocked; seen on phone)
   On the last step the Back and Confirm booking buttons sit underneath the bottom tab bar. The summary is shown and there is nothing to tap.
   Screenshot: p2/shots/014.png
3. **Error with no way forward** on `#/borrow/2` (blocker; 1 of 3 users, 1 goal, 1 blocked; seen on desktop)
   Today is offered as a day, but confirming a booking for today ends in "Sorry, something went wrong with this booking. (E-SLOT)". Both buttons disappear.
...
## Batch 2. Fix next: finished, but it cost steps or trust
7. **Vague or misleading label** on `#/loans` (major; ...)
   The only button on a booking is a tick labelled Done. It deletes the booking at once, without asking and without undo.
...
## Not tested
- Tablet width, landscape phone, keyboard-only use and screen readers
- Real people: patience, reading speed and trust were not measured
```

（为控制篇幅，这里省略了两行表格和部分文字。）同样的内容还会写成一个自包含的 `report.html`，截图已嵌入其中。

## 示例报告

两个演示应用上基准运行生成的真实报告：[mos-ks.github.io/first-users/gallery](https://mos-ks.github.io/first-users/gallery/)。每份都是一个嵌入了截图的独立 `report.html`。

## 问题所在

这个应用是你做的，所以你无法以新鲜的眼光看它。你的 agent 也不能：让它“检查一下应用”，它会去读源码，看到处理函数存在，就报告说按钮能用。让人流失的问题不在源码里。它们在屏幕上，在完成一个目标的第三步，在手机的宽度下。

以下三个问题是以用户角色走查一个真实应用时发现的，没有一个能在代码评审中看到：一个画成对勾的归档按钮，人们把它理解为“完成”，结果它悄悄地把条目永久删除了。一个空白的首次使用界面，向新用户显示的是一条写给“一天结束时的人”的话，读起来像“这里什么都没有”。引导教程教的是应用早已不存在的布局。那次走查得出 96 条发现，整理成六个修复批次。

## 它做什么

- 挑选 **2 到 4 类用户**（或使用你提供的），并为每类用户用他们自己的话写出 **3 到 5 个目标**：“明天晚上借一把梯子”，而不是“测试预约表单”。
- 在**无头浏览器**中，按该用户的屏幕尺寸（手机 390x844 带触摸，桌面 1440x900）走完每个目标，**一次一步，只根据屏幕上的内容做决定**。走查时它不会读你的源码。
- 拒绝做真人做不到的事：点击**被截断**、被其他元素**遮住**或已禁用的控件。它会报告**点击后没有任何变化**、控制台错误和失败的请求。
- 为每个卡住的点记录**截图和到达那里的步骤**：死胡同、无效按钮、有误导的标签、丢失输入的表单、没有出路的错误、空白界面、没有反馈、无法理解的字段。
- 为每个目标给出**结论**（完成、完成但有阻力、放弃）和步数。
- 跨用户**合并重复项**，按被阻断的目标数和受影响的人数**排序**，并分成**三个修复批次**。写出 `report.html` 和 `report.md`。
- **不会在你的屏幕上打开任何东西**，只停止它自己启动的进程，除非你要求，否则只**报告而不修复**。

它与你可能已在使用的工具相比：

| | first-users | Anthropic 的 `webapp-testing` skill | 布局检查（例如 `visual-qa`） |
|---|---|---|---|
| 决定要试什么 | 是，根据角色和目标 | 否，只测你告诉它的内容 | 否，只检查你指定的界面 |
| 只根据屏幕选择步骤 | 是 | 读取 HTML 来找选择器 | 不适用 |
| 发现死胡同和有误导的流程 | 是 | 如果你写了脚本 | 否 |
| 以像素测量重叠和对齐 | 否 | 否 | 是 |
| 输出 | 带有每个目标结论的、已排序的卡住点 | 你的脚本断言了什么就是什么 | 每项通过或失败 |

它们可以配合使用：先走查，了解人们在哪里失败，再对你改动过的界面使用布局检查。

## 结果

![使用与不使用该 skill 的对比](docs/with-and-without.png)

四个任务，按人们实际输入的方式提出，每一方每个任务运行 3 次。使用全新安装的 Claude Code，和新用户拿到的一样：配置文件夹里只有登录信息，默认模型（Claude Opus 5.5），默认设置和工具，没有 CLAUDE.md，没有记忆，没有 MCP 服务器，除被测试的 skill 外没有其他 skill。每次运行都在新文件夹中开始。每一方都有 shell、文件写入和已安装的 Playwright，每个 skill 都用斜杠命令调用。在图书馆应用这一题上，Anthropic 的 [`webapp-testing`](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) skill 也参与了运行。Claude Opus 5.5 针对每个任务的固定检查项，对每个回答进行盲评。两个演示应用及其答案在 [`evals/`](evals/) 中；`check-planted.mjs` 会在真实浏览器中证实图书馆应用的每一个预设问题。

| 任务（提示词为实际输入） | first-users | 无 skill | webapp-testing |
|---|---|---|---|
| can you check toolshed/ the way real first-time users would before I show it to people? phone and laptop (10 planted problems) | **87%** (26/30) | 83% (25/30) | 未运行 |
| my friend says she couldn't borrow the ladder on her phone, she wanted it for an evening a… | **100%** (24/24) | 50% (12/24) | 未运行 |
| three of us walked the studio booking site as first-time users yesterday and dumped our no… | 100% (24/24) | 100% (24/24) | 未运行 |
| our library wants to put roombook/ online … can you try it the way real members would, on a phone and on a laptop? (8 planted problems) | **93%** (28/30) | 87% (26/30) | 77% (23/30) |
| **全部检查** | **94%** (102/108) | **81%** (87/108) | |

**帮助在哪里，不在哪里。**没有该 skill 时，Opus 也会打开无头浏览器并发现大多数预设问题：在图书馆应用上，它发现了 24 个中的 23 个，而使用该 skill 的是 22 个。该 skill 增加的是报告方式。它为每类用户的每个目标给出结论，没有它的运行在两个应用上都没有给出过。对于只有一条手机投诉的任务，单独的 Opus 在 3 次运行中都找到了被截断的晚间时段，但从未试过笔记本电脑，因此无法说明该问题只出现在手机上，也没有给出步骤、截图，也没有说明它留下了什么在运行。该 skill 在每次运行中都做到了这四点。在图书馆应用上，它还发现了一个没人预设的真实问题：周六的预约会超过关门时间。`webapp-testing` 只检查被告知要检查的内容，所以发现的问题更少（24 个中的 20 个），也没有给出结论。整理别人记下的笔记，两种方式的结果相同。有一次使用该 skill 的运行在工具借用网站的走查中触到 80 轮上限，因此失分。

**成本。**token 消耗是普通运行的 5 到 13 倍，每个浏览器任务耗时 6 到 37 分钟，而不用 skill 时是 2 到 10 分钟。

样本很小，数字只作参考。用例、提示词和检查在 [`evals/`](evals/) 中；运行器和盲评打分器在 [`evals/bench/`](evals/bench/) 中（见下文）。

## 使用

用你自己的话提出请求：

- "can you check the app the way real first-time users would before I show it to people? phone and laptop"
- "go through it as a user and tell me where people get stuck"
- "my friend says she couldn't book a slot on her phone, can you see what happens"
- "walk through signup as someone who has never seen this, then as someone coming back"
- "three of us tested it, here are our notes, what do we fix first"

或者直接调用：`/first-users`。

这些脚本也可以单独使用：

```bash
python scripts/serve.py dist --pid-file /tmp/fu/server.json           # prints the URL
node scripts/walk.mjs --session /tmp/fu/ann --viewport phone "goto:http://127.0.0.1:PORT/"
node scripts/walk.mjs --session /tmp/fu/ann "click:Book a class" "type:Your name=Ann"
python scripts/report.py /tmp/fu/findings.json --out /tmp/fu/report    # exit 1 if a goal was given up
node scripts/walk.mjs --session /tmp/fu/ann --close
python scripts/serve.py --stop /tmp/fu/server.json
```

每个脚本都有 `--help`。一次 `walk.mjs` 调用会把屏幕以文本形式打印出来，例如：

```
== step 10 · phone 390x844 · headless
actions:
  1. click:19:00 -> NOT DONE: button "19:00–21:00" is cut off (0% visible) and cannot be scrolled into view
controls on screen:
  button "08:00–10:00"
  button "12:00–14:00"
  button "Continue"
CUT OFF (in the page, but a person cannot see or reach them here):
  button "17:00–19:00"  [0% visible, clipped by <div> "Pickup time", which does not scroll]
screenshot: /tmp/fu/ann/shots/010.png
```

## 运行要求

- **Node 18.3+** 以及已有的**带 Chromium 的 Playwright**（`playwright` 或 `playwright-core`）。`walk.mjs` 依次在 `--playwright <dir>`、`PLAYWRIGHT_PATH` 和你的项目中查找。如果都没有：`npm i -D playwright && npx playwright install chromium`，或者使用已安装的 Chrome 或 Edge，加上 `--channel chrome` / `--channel msedge`。
- **Python 3.9+**（仅标准库），用于 `serve.py` 和 `report.py`。
- Windows、macOS 或 Linux。
- 一个能运行的 Web 应用：你已经在提供服务的 URL，或一个已构建的文件夹。

它绝不会做的事：

- 安装软件包或浏览器；
- 显示浏览器窗口（没有有界面的开关）；
- 在走查时读取你应用的源码；
- 打开不在你机器上的页面，或在那里提交表单，除非带有 `--allow-remote` 和 `--allow-submit`，而该 skill 只会在询问你之后才传入这两个参数；
- 输入你没有为测试提供的凭据；
- 按名称终止进程；
- 开始修复你没有要求它修复的东西。

## 自己运行测试

单元测试和端到端测试。端到端测试会驱动附带的演示应用，并断言全部十个预设问题；它需要 Node 和 Playwright，否则会被跳过：

```bash
python -m unittest discover -s scripts/tests -v
node --test scripts/tests/walk-lib.test.mjs
```

如果 Playwright 不在当前项目中，请设置 `PLAYWRIGHT_PATH`。端到端测试大约需要两分钟。

评测用例（`evals/` 中有 6 个用例，每个都在有和没有该 skill 的情况下运行；加上 `--compare <skill folder>` 可把其他 skill 作为额外的对照方运行）。这些是通过 `claude -p` 进行的真实模型运行，会消耗你的订阅额度或 API key。五个浏览器用例需要机器上有 Node 和 Playwright（如果不在默认位置，请设置 `PLAYWRIGHT_PATH`）；没有它们时，每一方都只能读源码。`findings-to-fix-batches` 是只读的。

```bash
BENCH_CONFIG_DIR=~/.claude-fresh python evals/bench/run.py . --cases walk-the-demo-app one-goal-on-a-phone findings-to-fix-batches library-rooms-held-out first-run-looks-broken chores-claims-wrong --runs 3 --out bench-runs --invoke --fresh --timeout 3600
python evals/bench/grade.py . bench-runs && python evals/bench/summarize.py bench-runs
```

`--fresh` 会运行全新安装的 Claude Code（先用 `CLAUDE_CONFIG_DIR=~/.claude-fresh claude` 登录一次，然后 `/login`），上面的结果就是这样得到的；不带它时，运行器使用你自己的登录，只用 Sonnet 5.5 和项目设置。`run.py --shell PowerShell` 会让双方都使用 PowerShell 而不是 Bash。在 macOS 和 Linux 上，`claude plugin eval . --scaffold --allow-tools Bash Write` 也会运行同样的用例。四个演示应用的答案是 [`evals/walk-the-demo-app/PLANTED.md`](evals/walk-the-demo-app/PLANTED.md)、[`evals/library-rooms-held-out/PLANTED.md`](evals/library-rooms-held-out/PLANTED.md)、[`evals/first-run-looks-broken/PLANTED.md`](evals/first-run-looks-broken/PLANTED.md) 和 [`evals/chores-claims-wrong/PLANTED.md`](evals/chores-claims-wrong/PLANTED.md)；`node evals/library-rooms-held-out/check-planted.mjs`、`node evals/first-run-looks-broken/check-planted.mjs` 和 `node evals/chores-claims-wrong/check-planted.mjs` 会在真实浏览器中检查后三个应用的预设问题。

## 局限

- **模拟用户不是真实用户。**情绪、耐心、阅读速度、信任和无障碍需求都没有被测量。用它来决定看哪里、先修什么，然后再观察真人。
- **登录墙需要测试凭据。**没有凭据时，走查会停在登录墙前并说明这一点。
- **不覆盖原生移动应用。**这里的手机是带触摸和手机 user agent 的 390x844 Chromium：没有屏幕键盘，没有刘海，也没有 Safari。
- **仅用 canvas 和 WebGL 的界面**几乎没有文本，也很少有可按名称操作的控件。
- **不是无障碍审计。**它会注意到没有可读名称的控件，仅此而已。
- **在自己会变化的页面上（时钟、轮播），无法判断“没有变化”。**走查器会说明这一点，由截图来判断。
- **仅悬停才出现的菜单**不会被打开。如果浏览器进程在走查中途重启，`sessionStorage` 不会恢复。
- **重复项按措辞合并。**同一界面上用几乎相同的话描述的两个不同问题可能被合并；该 skill 会告诉 agent 去检查并改写。
- 在 Windows 11、Node 24 和 Playwright 1.64 上测试（截至 2026-11）。这些脚本只使用跨平台 API，但未在 macOS 和 Linux 上验证。
- 走查由模型及其判断完成。两次运行不会找到完全相同的列表。

## 许可证

MIT。见 [LICENSE](LICENSE)。
