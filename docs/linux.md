# Nexio on Linux

## Desktop integration

Extract the tarball into a permanent folder, then run `sh linux-desktop.sh` from that folder.

For an AppImage, download the script from this repository, make the AppImage executable, and run:

```sh
sh linux-desktop.sh "/path/to/Nexio.AppImage"
```

The desktop entry registers Nexio for HTTP, HTTPS and PDFs. Choose Nexio in your desktop's default applications to make it your browser or PDF viewer. Run `sh linux-desktop.sh --uninstall` to remove the entry, then pick a new default if you need one.

## Passwords

Nexio stores passwords through your desktop's unlocked Secret Service keyring (such as GNOME Keyring) or KWallet.

## If it won't start

- **Chromium can't start because of the sandbox.** Some distributions restrict unprivileged user namespaces. Check your distribution's Electron sandbox and AppArmor guidance for allowing the Nexio executable. Keep the sandbox enabled.
- **The window is blank.** Launch with `--disable-gpu`, or run under X11 with `--ozone-platform=x11`.
