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

## Known issue

In the automated harness, a full Speedometer run takes about 10 minutes in Nexio versus about 1 minute in Firefox. Between Perf-Dashboard iterations, Nexio pauses for about 60 seconds. That pause happens outside Speedometer's measured time, so the score is unaffected (the per-iteration intervals stay tight). The Perf-Dashboard page loads in about 4 seconds on its own, and turning the ad blocker off doesn't change it. Timers in a page inside the harness window are probably being throttled. This hasn't been checked in normal interactive use yet.
