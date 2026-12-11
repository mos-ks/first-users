# first-users

첫 사용자가 하듯이 휴대폰과 노트북에서 웹 앱을 써 보고, 실제 사람들이 쓰기 전에 어디서 막히는지 알려 주는 Claude Code 스킬입니다.

[English](README.md) | [中文](README.zh.md) | [日本語](README.ja.md) | 한국어

## 설치

Claude Code에서 플러그인으로 설치합니다.

```
/plugin marketplace add mos-ks/first-users
/plugin install first-users@first-users
```

Claude Code, Codex, Cursor 등 스킬을 읽는 다른 에이전트에서는 [skills CLI](https://github.com/vercel-labs/skills)로 설치합니다.

```
npx skills add mos-ks/first-users
```

또는 스킬 폴더에 직접 클론합니다.

```
git clone https://github.com/mos-ks/first-users ~/.claude/skills/first-users
```

Windows PowerShell에서 클론 대상은 `$HOME\.claude\skills\first-users`입니다. 한 프로젝트에만 설치하려면 해당 저장소 안의 `.claude/skills/first-users`를 사용합니다. 설치 후에는 새 세션을 시작하세요. 새 사용자처럼 앱을 써 보라고 요청하면 Claude가 스킬을 로드하며, `/first-users`로 직접 호출할 수도 있습니다. Node.js와 Playwright가 필요합니다. [요구 사항](#요구-사항)을 참조하세요.


결과물은 이런 모습입니다. [`evals/`](evals/)에 들어 있는 데모 앱(문제 열 개를 심어 둔 작은 공구 대여 사이트)으로 실행해서 얻은 `report.md`의 실제 발췌입니다.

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

(표 두 행과 일부 줄은 길이 때문에 생략했습니다.) 같은 내용이 스크린샷이 포함된
독립형 `report.html` 하나로도 작성됩니다.

## 보고서 예시

두 데모 앱에서 벤치마크를 실행해 나온 실제 보고서: [mos-ks.github.io/first-users/gallery](https://mos-ks.github.io/first-users/gallery/). 각각 스크린샷이 포함된 독립 실행형 `report.html` 파일입니다.

## 문제

직접 만들었기 때문에 처음 보는 눈으로 볼 수 없습니다. 에이전트도 마찬가지입니다. "앱을 확인해 줘"라고 하면 소스를 읽고, 핸들러가 있다는 것을 확인하고, 버튼이 동작한다고 보고합니다. 사람들을 놓치게 만드는 문제는 소스에 없습니다. 목표를 세 단계쯤 진행한 화면에, 휴대폰 너비에서 나타납니다.

실제 앱 하나를 페르소나로 돌아보고 찾은 세 가지는 코드 리뷰로는 보이지 않았습니다. 체크 표시로 그려진 보관 버튼을 사람들은 "완료"로 읽었는데, 이 버튼은 항목을 조용히 영구 삭제했습니다. 비어 있는 첫 실행 화면은 하루를 마친 사람을 위한 문구로 새 사용자를 맞이했고, "여기엔 아무것도 없다"로 읽혔습니다. 온보딩 투어는 앱에 더 이상 없는 레이아웃을 가르쳤습니다. 이 점검에서 발견 사항 96개가 나왔고, 이는 여섯 개의 수정 묶음이 되었습니다.

## 하는 일

- **2~4가지 유형의 사용자**를 고르고(직접 정한 사용자도 가능), 각자 **자기 말로 된 목표를 3~5개** 씁니다. "test the booking form"이 아니라 "borrow a ladder for tomorrow evening" 같은 식입니다.
- 모든 목표를 그 사용자의 화면 크기(터치가 있는 휴대폰 390x844, 데스크톱 1440x900)의 **헤드리스 브라우저**에서 **한 번에 한 단계씩, 화면에 보이는 것만으로 판단하며** 진행합니다. 진행 중에는 소스를 읽지 않습니다.
- 사람이 할 수 없는 일은 하지 않습니다. **잘려 있거나**, 다른 요소에 **가려졌거나**, 비활성화된 컨트롤은 누르지 않습니다. **클릭해도 아무것도 바뀌지 않은 경우**, 콘솔 오류, 실패한 요청은 보고합니다.
- 막힌 지점마다 **스크린샷과 거기까지의 단계**를 기록합니다. 막다른 길, 동작하지 않는 버튼, 오해를 부르는 라벨, 입력을 잃는 폼, 진행할 방법이 없는 오류, 빈 화면, 피드백 없음, 설명 없는 필드가 해당합니다.
- 목표마다 **판정**(완료, 불편을 겪고 완료, 포기)과 단계 수를 냅니다.
- 사용자 간 **중복을 합치고**, 막힌 목표 수와 영향받은 사람 수로 **순위를 매겨** **세 개의 수정 묶음**으로 나눕니다. `report.html`과 `report.md`를 씁니다.
- **화면에 아무것도 열지 않고**, 직접 시작한 프로세스만 종료하며, 요청하지 않으면 고치지 않고 **보고만** 합니다.

이미 쓰고 계신 것과 비교하면 다음과 같습니다.

| | first-users | Anthropic의 `webapp-testing` 스킬 | 레이아웃 검사(예: `visual-qa`) |
|---|---|---|---|
| 무엇을 시도할지 정함 | 예, 페르소나와 목표에서 | 아니요, 지시받은 것을 테스트 | 아니요, 지정한 화면을 검사 |
| 화면만 보고 단계를 선택 | 예 | HTML을 읽어 셀렉터를 찾음 | 해당 없음 |
| 막다른 길과 오해를 부르는 흐름을 찾음 | 예 | 스크립트로 짜 주면 | 아니요 |
| 겹침과 정렬을 픽셀 단위로 측정 | 아니요 | 아니요 | 예 |
| 출력 | 목표별 판정이 붙은, 순위가 매겨진 막힌 지점 | 스크립트가 단언하는 것 | 항목별 통과 또는 실패 |

서로 보완됩니다. 먼저 돌아보며 사람들이 어디서 실패하는지 알아낸 다음, 바꾼 화면에 레이아웃 검사를 쓰세요.

## 결과

![스킬을 쓴 경우와 쓰지 않은 경우](docs/with-and-without.png)

사람들이 입력하는 형태의 작업 네 개를, 조건마다 3번씩 실행했습니다. 새 사용자가 받는 그대로의 깨끗한 Claude Code 설치입니다. 설정 폴더에는 로그인 정보만 있고, 기본 모델(Claude Opus 5.5), 기본 설정과 도구를 쓰며, CLAUDE.md도 메모리도 MCP 서버도 없고, 시험 대상 스킬 외에는 스킬이 없습니다. 모든 실행은 새 폴더에서 시작합니다. 모든 조건에 셸, 파일 쓰기, 설치된 Playwright가 있었고, 각 스킬은 슬래시 명령으로 호출했습니다. 도서관 앱에서는 Anthropic의 [`webapp-testing`](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) 스킬도 함께 실행했습니다. Claude Opus 5.5가 작업별로 고정된 검사에 따라 모든 답변을 블라인드로 채점했습니다. 두 데모 앱과 정답 키는 [`evals/`](evals/)에 있습니다. `check-planted.mjs`는 도서관 앱에 심은 문제를 모두 실제 브라우저에서 입증합니다.

| 작업(입력한 그대로의 프롬프트) | first-users | 스킬 없음 | webapp-testing |
|---|---|---|---|
| can you check toolshed/ the way real first-time users would before I show it to people? phone and laptop (10 planted problems) | **87%** (26/30) | 83% (25/30) | 실행 안 함 |
| my friend says she couldn't borrow the ladder on her phone, she wanted it for an evening a… | **100%** (24/24) | 50% (12/24) | 실행 안 함 |
| three of us walked the studio booking site as first-time users yesterday and dumped our no… | 100% (24/24) | 100% (24/24) | 실행 안 함 |
| our library wants to put roombook/ online … can you try it the way real members would, on a phone and on a laptop? (8 planted problems) | **93%** (28/30) | 87% (26/30) | 77% (23/30) |
| **전체 검사** | **94%** (102/108) | **81%** (87/108) | |

**도움이 되는 곳과 그렇지 않은 곳.** 스킬이 없는 Opus도 이미 헤드리스 브라우저를 열어 심어 둔 문제 대부분을 찾습니다. 도서관 앱에서는 스킬의 22개에 비해 24개 중 23개를 찾았습니다. 스킬이 더해 주는 것은 보고 방식입니다. 사용자 유형별로 목표마다 판정을 주는데, 스킬 없는 실행은 두 앱 어디서도 이를 주지 않았습니다. 휴대폰 하나에 대한 불만 한 건에서, Opus 단독은 잘려 있는 저녁 시간대를 3번 모두 찾았지만 노트북은 시도하지 않아서 문제가 휴대폰에만 있다고 말하지 못했고, 단계도 스크린샷도 남기지 않았으며 무엇을 켜 둔 채인지도 말하지 않았습니다. 스킬은 이 네 가지를 매번 했습니다. 도서관 앱에서는 아무도 심지 않은 실제 문제도 찾았습니다. 마감 시간을 넘기는 토요일 예약입니다. `webapp-testing`은 지시받은 것만 확인하므로 찾은 문제가 더 적었고(24개 중 20개) 판정도 주지 않았습니다. 다른 사람이 쓴 메모를 정리하는 작업은 어느 쪽이든 결과가 같습니다. toolshed 점검에서 스킬 실행 하나는 80턴 한도에 걸려 점수를 잃었습니다.

**비용.** 일반 실행의 5~13배 토큰을 쓰고, 브라우저 작업 하나에 스킬 없이 2~10분 걸리는 것이 6~37분 걸립니다.

표본이 작으므로 숫자는 방향을 보여 주는 정도로 읽으세요. 사례, 프롬프트, 검사는 [`evals/`](evals/)에, 러너와 블라인드 채점기는 [`evals/bench/`](evals/bench/)에 있습니다(아래 참조).

## 사용법

평소 쓰는 말로 요청하세요.

- "can you check the app the way real first-time users would before I show it to people? phone and laptop"
- "go through it as a user and tell me where people get stuck"
- "my friend says she couldn't book a slot on her phone, can you see what happens"
- "walk through signup as someone who has never seen this, then as someone coming back"
- "three of us tested it, here are our notes, what do we fix first"

또는 `/first-users`로 직접 호출하세요.

스크립트는 단독으로도 동작합니다.

```bash
python scripts/serve.py dist --pid-file /tmp/fu/server.json           # prints the URL
node scripts/walk.mjs --session /tmp/fu/ann --viewport phone "goto:http://127.0.0.1:PORT/"
node scripts/walk.mjs --session /tmp/fu/ann "click:Book a class" "type:Your name=Ann"
python scripts/report.py /tmp/fu/findings.json --out /tmp/fu/report    # exit 1 if a goal was given up
node scripts/walk.mjs --session /tmp/fu/ann --close
python scripts/serve.py --stop /tmp/fu/server.json
```

각각 `--help`가 있습니다. `walk.mjs`를 한 번 호출하면 화면이 텍스트로 출력됩니다. 예를 들면 다음과 같습니다.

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

## 요구 사항

- **Node 18.3+**와 이미 설치된 **Chromium이 있는 Playwright**(`playwright` 또는
  `playwright-core`). `walk.mjs`는 `--playwright <dir>`, 그다음 `PLAYWRIGHT_PATH`,
  그다음 프로젝트에서 찾습니다. 없다면 `npm i -D playwright && npx playwright install chromium`을 실행하거나,
  설치된 Chrome 또는 Edge를 `--channel chrome` / `--channel msedge`로 사용하세요.
- `serve.py`와 `report.py`를 위한 **Python 3.9+**(표준 라이브러리만 사용).
- Windows, macOS 또는 Linux.
- 실행되는 웹 앱: 이미 서빙 중인 URL 또는 빌드된 폴더.

절대 하지 않는 일은 다음과 같습니다.

- 패키지나 브라우저 설치
- 브라우저 창 표시(창을 띄우는 스위치가 없습니다)
- 진행 중에 앱의 소스 읽기
- 내 컴퓨터에 없는 페이지를 열거나 거기에 폼을 제출하는 일. `--allow-remote`와 `--allow-submit`이 있어야 하며, 스킬은 먼저 물어본 뒤에만 이를 넘깁니다.
- 테스트용으로 받지 않은 자격 증명 입력
- 이름으로 프로세스 종료
- 요청하지 않은 수정 시작

## 직접 테스트 실행하기

단위 테스트와 엔드투엔드 테스트입니다. 엔드투엔드 테스트는 포함된 데모 앱을 구동해 심어 둔 문제 열 개를 모두 단언하며, Node와 Playwright가 필요하고 없으면 건너뜁니다.

```bash
python -m unittest discover -s scripts/tests -v
node --test scripts/tests/walk-lib.test.mjs
```

Playwright가 현재 프로젝트에 없으면 `PLAYWRIGHT_PATH`를 설정하세요. 엔드투엔드 테스트는 약 2분 걸립니다.

평가 사례(`evals/`의 6개 사례를 각각 스킬 있이, 없이 실행합니다. `--compare <skill folder>`를 추가하면 다른 스킬을 추가 조건으로 실행합니다). 이들은 `claude -p`를 통한 실제 모델 실행이므로 요금제나 API 키에 과금됩니다. 브라우저 사례 다섯 개에는 컴퓨터에 Node와 Playwright가 필요합니다(기본 위치에 없으면 `PLAYWRIGHT_PATH`). 없으면 모든 조건이 소스만 읽을 수 있습니다. `findings-to-fix-batches`는 읽기 전용입니다.

```bash
BENCH_CONFIG_DIR=~/.claude-fresh python evals/bench/run.py . --cases walk-the-demo-app one-goal-on-a-phone findings-to-fix-batches library-rooms-held-out first-run-looks-broken chores-claims-wrong --runs 3 --out bench-runs --invoke --fresh --timeout 3600
python evals/bench/grade.py . bench-runs && python evals/bench/summarize.py bench-runs
```

`--fresh`는 깨끗한 Claude Code 설치로 실행하며(`CLAUDE_CONFIG_DIR=~/.claude-fresh claude`로 한 번 로그인한 뒤 `/login`), 위 결과가 이 방식을 썼습니다. 이 옵션이 없으면 러너는 Sonnet 5.5와 프로젝트 설정만으로 본인 로그인을 사용합니다. `run.py --shell PowerShell`은 양쪽 조건에 Bash 대신 PowerShell을 줍니다. macOS와 Linux에서는 `claude plugin eval . --scaffold --allow-tools Bash Write`로도 같은 사례를 실행할 수 있습니다. 네 데모 앱의 정답 키는
[`evals/walk-the-demo-app/PLANTED.md`](evals/walk-the-demo-app/PLANTED.md), [`evals/library-rooms-held-out/PLANTED.md`](evals/library-rooms-held-out/PLANTED.md), [`evals/first-run-looks-broken/PLANTED.md`](evals/first-run-looks-broken/PLANTED.md), [`evals/chores-claims-wrong/PLANTED.md`](evals/chores-claims-wrong/PLANTED.md)입니다. `node evals/library-rooms-held-out/check-planted.mjs`, `node evals/first-run-looks-broken/check-planted.mjs`, `node evals/chores-claims-wrong/check-planted.mjs`는 두 번째부터 네 번째 앱에 심은 문제를 실제 브라우저에서 확인합니다.

## 한계

- **시뮬레이션된 사용자는 실제 사용자가 아닙니다.** 감정, 인내심, 읽는 속도, 신뢰, 접근성 요구는 측정하지 않습니다. 어디를 볼지, 무엇을 먼저 고칠지 정하는 데 쓰고, 그다음에 실제 사람이 쓰는 모습을 지켜보세요.
- **로그인 벽에는 테스트용 자격 증명이 필요합니다.** 없으면 돌아보기가 벽에서 멈추고 그렇게 알립니다.
- **네이티브 모바일 앱은 다루지 않습니다.** 휴대폰은 터치와 휴대폰 사용자 에이전트가 있는 390x844의 Chromium입니다. 화면 키보드도, 노치도, Safari도 없습니다.
- **캔버스 전용 및 WebGL 인터페이스**는 이름으로 다룰 텍스트와 컨트롤이 거의 없습니다.
- **접근성 감사가 아닙니다.** 읽을 수 있는 이름이 없는 컨트롤은 알아차리지만, 그 외에는 거의 없습니다.
- **스스로 바뀌는 페이지(시계, 캐러셀)에서는 "아무것도 바뀌지 않음"을 판단할 수 없습니다.** 돌아보는 쪽이 그렇게 알려 주며, 스크린샷으로 판단합니다.
- **호버로만 열리는 메뉴**는 열지 않습니다. 돌아보는 도중 브라우저 프로세스를 다시 시작하면 `sessionStorage`는 복원되지 않습니다.
- **중복은 표현으로 합쳐집니다.** 한 화면의 서로 다른 두 문제를 거의 같은 말로 설명하면 합쳐질 수 있습니다. 스킬은 에이전트에게 확인하고 표현을 고치라고 지시합니다.
- Windows 11, Node 24, Playwright 1.64에서 테스트했습니다(2026-11 기준). 스크립트는 크로스 플랫폼 API만 쓰지만, macOS와 Linux 실행은 확인하지 못했습니다.
- 돌아보는 일은 모델과 그 판단이 합니다. 두 번 실행해도 정확히 같은 목록을 찾지는 못합니다.

## 라이선스

MIT. [LICENSE](LICENSE)를 참조하세요.
