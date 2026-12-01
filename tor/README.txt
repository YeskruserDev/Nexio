Tor browser proxy
=================

Automatic mode tries a direct Tor connection for up to 30 seconds, then
tries the built-in Snowflake bridge through Lyrebird for up to 90 seconds.
Choose Snowflake bridge only in the Browser proxy panel to skip the direct
attempt. The panel shows the route, bootstrap progress, and fallback reason.
Nexio blocks browser web requests during startup and if the connection fails.

The Windows x64 files come from the signed Tor Expert Bundle 16.0.1:
https://archive.torproject.org/tor-package-archive/torbrowser/16.0.1/

  tor/tor.exe                         Tor client
  pluggable_transports/lyrebird.exe   Snowflake transport
  data/geoip and data/geoip6           Tor country lookup data
  LICENSE-tor.txt, LICENSE-lyrebird.txt

The Snowflake bridge lines in lib/snowflake-bridges.json come from the
bundle's tor/pluggable_transports/pt_config.json. For an update, verify the
new Expert Bundle's detached signature and SHA-256, then refresh the Tor and
Lyrebird binaries, licenses, GeoIP data, and Snowflake lines together.

On Linux, install Tor through your package manager. For Snowflake, install
Lyrebird in /usr/bin or /usr/local/bin from a trusted package or a verified
Tor Expert Bundle. Nexio can also use Lyrebird placed in its bundled
pluggable_transports directory.
