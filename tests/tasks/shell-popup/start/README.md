# Focus Timer

A GNOME Shell extension that puts a small focus timer in the top bar. This first version shows the time left in the top bar and has an empty popup menu.

## Files

- `metadata.json`: extension details, for GNOME Shell 50.
- `extension.js`: the top bar button and its popup menu.
- `timer.js`: the timer itself, with no user interface.

## Try it

There is no build step: the extension is plain JavaScript loaded by GNOME Shell. Link or copy this folder into your extensions folder under the uuid `focus-timer@example.com`, enable it, and restart GNOME Shell:

```sh
ln -s "$PWD" ~/.local/share/gnome-shell/extensions/focus-timer@example.com
gnome-extensions enable focus-timer@example.com
```

On Wayland, log out and back in to restart GNOME Shell. Then click the time in the top bar.

## timer.js

`timer.js` already works. It exports `DURATIONS` (`[15, 25, 50]`), `DEFAULT_DURATION` (`25`) and `FocusTimer`, a GObject with:

- `timer.start()` starts counting down, or continues from the time left.
- `timer.pause()` stops and keeps the time left.
- `timer.reset()` stops and goes back to the length that was set.
- `timer.setDuration(minutes)` sets 15, 25 or 50 minutes, stops the timer and goes back to the new full length.
- `timer.formatTime()` returns the time left as `MM:SS`, for example `25:00`.
- `timer.remainingSeconds`, `timer.durationMinutes`, `timer.running` and `timer.finishedToday` read the current state. `finishedToday` counts the sessions that reached zero today and starts again after midnight.
- `timer.destroy()` stops the internal timeout.
- The `changed` signal fires on every change worth showing, and `session-finished` fires once when a countdown reaches zero.
