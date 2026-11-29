Built-in Tor (free VPN mode)
============================

Contents come from the official Tor Expert Bundle 16.0.1 for Windows x64
(https://dist.torproject.org/torbrowser/16.0.1/), SHA-256 verified against
the official sha256sums-signed-build.txt:

  tor\tor.exe        - the Tor client
  data\geoip, geoip6 - country lookup data
  LICENSE-tor.txt    - Tor's license

Nexio starts Tor by itself (SOCKS port 9055) when you flip the VPN switch
in "Tor network" mode, and stops it when you turn the VPN off or close the app.

To update Tor, replace these files with a newer Expert Bundle and run: npm run dist
