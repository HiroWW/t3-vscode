# T3 VSCode

This is an unofficial fork of [T3 VSCode](https://github.com/busFred/t3-vscode). The fork's latest changes are on `main`.

## Install this fork

1. Download the `.vsix` file from the [latest fork release](https://github.com/HiroWW/t3-vscode/releases/latest).
2. In VS Code, run **Extensions: Install from VSIX...** and select the downloaded file.
3. Run **Developer: Reload Window**.

For Remote SSH, install from the SSH-connected window and confirm that the extension is installed on the SSH host. T3 Code and provider sign-in are required separately.

This fork uses the same extension ID as upstream. Turn off automatic updates for this extension to keep the fork installed, and get future fork updates from the Releases page. Each release includes a feature summary, requirements and a SHA-256 checksum.

## What's different in this fork

- **Composer** — Enter inserts a new line, Ctrl+Enter sends or queues a message, and Tab accepts suggestions. The resized composer height stays with its editor tab when you switch tabs.
- **Chat width** — Chat expands to fill the editor by default. Turn off **Full Width Chat** in VS Code settings to return to a centered column.
- **File links** — Common image formats open in a dedicated preview over Remote SSH too. PDF links without a line number use VS Code's configured viewer. Text links can jump to a line or range.
- **Account & Usage** — The sidebar shows Claude, Antigravity (AGV), and Codex together by default and refreshes while the panel is visible. The status bar pins those three providers by default in pooled mode. When T3 supplies no AGV quota figures, the extension uses the local signed-in `agy` CLI's `/usage` JSON report to show Gemini and Claude/GPT five-hour and weekly limits. This requires `agy` 1.1.11 or later with the default personal Google sign-in on the extension host. Remote SSH runs this check on the SSH host. Paired machines, custom ACP executables and per-instance environment overrides use their server's quota reports.
- **Provider marks and status colors** — Claude uses its orange mark, OpenAI uses green, and Antigravity uses its original multicolor mark in the webview. Working is blue, Waiting is amber, and Done is green, including selected sessions.

Follow the [development and packaging instructions](docs/development.md#build-a-vsix) to build the fork's VSIX from `main`.

## Bringing in upstream changes

In a clone of this fork, `origin` points to the fork. Add the original repository as `upstream` once.

```sh
git remote add upstream https://github.com/busFred/t3-vscode.git
```

Start each update from the fork's current `main` and merge the original repository on a temporary branch. This keeps both histories so Git can find the right merge base for the next update.

```sh
git switch main
git pull --ff-only origin main
git fetch upstream
git switch -c sync-upstream
git merge upstream/main
```

Resolve any conflicts, then [run the project's checks](docs/development.md). Once the update is verified, advance the fork's `main`.

```sh
git switch main
git merge --ff-only sync-upstream
git push origin main
git branch -d sync-upstream
```

A VS Code client for a separately running [T3 Code](https://github.com/pingdotgg/t3code) server: workspace sessions and agent chat in editor tabs, beside your code instead of in a browser. Colors follow your VS Code theme.

Upstream builds are available from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=hungtienhuang.t3-vscode) and the [upstream GitHub releases](https://github.com/busFred/t3-vscode/releases).

## In the editor

Captured from the extension in an isolated VS Code window with synthetic conversations.

![T3 VSCode with workspace sessions, rendered cross-entropy equations and a comparison table](docs/screenshots/math-and-sessions.png)

*Sessions beside the conversation. Equations, tables and code render in the editor tab.*

![A response's changed-file summary in chat beside VS Code's side-by-side diff editor showing the agent's edit to trainer/metrics.py](docs/screenshots/response-diff.png)

*A response's agent-only changes, opened in VS Code's read-only diff editor.*

![Find in session showing five highlighted matches for "gradient" above the conversation](docs/screenshots/find-in-session.png)

*Find in session searches the whole recorded conversation.*

![The model picker listing Codex and Claude models with a starred favorite, above the effort and permission controls](docs/screenshots/models-and-effort.png)

*Any model the server advertises, with its effort and permission mode.*

![A Mermaid training pipeline and an interactive experiment comparison inside T3 VSCode](docs/screenshots/diagrams-and-graphics.png)

*Mermaid diagrams and T3 HTML graphics render in the transcript.*

![The sidebar task editor with a name, prompt, model, reasoning effort and a daily schedule](docs/screenshots/scheduled-tasks.png)

*Scheduled tasks get their own model, effort and schedule.*

![Selecting assistant text and commenting on a quote in T3 VSCode's light theme](docs/screenshots/quotes-and-code.png)

*Quote a passage and comment on it; the reference lands at your prompt cursor.*

## What you get

| | |
| --- | --- |
| Sessions | Workspace-scoped projects, threads and subagents; rename, pin, settle, archive. |
| Editor tabs | One conversation per tab, each with a durable draft and its own History picker. |
| Rich transcripts | Markdown, code, tables, images, media, Mermaid, T3 HTML graphics, KaTeX math. |
| Code-aware prompts | Ctrl/Cmd+K inserts a file reference; **Cite** quotes a reply; `@` files, `/` commands. |
| Agent control | Server models, effort and permission modes, Stop, queue and steer, approvals. |
| Review | Agent-only response diffs in VS Code's diff editor; full-history **Find in session**. |
| Usage and tasks | Status-bar account meters; a Tasks tab for T3 scheduled work. |

## Get started

T3 Code and its providers are separate applications you install and run yourself.

1. Install the T3 Code CLI — [installation guide](https://github.com/pingdotgg/t3code/blob/main/docs/user/install.md).
2. Run `t3`, then connect a provider under **Settings → Providers**.
3. In VS Code, open the **T3 VSCode** view and choose **Retry connection**.

Pairing with the local server is automatic. Running T3 as a [background service](https://github.com/pingdotgg/t3code/blob/main/docs/user/background-service.md) is optional; if connection fails, **Connection details** names the failed stage.

## Scope and limitations

- Alpha. Linux is the first verified platform.
- Other machines can be added by pairing link (**T3 VSCode: Add Environment from Pairing Link**). Their sessions for the same repository appear in Sessions; starting sessions, checkout actions, saved-turn diffs and file restore are not yet available there. See the [user guide](docs/user-guide.md#other-machines).
- Specialized tool previews and interactive checkpoint restore remain later work; rendering is not full web-app parity.
- No embedded terminal, and moving a chat between windows is unverified.

## More

- [User guide](docs/user-guide.md) — setup, every setting, how each feature behaves.
- [Feature history](docs/feature-history.md), [changelog](CHANGELOG.md) — what changed, by version.
- [Development and testing](docs/development.md) — build, debug, verify.
- [Publishing](docs/publishing.md) — version policy and release procedure.
- [Support](SUPPORT.md) — reporting bugs.

### Documentation map

The user guide is authoritative for current feature behavior; the feature history is authoritative for when each behavior shipped and for in-progress/unreleased work; the architecture doc is authoritative for the host/webview design and milestones. `docs/mockups/*` are design explorations made before or during implementation, not records of current behavior — each mockup file says whether and how it was implemented.

[MIT licensed](LICENSE). T3-derived code keeps [its upstream notice](vendor/LICENSE.t3code); bundled dependencies keep their own.
