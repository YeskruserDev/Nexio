#!/bin/sh
set -eu

applications="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
entry="$applications/nexio.desktop"

if [ "${1:-}" = --uninstall ]; then
    rm -f -- "$entry"
else
    candidate="${1:-$(dirname -- "$0")/nexio}"
    directory=$(CDPATH='' cd -- "$(dirname -- "$candidate")" && pwd -P)
    executable="$directory/$(basename -- "$candidate")"
    if [ ! -f "$executable" ] || [ ! -x "$executable" ]; then
        printf '%s\n' 'Pass the path to an executable Nexio AppImage or unpacked nexio binary.' >&2
        exit 1
    fi

    # The desktop-entry Exec grammar is separate from shell quoting.
    case "$executable" in
        *[[:cntrl:]]*|*'%'*|*'\'*|*'"'*|*'$'*|*'`'*)
            printf '%s\n' 'Move Nexio to a path without control characters, %, backslash, double quote, dollar sign or backtick.' >&2
            exit 1 ;;
    esac

    install -d -- "$applications"
    temp=$(mktemp "$applications/.nexio.XXXXXXXX")
    trap 'rm -f -- "$temp"' EXIT
    trap 'exit 1' HUP INT TERM
    cat > "$temp" <<EOF
[Desktop Entry]
Type=Application
Name=Nexio
Comment=Browse the web and open PDFs
Exec="$executable" %U
Icon=web-browser
Terminal=false
Categories=Network;WebBrowser;
MimeType=x-scheme-handler/http;x-scheme-handler/https;application/pdf;
StartupWMClass=Nexio
EOF
    chmod 644 "$temp"
    mv -f -- "$temp" "$entry"
fi

if [ -d "$applications" ] && command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$applications"
fi
