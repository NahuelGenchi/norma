// timer.js
// The focus timer state, without any user interface.
//
//   const timer = new FocusTimer();
//   timer.start(); timer.pause(); timer.reset(); timer.setDuration(50);
//   timer.formatTime();          // "25:00"
//   timer.remainingSeconds       // seconds left
//   timer.durationMinutes        // 15, 25 or 50
//   timer.running                // true while counting down
//   timer.finishedToday          // sessions finished today
//   timer.destroy()              // stops the timeout
//
// Signals: 'changed' on every change a view should show, 'session-finished'
// once when a countdown reaches zero.

import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

export const DURATIONS = [15, 25, 50];
export const DEFAULT_DURATION = 25;

function todayKey() {
    return GLib.DateTime.new_now_local().format('%Y-%m-%d');
}

export const FocusTimer = GObject.registerClass({
    Signals: {
        'changed': {},
        'session-finished': {},
    },
}, class FocusTimer extends GObject.Object {
    _init(durationMinutes = DEFAULT_DURATION) {
        super._init();
        this._durationSeconds = durationMinutes * 60;
        this._remainingSeconds = this._durationSeconds;
        this._running = false;
        this._tickId = 0;
        this._finishedToday = 0;
        this._day = todayKey();
    }

    get durationMinutes() {
        return this._durationSeconds / 60;
    }

    get remainingSeconds() {
        return this._remainingSeconds;
    }

    get running() {
        return this._running;
    }

    // Sessions finished today. The count starts again after midnight.
    get finishedToday() {
        this._rollDay();
        return this._finishedToday;
    }

    // Seconds left as MM:SS, for example "25:00".
    formatTime() {
        const total = Math.max(0, this._remainingSeconds);
        const minutes = Math.floor(total / 60);
        const seconds = total % 60;
        return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    // Starts counting down, or continues from the time left.
    start() {
        if (this._running)
            return;
        if (this._remainingSeconds <= 0)
            this._remainingSeconds = this._durationSeconds;
        this._running = true;
        this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1,
            () => this._tick());
        this._changed();
    }

    // Stops counting down and keeps the time left.
    pause() {
        if (!this._running)
            return;
        this._stopTicking();
        this._running = false;
        this._changed();
    }

    // Stops the timer and goes back to the full length that was set.
    reset() {
        this._stopTicking();
        this._running = false;
        this._remainingSeconds = this._durationSeconds;
        this._changed();
    }

    // Sets the length to 15, 25 or 50 minutes. Any other value is ignored.
    // The timer stops and goes back to the new full length.
    setDuration(minutes) {
        if (!DURATIONS.includes(minutes))
            return;
        this._stopTicking();
        this._running = false;
        this._durationSeconds = minutes * 60;
        this._remainingSeconds = this._durationSeconds;
        this._changed();
    }

    // Stops the timeout. Call it when the timer is no longer needed.
    destroy() {
        this._stopTicking();
    }

    _tick() {
        if (!this._running) {
            this._tickId = 0;
            return GLib.SOURCE_REMOVE;
        }
        this._rollDay();
        this._remainingSeconds = Math.max(0, this._remainingSeconds - 1);
        if (this._remainingSeconds === 0) {
            this._tickId = 0;
            this._running = false;
            this._finishedToday += 1;
            this._changed();
            this.emit('session-finished');
            return GLib.SOURCE_REMOVE;
        }
        this._changed();
        return GLib.SOURCE_CONTINUE;
    }

    _stopTicking() {
        if (this._tickId) {
            GLib.source_remove(this._tickId);
            this._tickId = 0;
        }
    }

    _rollDay() {
        const today = todayKey();
        if (today !== this._day) {
            this._day = today;
            this._finishedToday = 0;
        }
    }

    _changed() {
        this.emit('changed');
    }
});
