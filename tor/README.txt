Tor browser proxy
============================

Contents come from the official Tor Expert Bundle 16.0.1 for Windows x64
(https://dist.torproject.org/torbrowser/16.0.1/), SHA-256 verified against
the official sha256sums-signed-build.txt:

  tor\tor.exe        - the Tor client
  data\geoip, geoip6 - country lookup data
  LICENSE-tor.txt    - Tor's license

Nexio starts its own Tor client with a dynamically allocated loopback SOCKS
port. It authenticates the local control connection and checks bootstrap and the SOCKS listener before enabling the proxy.
On Linux, install Tor through your distribution’s package manager.

To update Tor, replace these files with a newer Expert Bundle and run: npm run dist
