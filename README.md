<p align="center">
  <img src="build/icon.png" width="110" alt="Nexio logo">
</p>

<h1 align="center">Nexio</h1>

<p align="center">
  A Chromium browser for people who build websites.<br>
  <a href="../../releases">Download</a> · <a href="#benchmarks">Benchmarks</a> · <a href="#build-it-yourself">Build it</a> · <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

Nexio puts the tools you reach for while working on a site one shortcut away. Page timings, the framework a site uses, responsive widths and API responses all show up in the browser itself, so you don't have to open DevTools for every small question.

It's also a full everyday browser, with an ad blocker, tab groups, split view and a password manager.

## For developers

| Shortcut | What it does |
| --- | --- |
| `Ctrl+Shift+D` | **Dev kit.** Load timings, request count, page weight and DOM size, plus which framework the site uses. Outline every element, edit page text in place, switch to phone/tablet/laptop widths, change the user agent, copy the page as cURL. |
| `Ctrl+U` | **Code viewer.** Syntax colours, search, pretty print and word wrap. Huge files scroll instantly. |
| `F12` | Chromium DevTools. |
| `Ctrl+Shift+P` | Command palette for nearly everything in the browser. |
| `Ctrl+Shift+S` | Screenshot editor: crop, draw, blur, then copy or save. |

JSON responses open as a tree you can fold. Click a key to copy its path, like `$.items[3].id`.

There's also split view for comparing two pages side by side, per-site CSS ("Boosts") and a picker that grabs any colour on screen.

Type `@tabs` or `%` followed by keywords in the address bar to search open tabs in the current window. Under **Settings → Performance**, add domains to **Always keep sites awake** to exempt them from automatic tab sleeping. Pinned tabs are also exempt.

## Everyday browsing

- **Tabs:** groups, vertical tabs, tab search (`Ctrl+Shift+A`), and dragging a tab out into its own window. Tabs you haven't used in a while go to sleep, and sooner if your computer is running low on RAM (Windows and Linux).
- **Reading:** reader mode (`F7`), read aloud, a reading list, translation
- **Focus:** focus sessions that block distracting sites, tab snooze, zen mode (`F9`)
- **Media:** volume boost up to 300%, automatic picture-in-picture, media controls in the toolbar
- **Look:** 24 themes, or write your own in Theme Studio. Seven monochrome ones (Graphite, Obsidian, Slate, Carbon, Ember, Frost, Light) come from [Iced](https://github.com/kaffeindecaf), along with its glass: on Windows 11 22H2 and newer the window can be acrylic or mica, blurring the desktop behind it, and menus and dialogs blur the page under them. Grain and a dot pattern are adjustable in Settings > Appearance.

## Privacy

- Ads and trackers are blocked by default (uBlock Origin's filter lists)
- HTTPS-only mode, sandboxed pages, and quiet permission defaults
- An encrypted password manager with autofill and an optional PIN
- Google services run in a separate session with their own cookies
- Optional Tor or custom proxy routing. Tor is bundled on Windows; see the [Tor Project's notes](https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/) on what that does and doesn't hide.

## Benchmarks

Nexio compared with Firefox 161 on the same laptop (Core Ultra 7 155H, 16 GB RAM, Windows 11). Each number is the median of three runs with a fresh profile.

| Test | Nexio 2.8 | Firefox 161 | |
| --- | --- | --- | --- |
| [Speedometer 3.1](https://browserbench.org/Speedometer3.1/) (higher is better) | **25.5** | 23.4 | 9% higher |
| Memory with 5 sites open (lower is better) | **992 MB** | 1,167 MB | 15% less |

Nexio's speed comes from Chromium, so expect Chrome-like results. Part of the memory gap is the built-in ad blocker loading less on those pages.

The scripts are in [`tests/bench`](tests/bench), so you can run them yourself. [docs/benchmarks.md](docs/benchmarks.md) has every run and the full method.

## Download

Get the latest version from [Releases](../../releases):

- **Windows 10 and 11 (64-bit):** `Nexio-Setup.exe`. It isn't code-signed yet, so SmartScreen may warn you the first time.
- **Linux:** `.AppImage` or `.tar.gz`. See [docs/linux.md](docs/linux.md) for desktop integration.

To check a download before installing it, see [docs/verify-release.md](docs/verify-release.md).

In Windows setup, choose **Only for me (no administrator required)** to install for your account or **For all users (administrator required)** for a shared installation. For a silent per-user install, run `Nexio-Setup.exe /S /currentuser`.

You can import bookmarks and history from Chrome, Edge, Brave, Opera, Vivaldi and Firefox.

## Build it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm start            # run from source
npm run dist         # Windows installer -> dist/Nexio-Setup.exe
npm run dist:linux   # AppImage + tar.gz (run on Linux)
```

If the Windows build fails with "could not open file", the folder path is too long for the installer tool. Move the project somewhere short, like `C:\Nexio`.

Pushing a tag like `v2.8.0` builds both platforms on GitHub Actions and attaches them to a release.

<details>
<summary>Where things live in the code</summary>

| Path | What's there |
| --- | --- |
| `main.js` | Main process: windows, sessions, ad blocking, proxy, downloads, permissions, password vault |
| `preload.js` | The bridge between the browser UI and the main process |
| `src/` | The browser UI. `renderer.js` is the core; each `nexio*.js` file adds one release's features. |
| `lib/` | Ad-block engine, plugins, extension loader, password vault, reader mode |
| `tests/` | UI tours that drive Nexio with a throwaway profile and screenshot every step, plus the benchmarks |
| `build/` | Icon and installer artwork, and the scripts that draw them |
| `tor/` | The bundled Tor client for Windows |

</details>

## Contributing

Bug reports, ideas and pull requests are all welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the code fits together, and the [roadmap](ROADMAP.md) lists what's planned.

## Credits

Built on [Electron](https://www.electronjs.org). Ad blocking uses the [Ghostery adblocker](https://github.com/ghostery/adblocker) engine with [uBlock Origin](https://github.com/uBlockOrigin/uAssets), EasyList, EasyPrivacy and Peter Lowe's lists. Tor routing is from the [Tor Project](https://www.torproject.org).

MIT licensed, see [LICENSE](LICENSE). Made by emilio p.
