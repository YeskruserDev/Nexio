<p align="center">
  <img src="build/icon.png" width="120" alt="Nexio logo">
</p>

<h1 align="center">Nexio</h1>

<p align="center"><b>A fast, private and endlessly customizable web browser.</b><br>Made by emilio p.</p>

---

## Features

**Browsing**
- Tabs with drag-to-reorder, pinned tabs, tab sleeping, hover previews and a gliding tab indicator
- **Screenshot editor** (`Ctrl+Shift+S`): crop, draw, arrows, text and blur, then copy or save
- **Mouse gestures**, a per-tab **volume booster** (up to 300 %), automatic picture-in-picture and instant startup
- **Dev kit** (`Ctrl+Shift+D`): load timings, request count and DOM size for the current page, which framework it was built with, element outlines, editable page text, phone/tablet/laptop widths, a user agent switcher and copy as cURL
- **JSON viewer** for API responses: fold the tree, switch to raw or pretty, click a key to copy its path
- **Code viewer** (`Ctrl+U`) with syntax colours, instant scrolling through huge files, search, pretty print, word wrap and clickable links
- Open local PDFs with `Ctrl+O` and read local or inline web PDFs in Chromium's built-in viewer. When opening several local files, the background tabs render on first use.
- **Reading list**, keyboard **link hints** (`Alt+F`) and a unit converter in the address bar ("10 km in miles")
- **Multiple windows** — drag a tab out of the strip to give it its own window, or drop it onto another Nexio window (`Ctrl+N` for a new one)
- **Focus sessions** (`Ctrl+Shift+F`) that block distracting sites, **tab snooze**, a screen colour picker and a duplicate-tab finder
- **Tab groups** — named, coloured, collapsible (`Ctrl+Shift+G`), and an optional **vertical tabs** layout
- **Tab search** (`Ctrl+Shift+A`) across open and recently closed tabs
- **Task manager** (`Shift+Esc`) with memory and CPU per tab, plus a **Memory saver** that sleeps tabs you aren't using
- **Site info** from the lock icon: permissions, cookies, per-site ad blocking and one-click "clear site data"
- **Boosts** — your own CSS for any site, with presets like dark mode and bigger text
- Media controls in the toolbar, **read aloud** (`Alt+R`), and weather on the new tab page
- **Split view** — two pages side by side
- **Peek** — preview a link in a floating window without leaving the page
- **Workspaces** — save your open tabs and reopen them all in one click
- Command palette (`Ctrl+Shift+P`), search suggestions, an address-bar calculator and a "go to copied link" chip
- Reader mode (`F7`), translate page, share via QR code, screenshots, picture-in-picture, zen mode
- Real full screen for videos, plus an immersive `F11` mode
- Sidebar with web panels (ChatGPT, WhatsApp, Discord…) and quick notes
- Bookmarks with folders, history, a smooth downloads manager, and per-site zoom memory

**Privacy & security**
- Ad and tracker blocking is on by default. It uses uBlock Origin's public filter lists with the Ghostery matching engine.
- Open Google services from the profile button to use a separate browser session without Chrome extensions or Nexio password capture. Google handles sign-in. The session stays on this device and has its own cookies.
- Route browser traffic through Tor (bundled on Windows) or a custom browser proxy. Pages cannot launch external apps while the browser proxy is active. Nexio limits direct WebRTC UDP, which may affect calls that cannot use TCP or TURN. See [Tor Project guidance](https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/) for anonymity.
- Encrypted password manager with autofill, a strong-password generator, an optional PIN lock and CSV import
- HTTPS-only mode, sandboxed pages, quiet permission defaults, and automatic daily backups of your data
- Incognito tabs with their own "ghost" theme

**Make it yours**
- 17 themes, each with its own animated new tab: Xeno Dark, Midnight City, Purple Haze, Ember, Code Rain, Deep Sea, Desert Dusk, Sakura, Graphite, Daylight, Paper, Phantom, Vice Sunset, Lagoon, Plaza, Deep Wave and Pocket 8-bit
- A guided setup wizard with a live theme preview
- **Theme Studio** — code your own theme in CSS
- Live animated wallpapers, custom backgrounds, any font, a custom cursor and adjustable shortcut tiles
- Performance modes: Silky smooth, Balanced or Extreme performance
- Built-in plugins (site skins, cookie-popup hider, video speed controller, force dark mode…) and experimental Chrome extension support
- Import bookmarks and history from Chrome, Edge, Brave, Opera, Opera GX, Vivaldi and Firefox

## Download

Get the latest installer from the [Releases](../../releases) page:

- **Windows:** `Nexio-Setup.exe`
- **Linux:** `Nexio-x.y.z.AppImage` or `.tar.gz`

The Windows installer is unsigned. Windows SmartScreen may warn on first launch.

## Build it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm start          # run Nexio from source
npm run dist       # build the Windows installer   -> dist/Nexio-Setup.exe
npm run dist:linux # build Linux AppImage + tar.gz  (run this on Linux)
```

> **Windows tip:** if the build fails with a "could not open file" error, the folder path is too long for the installer tool. Move the project somewhere short, like `C:\Nexio`.

Pushing a tag such as `v2.8.0` makes the GitHub Actions workflow in `.github/workflows/release.yml` build Windows and Linux and attach the installers to a GitHub Release automatically.

## Project layout

| Path | What it is |
| --- | --- |
| `main.js` | Main process: windows, sessions, ad blocking, browser proxy, downloads, permissions, password vault, IPC |
| `preload.js` | The safe bridge between the browser UI and the main process |
| `lib/` | Ad-block engine, plugins, Chrome-extension loader, password vault, reader mode |
| `src/` | The browser UI: `index.html`, `styles.css`, `renderer.js`, feature modules `nexio*.js` and `fx.js` (animations) |
| `build/` | App icon, installer artwork and installer script, plus the generators that draw them |
| `tests/` | Automated UI tours (`tests/run-tour.ps1`) that drive Nexio with a throwaway profile and screenshot every step |
| `tor/` | The bundled Tor client for the browser proxy on Windows (see `tor/README.txt`) |

## Contributing

Ideas, bug reports and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).
See the [roadmap](ROADMAP.md) for security, performance, Linux support, and feature work.

## Credits

- Built with [Electron](https://www.electronjs.org) (Chromium)
- Ad blocking by the [Ghostery adblocker](https://github.com/ghostery/adblocker) engine with [uBlock Origin filters](https://github.com/uBlockOrigin/uAssets), EasyList, EasyPrivacy, and Peter Lowe's list
- Tor routing powered by the [Tor Project](https://www.torproject.org)

## License

MIT — see [LICENSE](LICENSE). Made by emilio p.


## Downloads in multiple windows

Use the window that started a download to pause, resume, or cancel it. Completed regular downloads appear in shared history. For older entries without a verified file path, use the download folder to find the file.

## Linux desktop integration

Extract the tarball into a permanent folder, then run `sh linux-desktop.sh` from that folder. For an AppImage, download the script from this repository, make the AppImage executable, and run `sh linux-desktop.sh "/path/to/Nexio.AppImage"`.

The desktop entry registers Nexio for HTTP, HTTPS, and PDFs. Choose Nexio in your desktop’s default applications to change your browser or PDF handler. Run `sh linux-desktop.sh --uninstall` to remove the entry and choose a new default if needed.

Use your desktop’s unlocked Secret Service keyring (such as GNOME Keyring) or KWallet to store passwords. If Chromium cannot start because your distribution restricts unprivileged user namespaces, check the distribution’s Electron sandbox and AppArmor guidance for allowing your Nexio executable. Keep the sandbox enabled. If the app opens with a blank window, try launching it with `--disable-gpu`, or run it under X11 with `--ozone-platform=x11`.

## Verify a release before updating

Download the matching asset, `SHA256SUMS`, and `SHA256SUMS.asc` from the release. Obtain the release public key and confirm its fingerprint through a maintainer-controlled channel before importing it. From the download directory:

```sh
gpg --verify SHA256SUMS.asc SHA256SUMS
sha256sum --check --ignore-missing --strict SHA256SUMS
```

Proceed only if GPG reports a valid signature from the expected key and the asset you downloaded is marked `OK`. On Windows, also check `(Get-AuthenticodeSignature .\Nexio-Setup.exe).Status` in PowerShell and expect `Valid`. Close Nexio before running the new installer or replacing the extracted Linux files. Run the desktop integration script again if the executable path changed.
