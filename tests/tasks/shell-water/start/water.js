// water.js
// The water tracker state, without any user interface.
//
//   const water = new WaterTracker({glasses: 3, goal: 8, lastDrink: '10:40'});
//   water.drink();             // one more glass, last glass set to the current time
//   water.undo();              // takes the last glass back, never below zero
//   water.setGoal(6);          // 6, 8 or 10 glasses
//   water.setReminders(false); // reminders off; setReminders(true) turns them on
//   water.glasses              // glasses drunk today
//   water.goal                 // 6, 8 or 10
//   water.lastDrink            // "HH:MM" of the last glass, or null when there is none
//   water.reminders            // true while reminders are on
//   water.reachedGoal          // true once glasses >= goal
//   water.progress             // 0 to 1, glasses / goal
//   water.formatLastDrink()    // "10:40", or "" when there is no last glass
//   water.destroy()            // stops the reminder timeout
//
// Signals: 'changed' on every change a view should show, and 'reminder' when a
// reminder interval passes while reminders are on.
//
// The constructor takes {glasses, goal, lastDrink, reminders}. With no options
// it starts fresh: 0 glasses, goal 8, no last glass, reminders on.
//
// DEMO_STATE is the fixed starting state used by the extension so every run
// and picture starts with 3 of 8 glasses and the last glass at 10:40.

import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

export const GOALS = [6, 8, 10];
export const DEFAULT_GOAL = 8;
export const REMINDER_MINUTES = 45;
export const DEMO_STATE = Object.freeze({
    glasses: 3,
    goal: 8,
    lastDrink: '10:40',
    reminders: true,
});

function todayKey() {
    return GLib.DateTime.new_now_local().format('%Y-%m-%d');
}

export const WaterTracker = GObject.registerClass({
    Signals: {
        'changed': {},
        'reminder': {},
    },
}, class WaterTracker extends GObject.Object {
    _init(options = {}) {
        super._init();
        this._glasses = Math.max(0, Math.floor(Number(options.glasses ?? 0)));
        this._goal = GOALS.includes(options.goal) ? options.goal : DEFAULT_GOAL;
        this._lastDrink = typeof options.lastDrink === 'string' ? options.lastDrink : null;
        this._reminders = options.reminders !== undefined ? Boolean(options.reminders) : true;
        this._day = todayKey();
        this._reminderId = 0;
        if (this._reminders)
            this._startReminders();
    }

    get glasses() {
        this._rollDay();
        return this._glasses;
    }

    get goal() {
        return this._goal;
    }

    get lastDrink() {
        this._rollDay();
        return this._lastDrink;
    }

    get reminders() {
        return this._reminders;
    }

    get reachedGoal() {
        return this.glasses >= this._goal;
    }

    get progress() {
        return Math.max(0, Math.min(1, this.glasses / this._goal));
    }

    formatLastDrink() {
        return this.lastDrink ?? '';
    }

    drink() {
        this._rollDay();
        this._glasses += 1;
        this._lastDrink = GLib.DateTime.new_now_local().format('%H:%M');
        this._changed();
    }

    undo() {
        this._rollDay();
        if (this._glasses <= 0)
            return;
        this._glasses -= 1;
        if (this._glasses === 0)
            this._lastDrink = null;
        this._changed();
    }

    setGoal(minutes) {
        if (!GOALS.includes(minutes) || minutes === this._goal)
            return;
        this._goal = minutes;
        this._changed();
    }

    setReminders(on) {
        on = Boolean(on);
        if (on === this._reminders)
            return;
        this._reminders = on;
        if (on)
            this._startReminders();
        else
            this._stopReminders();
        this._changed();
    }

    destroy() {
        this._stopReminders();
    }

    _startReminders() {
        this._stopReminders();
        this._reminderId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, REMINDER_MINUTES * 60, () => {
            if (this._reminders)
                this.emit('reminder');
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopReminders() {
        if (this._reminderId) {
            GLib.source_remove(this._reminderId);
            this._reminderId = 0;
        }
    }

    _rollDay() {
        const today = todayKey();
        if (today !== this._day) {
            this._day = today;
            this._glasses = 0;
            this._lastDrink = null;
        }
    }

    _changed() {
        this.emit('changed');
    }
});
