# Benchmarks

Nexio 2.8.0 (Electron 45.5, Chromium 156) against Firefox 161.0, measured on 29 November 2026.

**Machine:** Intel Core Ultra 7 155H, 16 GB RAM, Windows 11 Home, plugged in.

## Results

| | Nexio | Firefox | |
| --- | --- | --- | --- |
| Speedometer 3.1, median of 3 | **25.5** | 23.4 | 9% higher |
| Memory with 5 sites open, median of 3 | **992 MB** | 1167 MB | 15% less |

### Speedometer 3.1 (higher is better)

| Run | Nexio | Firefox |
| --- | --- | --- |
| 1 | 24.5 (± 2.8) | 23.5 (± 1.0) |
| 2 | 26 (± 1.6) | 23.4 (± 0.86) |
| 3 | 25.5 (± 1.8) | 22.9 (± 1.1) |

The ± values are Speedometer's own 95% confidence intervals. The ranges overlap a little, so read this as "a bit faster", not "a lot faster". Nexio's score is Chromium's score. Electron doesn't add overhead to page JavaScript.

### Memory (lower is better)

Private working set of every process in the browser's tree, 30 seconds after these five pages finished opening in separate tabs:

- https://en.wikipedia.org/wiki/Web_browser
- https://github.com/electron/electron
- https://developer.mozilla.org/en-US/docs/Web/JavaScript
- https://news.ycombinator.com/
- https://stackoverflow.com/questions?tab=Votes

| Run | Nexio | Firefox |
| --- | --- | --- |
| 1 | 1110 MB | 1180 MB |
| 2 | 992 MB | 1167 MB |
| 3 | 976 MB | 1135 MB |

Nexio blocks ads and trackers by default and Firefox (standard tracking protection) blocks fewer, so part of this gap comes from Nexio loading less. That's how both browsers ship, so it's what you'd see after installing them.

## How it was run

- Fresh profile for every run, no extensions, one browser at a time, nothing else running
- Runs alternated: Firefox Speedometer, Nexio Speedometer, Nexio memory, Firefox memory, three times over
- Nexio was started from source with its test harness (`EMI_STEPS`). Firefox was driven over WebDriver BiDi (`--remote-debugging-port`).
- Window: 1440×900 for both

Run it yourself (Windows, with Firefox installed in the default location or `FIREFOX` set):

```bash
node tests/bench/bench.js firefox speedometer 3
node tests/bench/bench.js nexio speedometer 3
node tests/bench/bench.js nexio memory 3
node tests/bench/bench.js firefox memory 3
```

Results are appended to `tests/out/bench/results.jsonl`.

## Where the memory goes

`tests/bench/profile.js` lists every Nexio process with its private memory and what it hosts. On Windows the number is the private working set (Task Manager's Memory column); on Linux it's private resident memory from `/proc/<pid>/smaps_rollup`. Run it on Linux with `xvfb-run -a node tests/bench/profile.js`.

One run on the same laptop (Windows, 1440×900 window at 200% scaling), before the memory changes:

| Process | New tab only | Five sites |
| --- | --- | --- |
| GPU | 392 MB | 833 MB |
| Each site's renderer | – | 20–107 MB (Stack Overflow largest) |
| Browser UI renderer | 71 MB | 53 MB |
| Main process | 47 MB | 67 MB |
| Network service | 11 MB | 15 MB |

The GPU process is the outlier. A bare Electron window of the same size uses about 42 MB there, so roughly 350 MB comes from Nexio itself. It also spikes to about 1.3 GB during the startup intro before settling, and readings taken a few seconds apart vary by up to 200 MB. Watch it over time rather than trusting one sample. Turning off blur, the new-tab blobs or the GPU command-line switches didn't clearly change it. Turning off the live wallpaper saved about 40 MB. The rest is still unexplained.

## Startup lag

On a first start, and every 4 days after, Nexio downloads uBlock Origin's filter lists (about 5 MB) and builds the ad blocker from them. That build is 0.6 to 1.2 s of solid CPU work. It used to run on Electron's main thread, which froze window input, IPC and every network request for that long, right as the window was appearing. Measured with the real lists and a timer that ticks every 5 ms:

| | Longest freeze of the main thread |
| --- | --- |
| Before (`FiltersEngine.fromLists` on the main thread) | 858 ms, 1234 ms |
| After (parsed on a worker thread, `lib/adblock-parse.js`) | 97 ms, 104 ms |

What's left is loading the finished engine (about 6 MB) back on the main thread. If a worker can't start, Nexio parses on the main thread as before, and the log line `adblock lists updated (parsed on the … thread)` says which one ran. The cache is now read once and asynchronously, after the window is created; it used to be read twice, synchronously, before the window existed.

The window side also does less during startup:
- New-tab animations draw one frame, then wait until the intro is gone and the browser has been idle for a second. If a scene runs slowly (1 in 3 frames over 8 ms or arriving late), it drops to half resolution, then to 15 fps. Tested in `tests/fx-live.test.js`.
- Window material defaults to Mica, which samples the wallpaper once. Acrylic re-blurs whatever moves behind the window and is still available in Settings.
- Menus, dialogs and toasts are glass; the always-open sidebar panel and the tab hover preview aren't, so nothing re-blurs a playing video every frame.
- No `background-attachment: fixed` (it repainted cards and tiles on every scroll step), the header dots only breathe in Silky mode, and Silky's blobs use gradients instead of a live 70 px blur.

## Known issue

In the automated harness, a full Speedometer run takes about 10 minutes in Nexio versus about 1 minute in Firefox. Between Perf-Dashboard iterations, Nexio pauses for about 60 seconds. That pause happens outside Speedometer's measured time, so the score is unaffected (the per-iteration intervals stay tight). The Perf-Dashboard page loads in about 4 seconds on its own, and turning the ad blocker off doesn't change it. Timers in a page inside the harness window are probably being throttled. This hasn't been checked in normal interactive use yet.
