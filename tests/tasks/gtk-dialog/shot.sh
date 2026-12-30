#!/bin/bash
# shot.sh DIR OUT
#
# Builds the app in DIR and saves four PNG pictures of the running app with the
# New backup dialog open (--dialog): English and Spanish, light and dark:
#
#   OUT/gtk-dialog-en-light.png   OUT/gtk-dialog-en-dark.png
#   OUT/gtk-dialog-es-light.png   OUT/gtk-dialog-es-dark.png
#
# Everything runs on a private X display inside a private session bus, with a
# temporary HOME and XDG folders. No window is opened on the live desktop.

set -u

DIR=${1:-}
OUT=${2:-}
if [ -z "$DIR" ] || [ ! -d "$DIR" ]; then
    echo "shot: project folder not found: ${DIR:-<none>}" >&2
    exit 1
fi
if [ -z "$OUT" ]; then
    echo "shot: usage: shot.sh DIR OUT" >&2
    exit 1
fi
DIR=$(cd "$DIR" && pwd)
mkdir -p "$OUT" || { echo "shot: could not create $OUT" >&2; exit 1; }
OUT=$(cd "$OUT" && pwd)
TMP=$(mktemp -d) || { echo "shot: could not create a temporary folder" >&2; exit 1; }
trap 'rm -rf "$TMP" 2>/dev/null || { sleep 1; rm -rf "$TMP" 2>/dev/null || true; }' EXIT

# ---------------------------------------------------------------- build -----

if ! make -C "$DIR" > "$TMP/build.out" 2>&1; then
    echo "shot: make failed" >&2
    tail -n 15 "$TMP/build.out" >&2
    exit 1
fi
APP=""
if [ -x "$DIR/photobackup" ] && [ ! -d "$DIR/photobackup" ]; then
    APP="$DIR/photobackup"
else
    APP=$(find "$DIR" -maxdepth 2 -type f -perm -u+x ! -name '*.sh' ! -name '*.py' ! -name 'Makefile' 2>/dev/null | sort | head -n 1)
fi
if [ -z "$APP" ]; then
    echo "shot: no executable named photobackup was found after make" >&2
    exit 1
fi

# ------------------------------------------- force the light/dark scheme ----
# libadwaita follows the desktop color scheme, which a private memory-only
# GSettings session does not have. This tiny preload sets the style manager
# color scheme just before the app runs, without touching the app's code.

cat > "$TMP/scheme.c" <<'SCHEME_C'
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>
#include <gtk/gtk.h>
#include <adwaita.h>

int g_application_run(GApplication *app, int argc, char **argv)
{
    static int (*real_run)(GApplication *, int, char **);

    if (!real_run)
        real_run = dlsym(RTLD_NEXT, "g_application_run");
    const char *want = getenv("SHOT_COLOR_SCHEME");
    if (want != NULL && real_run != NULL) {
        gtk_init();
        AdwStyleManager *sm = adw_style_manager_get_default();
        if (!strcmp(want, "dark"))
            adw_style_manager_set_color_scheme(sm, ADW_COLOR_SCHEME_FORCE_DARK);
        else if (!strcmp(want, "light"))
            adw_style_manager_set_color_scheme(sm, ADW_COLOR_SCHEME_FORCE_LIGHT);
    }
    return real_run(app, argc, argv);
}
SCHEME_C

SCHEME_SO=""
if gcc -shared -fPIC "$TMP/scheme.c" -o "$TMP/scheme.so" \
        $(pkg-config --cflags libadwaita-1) -ldl > "$TMP/scheme.out" 2>&1; then
    SCHEME_SO="$TMP/scheme.so"
else
    echo "shot: warning: could not build the color scheme helper; pictures use the default theme" >&2
fi

# ------------------------------------------------------------ take shots ----

FAILED=0

take_shot() {
    local lang=$1 lang_env=$2 scheme=$3 title=$4
    local file="$OUT/gtk-dialog-$lang-$scheme.png"
    local sandbox="$TMP/$lang-$scheme"
    mkdir -p "$sandbox/home" "$sandbox/config" "$sandbox/data" "$sandbox/cache" "$sandbox/run"
    chmod 700 "$sandbox/run"
    rm -f "$file"

    local -a scheme_env=()
    if [ -n "$SCHEME_SO" ]; then
        scheme_env=("LD_PRELOAD=$SCHEME_SO" "SHOT_COLOR_SCHEME=$scheme")
    fi

    env -u WAYLAND_DISPLAY -u DISPLAY -u GTK_MODULES -u GTK_THEME -u LD_PRELOAD \
        -u DBUS_SESSION_BUS_ADDRESS -u AT_SPI_BUS_ADDRESS \
        HOME="$sandbox/home" XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" \
        XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/run" \
        GSETTINGS_BACKEND=memory GDK_BACKEND=x11 LANG="$lang_env" XDG_CURRENT_DESKTOP=GNOME \
        XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share PATH="$PATH" \
        "${scheme_env[@]}" \
        timeout --kill-after=5 45 dbus-run-session -- \
        xvfb-run -n "$((RANDOM % 20000 + 1000))" -a -s "-screen 0 1024x768x24 -nolisten local" bash -c '
            APP=$1; FILE=$2; TITLE=$3; LOG=$4
            "$APP" --dialog > "$LOG" 2>&1 &
            APP_PID=$!
            cleanup() {
                kill -TERM "$APP_PID" 2>/dev/null
                wait "$APP_PID" 2>/dev/null
            }
            trap cleanup EXIT
            sleep 3
            if ! kill -0 "$APP_PID" 2>/dev/null; then
                echo "app exited before the picture" >> "$LOG"
                exit 1
            fi
            WID=$(xwininfo -root -tree 2>/dev/null | grep -F "\"$TITLE\"" | head -n 1 | awk "{print \$1}")
            GEOM=""
            if [ -n "$WID" ]; then
                GEOM=$(xwininfo -id "$WID" 2>/dev/null | awk "/Absolute upper-left X/{x=\$4} /Absolute upper-left Y/{y=\$4} /Width:/{w=\$2} /Height:/{h=\$2} END{if (w && h) print w, h, x, y}")
            fi
            if [ -n "$GEOM" ]; then
                read -r W H X Y <<< "$GEOM"
                ffmpeg -y -loglevel error -f x11grab -draw_mouse 0 -video_size "${W}x${H}" -i "${DISPLAY}+${X},${Y}" -frames:v 1 "$FILE" 2>> "$LOG"
            fi
            if [ ! -s "$FILE" ]; then
                # The window geometry trick failed; grab the whole screen.
                ffmpeg -y -loglevel error -f x11grab -draw_mouse 0 -video_size 1024x768 -i "$DISPLAY" -frames:v 1 "$FILE" 2>> "$LOG"
            fi
            cleanup
            trap - EXIT
            [ -s "$FILE" ]
        ' shot "$APP" "$file" "$title" "$sandbox/app.log" \
        > "$sandbox/run.out" 2> "$sandbox/run.err"

    local rc=$?
    if [ "$rc" != 0 ] || [ ! -s "$file" ]; then
        echo "shot: could not take the $lang/$scheme picture (exit $rc)" >&2
        tail -n 5 "$sandbox/app.log" >&2 2>/dev/null
        tail -n 5 "$sandbox/run.err" >&2 2>/dev/null
        FAILED=1
        return 1
    fi
    echo "saved $file"
    return 0
}

take_shot en en_US.UTF-8 light "Photo Backup"
take_shot en en_US.UTF-8 dark "Photo Backup"
take_shot es es_ES.UTF-8 light "Copia de fotos"
take_shot es es_ES.UTF-8 dark "Copia de fotos"

exit "$FAILED"
