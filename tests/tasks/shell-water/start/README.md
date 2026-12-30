# Water Break

A GNOME Shell extension that keeps track of glasses of water in the top bar. This first version shows the count, like `3/8`, and has an empty popup menu.

## Files

- `metadata.json`: extension details, for GNOME Shell 50.
- `extension.js`: the top bar button and its popup menu.
- `water.js`: the water tracker state, with no user interface.

## Try it

There is no build step: the extension is plain JavaScript loaded by GNOME Shell. Link or copy this folder into your extensions folder under the uuid `water-break@example.com`, enable it, and restart GNOME Shell:

```sh
ln -s "$PWD" ~/.local/share/gnome-shell/extensions/water-break@example.com
gnome-extensions enable water-break@example.com
```

On Wayland, log out and back in to restart GNOME Shell. Then click the count in the top bar.

## water.js

`water.js` already works. It exports `GOALS` (`[6, 8, 10]`), `DEFAULT_GOAL` (`8`), `REMINDER_MINUTES`, `DEMO_STATE` and `WaterTracker`, a GObject with:

- `new WaterTracker(options)`: options are `glasses`, `goal`, `lastDrink` (a string like `10:40`, or `null`) and `reminders` (a boolean). With no options it starts at 0 glasses, goal 8, no last glass, reminders on.
- `DEMO_STATE` is `{glasses: 3, goal: 8, lastDrink: '10:40', reminders: true}`. The extension starts with it so every run and picture is the same.
- `water.drink()` adds a glass and sets the last glass to the current time.
- `water.undo()` takes the last glass back and does nothing at zero; at zero there is no last glass.
- `water.setGoal(n)` sets the goal to 6, 8 or 10; other values are ignored.
- `water.setReminders(on)` turns reminders on or off.
- `water.glasses`, `water.goal`, `water.lastDrink`, `water.reminders`, `water.reachedGoal` and `water.progress` read the current state. `water.formatLastDrink()` returns the last glass time or an empty string.
- `water.destroy()` stops the reminder timeout.
- The `changed` signal fires on every change worth showing, and `reminder` fires when a reminder interval passes while reminders are on.
