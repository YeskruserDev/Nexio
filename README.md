<p align="center">
  <img src="build/icon.png" width="92" height="92" alt="">
</p>

<h1 align="center">Nexio</h1>

<p align="center">A customizable desktop browser for Windows and Linux, with split view, built-in tracker blocking, and a theme editor.</p>

<p align="center">
  <a href="https://github.com/YeskruserDev/Nexio/releases"><strong>Download Nexio</strong></a>
  · <a href="#screenshots">Screenshots</a>
  · <a href="#privacy-and-security">Privacy and security</a>
  · <a href="#build-from-source">Build from source</a>
</p>

<p align="center">
  <img src="docs/screenshots/new-tab.webp" alt="Nexio’s Vice Sunset new-tab theme with a retro sunset, search field, and shortcut tiles">
  <br>
  <em>The new tab page with the Vice Sunset theme.</em>
</p>

## Download

Choose a package from [GitHub Releases](https://github.com/YeskruserDev/Nexio/releases).

| Platform | Package |
| --- | --- |
| Windows 10 or 11, x64 | `Nexio-Setup.exe` |
| Linux, x64 | `Nexio-<version>.AppImage` or `Nexio-<version>.tar.gz` |

On Windows, choose **Only for me** for a per-user installation or **For all users** for a shared installation that requires administrator access. For an unattended per-user install, run `Nexio-Setup.exe /S /currentuser`.

Nexio checks for newer GitHub releases in the background after startup. The update notice offers a verified download when available, and you can also check in **Settings → About**. Install with the same OS account and profile to keep your browser data, persistent cookies, and saved passwords. [Update and verification instructions](docs/verify-release.md)

## Screenshots

### Split view

Read two pages side by side and drag the divider to resize them. Use **Workspaces** to save and reopen related tabs. Groups, vertical tabs, and tab search help you move between larger sets of pages.

![Nexio showing a sample trail journal and route guide side by side, with a draggable divider](docs/screenshots/split-view.webp)

### Theme Studio

Start with a built-in theme or write your own CSS, preview it live, and save it as a theme. You can also customize the new-tab background, fonts, cursor, and shortcut tiles.

![Theme Studio in Nexio Settings, with a CSS editor and buttons for live preview and saving a theme](docs/screenshots/theme-studio.webp)

### Browser proxy

Open **Settings → Browser proxy** to configure Tor or a custom proxy. The Tor panel shows which route it’s trying, why it switched, and its connection progress.

![Nexio’s Browser proxy settings showing Tor, custom proxy, and automatic Snowflake fallback controls](docs/screenshots/browser-proxy.webp)

## Everyday tools

| Task | Tool |
| --- | --- |
| Work across many tabs | Pin, group, search, or sleep tabs. Drag a tab into another Nexio window. |
| Read and review | Open local and web PDFs, switch to reader mode, or open the reading list with `Ctrl+Shift+L` to search saved pages, add study notes, and schedule reviews. |
| Capture and inspect | Use the screenshot editor, source viewer, or responsive viewport with phone, tablet, desktop, and custom sizes. |
| Work with JSON | Open **JSON scratchpad** from the Dev kit (`Ctrl+Shift+D`) or the command palette to validate, format, minify, and copy JSON locally. |
| Stay focused | Start a focus session, snooze tabs, or use the task manager to inspect memory and CPU. |
| Organize bookmarks and tabs | Open the bookmark library with `Ctrl+Shift+O`. Nest folders, search across the library, move bookmarks in bulk, and save open tabs or workspaces. Reopen a folder as one tab group or give each subfolder its own group. |
| Connect related sites | Open the local [site graph](docs/site-graph.md) with `Ctrl+Alt+G`. Explore learned connections and bookmark folders, tune the graph’s filters and layout, or build your own graph tabs. |
| Move an existing setup | Import bookmarks and their folder paths from supported Chromium browsers, Firefox, or a bookmarks HTML file. |

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> | Open the command palette |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>A</kbd> | Search open and recently closed tabs |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> | Capture, annotate, or blur a screenshot |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | Toggle the responsive viewport |
| <kbd>F7</kbd> | Toggle reader mode |

## Privacy and security

- **Browsing defaults.** Ad and tracker blocking is enabled by default. Nexio uses the Ghostery matching engine with public filter lists, upgrades page and frame navigations with HTTPS-only mode, and trims outgoing cross-origin referrers.
- **Site controls.** Use the address bar’s site info to review permissions and clear site data. Cross-site cookie access requests are blocked by default.
- **Passwords.** Regular tabs can use an encrypted password vault with autofill, a password generator, and an optional PIN.

### Where site data lives

Regular tabs, incognito tabs, and Google services opened from the profile menu use separate Chromium sessions. Google handles sign-in in its own persistent session. That session runs without Chrome extensions or Nexio password capture.

```mermaid
flowchart LR
    Window["Nexio window"]
    Window --> Regular["Regular tabs"]
    Window --> Private["Incognito tabs"]
    Window --> Google["Google from the profile menu"]
    Regular --> MainStore["Persistent browsing storage"]
    Private --> MemoryStore["In-memory browsing storage"]
    Google --> GoogleStore["Separate persistent Google storage"]
```

### How Tor fallback works

Automatic mode tries direct Tor for up to 30 seconds, then tries the Snowflake bridge for up to 90 seconds. **Snowflake bridge only** starts with the bridge. Nexio blocks browser web requests during connection attempts and after a failed connection. Other apps keep their own network settings. See the [Tor Project’s guidance on using Tor with other browsers](https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/).

```mermaid
flowchart TD
    Enable["Enable Tor in Browser proxy"] --> Mode{"Tor connection mode"}
    Mode -->|"Automatic"| Direct["Try direct Tor"]
    Mode -->|"Snowflake bridge only"| Bridge["Try Snowflake through Lyrebird"]
    Direct -->|"Connected"| Ready["Route browser web requests through Tor"]
    Direct -->|"Failed or timed out"| Bridge
    Bridge -->|"Connected"| Ready
    Bridge -->|"Failed or unavailable"| Blocked["Browser web requests stay blocked"]
```

Windows bundles Tor and Lyrebird. On Linux, install Tor and add Lyrebird to use Snowflake. [Tor setup and bundle notes](tor/README.txt)

## Build from source

The release workflow uses Node.js 24. From the repository root, install dependencies and start Nexio.

```bash
npm ci
npm start
```

| Command | Output |
| --- | --- |
| `npm run dist` | Windows installer at `dist/Nexio-Setup.exe` |
| `npm run dist:portable` | Portable Windows executable at `dist/Nexio.exe` |
| `npm run dist:linux` | Linux AppImage and tarball. Run on Linux. |

If the Windows installer build reports that it cannot open a file, try a shorter checkout path such as `C:\Nexio`.

| Path | Contents |
| --- | --- |
| `main.js` and `preload.js` | Window and session policies, proxy setup, and the browser UI’s IPC bridge |
| `src/` | Browser chrome, settings, themes, and tab tools |
| `lib/` | Password vault, tracking protection, plugins, and extension loader |
| `tests/` | Unit tests and Windows browser tours |
| `build/` and `tor/` | Installer assets and bundled Windows Tor components |

## Contribute

Start with the [contribution guide](CONTRIBUTING.md) and check the [roadmap](ROADMAP.md) for security, performance, and Linux work. The [release workflow](.github/workflows/release.yml) defines the Windows and Linux builds and their signing checks.

Nexio was made by emilio p. It uses [Electron](https://www.electronjs.org/), [Ghostery’s ad-blocking engine](https://github.com/ghostery/adblocker), [uBlock Origin filter lists](https://github.com/uBlockOrigin/uAssets), and software from the [Tor Project](https://www.torproject.org/).

[MIT License](LICENSE)
