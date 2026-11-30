# Nexio roadmap

Nexio’s priorities are timely security updates, clear privacy boundaries, and a browser that feels responsive on modest Windows and Linux machines. Each item includes a way to tell when the work is ready.

## Critical

### Triage the local security audit before the next release

Mouse gestures now use trusted input from an isolated preload. Tab commands resolve the live guest against the requesting shell, and download controls use main-process records. Completed regular downloads can still open from shared history when the main process recorded the file path.

Store packages require verified signatures. Pending permission prompts expire when their document changes. Saved site grants apply to the matching top-level document in the regular profile. Camera and microphone choices are saved separately. Older combined blocks carry forward, and older combined allows require fresh consent. Verify media behavior on Windows and Linux, proxy privacy, and private-session cleanup. Keep detailed findings in the local audit.

### Ship signed browser-engine updates

The release workflow tracks Electron via Dependabot and requires Authenticode, signed checksums, and a signed manifest binding the release version to each package digest. Tagged builds embed the trusted public key. About checks the manifest and verifies the size and digest of a package before saving it. The Windows installer and executable must match the configured signing certificate fingerprint. Configure upstream signing, verify an actual release, and finish the installation flow.

The release has no in-app updater, and the Windows installer is unsigned. A developer who skips a release can leave everyone on an older Chromium build. Track stable Electron and Chromium security releases, have dependency automation open a patch PR, and run clean-profile and upgraded-profile smoke tests before publishing. Sign Windows packages and update manifests, publish verifiable Linux checksums, and use a signed update channel wherever the package format supports it. Document manual verification and updates for other Linux packages. Give only the GitHub release job write access, pin CI actions to reviewed commits, and protect release tags and signing credentials.

**Done when** a patched release can reach installed users through a verified update path and the release pipeline rejects tampered artifacts. A known exploited browser-engine issue should have a same-day triage owner.

### Verify and harden password save and autofill

Password requests use a sandboxed guest preload and guarded main-process IPC. Account selection lives in the browser toolbar, and fill requests expire on navigation, tab changes, or vault lock. Google sign-in pages and private partitions skip integration. The OS-backed vault reads older encrypted entries and recovers from ciphertext backups. Changing the PIN refreshes the recovery copy with the new PIN policy.

The Windows and GNOME Keyring tours cover normal save and fill, lock, private partitions, document navigation, and guest console output. Check other Linux keyrings and confirm that crash diagnostics and IPC tracing omit credentials.

**Done when** test credentials do not appear in DevTools or application logs and the tests cover locked, incognito, Google, cross-origin navigation, and Linux keyring cases.

### Verify proxy privacy under failure

Tor mode authenticates the launched process over a loopback control connection and checks bootstrap and the SOCKS listener before routing. On exit, Nexio blocks web requests and closes cached connections. Before adding explicit bypass rules, Nexio checks Chromium’s proxy resolution for IPv4 loopback, IPv6 loopback, and an ordinary HTTPS URL in each session. The settings label SOCKS4 as using local DNS. Packet captures and cross-platform privacy checks are still pending.

Nexio now blocks new HTTP requests and closes existing connections before enabling or restoring a proxy. It waits until proxy setup finishes before opening restored sites. The mode remains a browser proxy. Tor Browser has its own fingerprinting defenses, and browser traffic paths such as WebRTC, DNS, extensions, and system integrations still need end-to-end verification. Use packet capture and controlled network endpoints to test startup, reconnects, Tor crashes, IPv6, WebRTC, DNS, direct bypass, and concurrent windows. Audit external shell requests and how Electron applies proxy bypass rules. Label the feature as a browser proxy throughout the UI and document what each bypass entry exposes.

**Done when** documented proxy policies match the observed traffic on Windows and Linux, and the settings UI gives an accurate account of blocked, bypassed, and proxied traffic.

## High

### Verify Google sessions and tighten the browser trust boundary

The profile menu opens Google sites in a dedicated Chromium session. Legacy profile metadata is scrubbed from Nexio’s local store and backups. After confirmation, “Clear Google session” closes its pages across windows, cancels unfinished downloads, and clears the dedicated partition. Verify Google sign-in, account switching, MFA, passkeys, sign-out, clearing, and persistence with a dedicated test account on Windows and Linux. Audit same-window links, popups, sidebar panels, session export, recent items, and permission prompts for accidental transfers into regular tabs. Restrict all main-process operations that accept a guest ID to the requesting window’s own guest and check input types and payload sizes.

**Done when** Google’s signed-in session remains behind its own storage boundary from sign-in to deletion, and regressions are covered with synthetic accounts or local fixtures.

### Verify extension packages before loading

New Chrome Web Store installs require CRX3 publisher and extension identity proofs before extraction. Nexio bounds downloads and archive expansion, rejects ambiguous paths and file types, and shows declared access before activating a staged package. It checks the signed archive again at startup and restores the previous extension after a failed update. Older unverified packages remain disabled until reinstalled. Developer folders require separate consent.

The signed fixture covers publisher and developer proofs, identity mismatch, byte changes, rollback, startup, and removal. Continue checking real extension compatibility across Windows and Linux.

**Done when** valid packages install and modified or mismatched packages cannot reach the active profile, including through a failed update.

### Finish incognito, permissions, and local-data retention

Private and Google downloads stay out of the persistent download list. Downloaded files still live wherever the user saves them, and older download entries have no privacy marker. Incognito data clears once the last private tab, window, and download finish. New private pages wait for that cleanup. Verify the lifetime across Windows and Linux. Audit remaining URL, title, favicon, permission, clipboard, workspace, and recently closed caches. Default sensitive hardware and clipboard permissions to deny where a meaningful prompt is unavailable. Add a retention policy for cleartext history and JSON backups, with a way to clear stored copies and inspect the data a backup includes.

**Done when** closing a private session leaves only user-requested files and the app can explain how to clear older download and history records.

### Make Linux a supported release target

The Linux packages advertise HTTP, HTTPS, and PDF handlers. The desktop install script and application argument handling cover AppImage and tarball launches. Desktop and keyring testing across distributions is still pending.

Test the AppImage and tarball on representative Ubuntu, Fedora, and Debian versions under Wayland and X11. Add installable desktop and MIME registration with safe argument handling. Verify opening PDFs and URLs from the file manager, default browser registration, keyring behavior, GPU fallback, portals for dialogs and screen sharing, and system Tor discovery. Measure startup before adding more distribution formats. Keep the Chromium sandbox enabled, with a documented recovery path for distributions that restrict unprivileged namespaces.

**Done when** a fresh Linux install can open a link and a PDF, save credentials with a supported keyring, update, and uninstall without a desktop integration workaround.

## Medium

### Set budgets for startup, memory, and PDF rendering

Measure cold and warm startup, time to interactive, tab switching, 30-tab memory use, and PDF first-page and scrolling performance. Use stable fixtures for scanned, large, encrypted, and malformed PDFs as well as authenticated HTTP range delivery. Compare Windows and Linux on a modest machine. Keep the native viewer sandboxed and measure CPU/GPU behavior before changing its defaults. Use results to decide when to sleep PDF tabs, how many previews to capture, and which theme animations should pause. Replace synchronous reads or image encodes on hot main-process paths with bounded async work and remove the renderer process limit if it harms isolation or latency.

**Done when** CI records reproducible results and significant regressions block releases or require a documented exception.

### Make ad blocking reliable on a fresh or offline install

The blocker defaults to official uBlock Origin lists through Ghostery’s matching engine. The full uBlock extension has a broader feature set. Ship a licensed, reproducibly built list snapshot so the complete default policy works offline from first launch, update it in the background, and keep the previous valid cache on failure. Compare representative blocking, exception, and cosmetic rules with upstream expectations. Show list age and add a per-site broken-page report that strips URLs and account data by default. Keep active third-party scriptlets out of privileged contexts.

**Done when** the default rules pass a fixed compatibility suite online and offline, with measured download and compile costs.

### Simplify the first ten minutes

Keep onboarding short and start with a usable tab. Offer theme preview, browser-data import, and privacy choices in a resumable checklist. Explain what the importer reads and show counts before saving. Surface the Google session, PDF opener, vertical tabs, and focus features once the user can browse. Test keyboard-only navigation, screen-reader names, high contrast, scaling, and reduced motion before expanding the wizard.

**Done when** a new user can import chosen data and begin browsing with two or three clear decisions, including with assistive technology.

### Match Slop's tips to the user's experience level (implemented)

When the setup's developer option ("I build websites") is on, add one optional question that asks whether the user considers themselves a beginner, intermediate, or advanced developer. Store the answer as a plain setting and let Slop choose dev tips that fit: more explanation at beginner, terser and deeper notes at advanced. Keep the question skippable, default to intermediate, and make the level editable later in Settings. Do not gate any feature behind the answer.

**Done when** a developer can pick a level during setup (or skip it) and Slop's developer tips visibly shift to match the chosen level, with the choice changeable afterwards.

## Low

### Prototype features with a distinct reason to switch

- **Offline research board.** Pin a quote from a web page next to a rectangle on a PDF page. Save stable source anchors, page number, capture time, and a local note. Reopen split view at both anchors and export a citation bundle. Keep all snapshots local by default.
- **Privacy rehearsal.** Before opening a shared workspace, show the domains it would contact, which tabs would use a signed-in session, and which permission grants would carry over. Let the user open a clean preview with a separate session and no network until they choose a tab.
- **Transfer a single task to a clean session.** Move selected tabs and notes into a disposable session with an explicit review of what crosses the boundary. Include a deliberate “discard session” action with a plain-language list of local data it will remove.
- **Compare page changes in split view.** Capture a local text baseline for selected page regions and compare it with a later visit. Show what changed and retain source links. Request account-page captures explicitly and keep the data on the device.

**Done when** each prototype has a short demo, a clear privacy model, and feedback from users who regularly perform the task. Evaluate similar tools before making claims about exclusivity.

### Maintain the small things that build trust

Explain which optional features contact search providers, weather services, favicon hosts, or IP checks. Add simple controls for those requests. Track the remaining build-only npm advisory, remove stale packaging dependencies, and keep the package manifest and lockfile in sync. Document where profiles live, how to report a security issue privately, and what encrypted data can be recovered after reinstalling.
