# first-users

初めて使う人と同じやり方で、スマホとノートPCの両方でウェブアプリを使い、実際の人が使う前に、どこで詰まるかを教える Claude Code スキルです。

[English](README.md) | [中文](README.zh.md) | 日本語 | [한국어](README.ko.md)

## インストール

Claude Code ではプラグインとして入れます。

```
/plugin marketplace add mos-ks/first-users
/plugin install first-users@first-users
```

Claude Code、Codex、Cursor など、スキルを読み込むそのほかのエージェントには、[skills CLI](https://github.com/vercel-labs/skills) を使います。

```
npx skills add mos-ks/first-users
```

スキルフォルダに clone することもできます。

```
git clone https://github.com/mos-ks/first-users ~/.claude/skills/first-users
```

Windows PowerShell では clone 先は `$HOME\.claude\skills\first-users` です。1つのプロジェクトだけで使う場合は、そのリポジトリ内の `.claude/skills/first-users` を使います。インストール後は新しいセッションを始めてください。新しいユーザーのようにアプリを試してほしいと頼むと Claude がスキルを読み込みます。`/first-users` で直接呼び出すこともできます。Node.js と Playwright が必要です。[README.md の Requirements](README.md#requirements) を参照してください。


実行すると、次のようなレポートが返ります。これは [`evals/`](evals/) に同梱したデモアプリ(意図的に10個の問題を仕込んだ小さな道具貸し出しサイト)での実行から取った、実際の `report.md` の抜粋です。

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

(長さの都合で、表の2行といくつかの行を省いています。)同じ内容は、スクリーンショットを埋め込んだ1つの自己完結した `report.html` としても出力されます。

## レポート例

2 つのデモアプリでのベンチマーク実行から生成された実際のレポート：[mos-ks.github.io/first-users/gallery](https://mos-ks.github.io/first-users/gallery/)。どれもスクリーンショットを埋め込んだ単体の `report.html` です。

## 課題

作った本人には、画面を新鮮な目で見ることができません。エージェントも同じです。「アプリを確認して」と頼まれると、ソースを読み、ハンドラーがあることを確かめて、ボタンは動くと報告します。人が離脱する問題はソースの中にはありません。ゴールまでの3歩目、スマホの幅の画面の上にあります。

実際のアプリをペルソナとして歩いて見つかった3つの例です。どれもコードレビューでは見えませんでした。チェックマークの形をしたアーカイブボタンは、人には「完了」と読めましたが、実際にはその項目を黙って完全に削除しました。空の初回画面は、一日を終えた人向けのメッセージで新規ユーザーを迎え、「何もない」と読まれました。オンボーディングのツアーは、アプリにもう存在しないレイアウトを教えていました。この歩き回りで96件の指摘が出て、6つの修正バッチになりました。

## できること

- **2から4種類のユーザー**を選び(自分で指定することもできます)、それぞれに**本人の言葉で3から5個のゴール**を書きます。「予約フォームをテストする」ではなく、「明日の夕方に脚立を借りる」のような形です。
- 各ゴールを、そのユーザーの画面サイズ(タッチ付きの phone 390x844、desktop 1440x900)の**ヘッドレスブラウザ**で歩きます。**1ステップずつ、画面に見えているものだけから判断します**。歩いている間はソースを読みません。
- 人にできないことはしません。**見切れている**、ほかの要素に**覆われている**、無効になっているコントロールはタップしません。**クリックしても何も変わらなかった**こと、コンソールエラー、失敗したリクエストは報告します。
- 詰まった箇所ごとに、**スクリーンショットとそこに至った手順**を記録します。行き止まり、動かないボタン、誤解を招くラベル、入力が消えるフォーム、先に進めないエラー、空の画面、フィードバックなし、説明のない項目などです。
- ゴールごとに**判定**(完了、摩擦ありで完了、断念)とステップ数を付けます。
- ユーザーをまたぐ**重複をまとめ**、ブロックされたゴールと影響を受けた人数で**順位付け**し、**3つの修正バッチ**に分けます。`report.html` と `report.md` を書き出します。
- **画面には何も開きません**。自分で起動したプロセスだけを止め、頼まれない限り修正せず**報告するだけ**です。

すでにお使いかもしれないものとの比較です。

| | first-users | Anthropic の `webapp-testing` スキル | レイアウトチェック(例: `visual-qa`) |
|---|---|---|---|
| 何を試すか決める | はい。ペルソナとゴールから | いいえ。指示されたものをテストする | いいえ。指定した画面をチェックする |
| 画面だけからステップを選ぶ | はい | セレクターを見つけるために HTML を読む | 該当なし |
| 行き止まりと誤解を招く流れを見つける | はい | スクリプトに書けば | いいえ |
| 重なりと整列をピクセルで測る | いいえ | いいえ | はい |
| 出力 | 詰まった箇所の順位付けと、ゴールごとの判定 | スクリプトがアサートしたもの | 項目ごとの合格か不合格 |

併用できます。まず歩いて人がどこで失敗するかを知り、そのあと変更した画面にレイアウトチェックをかけます。

## 結果

![スキルありとなしの比較](docs/with-and-without.png)

人が入力する形の4つのタスクを、各側で3回ずつ実行しました。新しいユーザーが手に入れるのと同じ、新規の Claude Code インストールです。設定フォルダにはログイン情報だけがあり、デフォルトのモデル(Claude Opus 5.5)、デフォルトの設定とツールを使い、CLAUDE.md、メモリ、MCP サーバーはなく、テスト対象以外のスキルもありません。どの実行も新しいフォルダで始めました。どの側にもシェル、ファイル書き込み、インストール済みの Playwright があり、各スキルはスラッシュコマンドで呼び出しました。図書室アプリでは、Anthropic の [`webapp-testing`](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) スキルも実行しました。Claude Opus 5.5 が、タスクごとに固定したチェックに対して、すべての回答をブラインドで採点しました。2つのデモアプリとその答えは [`evals/`](evals/) にあります。`check-planted.mjs` は、図書室アプリに仕込んだ問題をすべて実際のブラウザで確認します。

| タスク(入力されたとおりのプロンプト) | first-users | スキルなし | webapp-testing |
|---|---|---|---|
| can you check toolshed/ the way real first-time users would before I show it to people? phone and laptop (10 planted problems) | **87%** (26/30) | 83% (25/30) | 未実施 |
| my friend says she couldn't borrow the ladder on her phone, she wanted it for an evening a… | **100%** (24/24) | 50% (12/24) | 未実施 |
| three of us walked the studio booking site as first-time users yesterday and dumped our no… | 100% (24/24) | 100% (24/24) | 未実施 |
| our library wants to put roombook/ online … can you try it the way real members would, on a phone and on a laptop? (8 planted problems) | **93%** (28/30) | 87% (26/30) | 77% (23/30) |
| **全チェック** | **94%** (102/108) | **81%** (87/108) | |

**効果が出るところと、出ないところ。** スキルなしの Opus でも、すでにヘッドレスブラウザを開いて仕込んだ問題の大半を見つけます。図書室アプリでは、スキルの22個に対して24個中23個を見つけました。スキルが加えるのは報告のしかたです。ユーザーの種類ごとにゴールの判定を付けます。これはどちらのアプリでも、スキルなしの実行には1回もありませんでした。スマホについての1件の苦情では、スキルなしの Opus は夕方の時間帯が見切れていることを3回すべてで見つけましたが、ノートPCは一度も試さなかったため、不具合がスマホだけのものだとは言えず、手順もスクリーンショットも、起動したままにしたものについての記述もありませんでした。スキルありの実行は、毎回この4つをすべて行いました。図書室アプリでは、誰も仕込んでいない本物の問題も見つけました。閉館時刻を過ぎる土曜の予約です。`webapp-testing` は指示されたことをチェックするため、見つけた問題は少なく(24個中20個)、判定も付きませんでした。他の人が取ったメモの整理は、どちらでも同じ結果でした。toolshed の歩き回りでスキルを使った実行の1回は、80ターンの上限に達して点を落としました。

**コスト。** 通常の実行の5から13倍のトークンで、ブラウザを使うタスク1つあたり、スキルなしの2から10分に対して6から37分かかります。

サンプルは小さいので、数字は傾向として読んでください。ケース、プロンプト、チェックは [`evals/`](evals/) に、実行スクリプトとブラインド採点は [`evals/bench/`](evals/bench/) にあります(下記参照)。

## 使い方

ふだんの言葉で頼みます。

- "can you check the app the way real first-time users would before I show it to people? phone and laptop"
- "go through it as a user and tell me where people get stuck"
- "my friend says she couldn't book a slot on her phone, can you see what happens"
- "walk through signup as someone who has never seen this, then as someone coming back"
- "three of us tested it, here are our notes, what do we fix first"

`/first-users` で直接呼び出すこともできます。

スクリプトは単体でも使えます。

```bash
python scripts/serve.py dist --pid-file /tmp/fu/server.json           # prints the URL
node scripts/walk.mjs --session /tmp/fu/ann --viewport phone "goto:http://127.0.0.1:PORT/"
node scripts/walk.mjs --session /tmp/fu/ann "click:Book a class" "type:Your name=Ann"
python scripts/report.py /tmp/fu/findings.json --out /tmp/fu/report    # exit 1 if a goal was given up
node scripts/walk.mjs --session /tmp/fu/ann --close
python scripts/serve.py --stop /tmp/fu/server.json
```

どれにも `--help` があります。`walk.mjs` を1回呼ぶと、画面がテキストで出力されます。たとえば次のとおりです。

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

## 要件

- **Node 18.3+** と、Chromium 入りの既存の **Playwright**(`playwright` または
  `playwright-core`)。`walk.mjs` は `--playwright <dir>`、次に `PLAYWRIGHT_PATH`、
  次にプロジェクト内の順に探します。どれもない場合は、`npm i -D playwright && npx playwright install chromium` を実行するか、
  インストール済みの Chrome または Edge を `--channel chrome` / `--channel msedge` で使います。
- `serve.py` と `report.py` 用の **Python 3.9+**(標準ライブラリのみ)。
- Windows、macOS、Linux。
- 動くウェブアプリ。すでに配信している URL か、ビルド済みのフォルダ。

このスキルが決してしないこと:

- パッケージやブラウザのインストール。
- ブラウザウィンドウの表示(ウィンドウ付きにするスイッチはありません)。
- 歩いている間にアプリのソースを読むこと。
- 手元のマシンにないページを開くこと、そこでフォームを送信すること。`--allow-remote` と
  `--allow-submit` が必要で、スキルはあなたに確認したあとでしかこれらを渡しません。
- テスト用に渡していない認証情報の入力。
- 名前を指定してのプロセスの強制終了。
- 頼まれていない修正を始めること。

## テストを自分で実行する

ユニットテストとエンドツーエンドテストです。エンドツーエンドテストは同梱のデモアプリを動かし、仕込んだ10個の問題をすべて検証します。Node と Playwright が必要で、なければスキップされます。

```bash
python -m unittest discover -s scripts/tests -v
node --test scripts/tests/walk-lib.test.mjs
```

Playwright が現在のプロジェクトにない場合は `PLAYWRIGHT_PATH` を設定してください。エンドツーエンドテストには約2分かかります。

評価ケース(`evals/` に6件。それぞれスキルありとなしで実行します。`--compare <skill folder>` を加えると、ほかのスキルを追加の側として実行できます)。これらは `claude -p` を通した実際のモデル実行で、お使いのプランまたは API キーに課金されます。ブラウザを使う5つのケースには、マシンに Node と Playwright が必要です(デフォルトの場所にない場合は `PLAYWRIGHT_PATH`)。ないと、どの側もソースを読むことしかできません。`findings-to-fix-batches` は読み取り専用です。

```bash
BENCH_CONFIG_DIR=~/.claude-fresh python evals/bench/run.py . --cases walk-the-demo-app one-goal-on-a-phone findings-to-fix-batches library-rooms-held-out first-run-looks-broken chores-claims-wrong --runs 3 --out bench-runs --invoke --fresh --timeout 3600
python evals/bench/grade.py . bench-runs && python evals/bench/summarize.py bench-runs
```

`--fresh` は新規の Claude Code インストールで実行します(`CLAUDE_CONFIG_DIR=~/.claude-fresh claude` で一度ログインし、`/login` を実行)。上の結果はこの設定で取りました。`--fresh` を付けないと、ご自身のログインで Sonnet 5.5 を使い、プロジェクト設定だけを読み込みます。`run.py --shell PowerShell` を使うと、両方の側に Bash の代わりに PowerShell を与えます。macOS と Linux では、`claude plugin eval . --scaffold --allow-tools Bash Write` でも同じケースを実行できます。4つのデモアプリの答えは
[`evals/walk-the-demo-app/PLANTED.md`](evals/walk-the-demo-app/PLANTED.md)、[`evals/library-rooms-held-out/PLANTED.md`](evals/library-rooms-held-out/PLANTED.md)、[`evals/first-run-looks-broken/PLANTED.md`](evals/first-run-looks-broken/PLANTED.md)、[`evals/chores-claims-wrong/PLANTED.md`](evals/chores-claims-wrong/PLANTED.md) にあります。`node evals/library-rooms-held-out/check-planted.mjs`、`node evals/first-run-looks-broken/check-planted.mjs`、`node evals/chores-claims-wrong/check-planted.mjs` は、2つ目から4つ目のアプリに仕込んだ問題を実際のブラウザで確認します。

## 限界

- **シミュレートしたユーザーは実際のユーザーではありません。** 感情、忍耐、読む速さ、信頼、アクセシビリティのニーズは測っていません。どこを見るか、何から直すかを決めるために使い、そのあとで実際の人を観察してください。
- **ログインの壁にはテスト用の認証情報が必要です。** ない場合、歩き回りは壁で止まり、そう報告します。
- **ネイティブのモバイルアプリは対象外です。** スマホは、タッチとスマホの User-Agent を備えた 390x844 の Chromium です。画面上のキーボード、ノッチ、Safari はありません。
- **Canvas だけ、または WebGL だけのインターフェース**は、テキストと名前で操作できるコントロールが少なくなります。
- **アクセシビリティ監査ではありません。** 読める名前のないコントロールには気づきますが、それ以外はほとんど見ません。
- **ひとりでに変わるページ(時計、カルーセル)では、「何も変わらなかった」は判断できません。** ウォーカーはそう伝え、スクリーンショットで判断します。
- **ホバーだけで開くメニュー**は開きません。歩いている途中でブラウザのプロセスを再起動すると、`sessionStorage` は復元されません。
- **重複は文言でまとめます。** 同じ画面にある2つの別の問題が、ほぼ同じ言葉で書かれていると、まとめられることがあります。スキルはエージェントに、確認して書き直すよう指示します。
- Windows 11、Node 24、Playwright 1.64 でテストしました(2026-11 時点)。スクリプトはクロスプラットフォームの API だけを使いますが、macOS と Linux での実行は確認していません。
- 歩くのはモデルとその判断です。2回実行しても、まったく同じ一覧にはなりません。

## ライセンス

MIT。[LICENSE](LICENSE) を参照してください。
