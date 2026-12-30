import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {FocusTimer} from './timer.js';

// The top bar button. It shows the time left; its popup menu is still empty.
const FocusIndicator = GObject.registerClass(
class FocusIndicator extends PanelMenu.Button {
    _init() {
        super._init(0.0, 'Focus Timer');

        this._timer = new FocusTimer();
        this._timerId = this._timer.connect('changed', () => this._updateLabel());

        this._label = new St.Label({
            text: this._timer.formatTime(),
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'focus-timer-label',
        });
        this.add_child(this._label);
    }

    _updateLabel() {
        this._label.text = this._timer.formatTime();
    }

    destroy() {
        if (this._timer) {
            if (this._timerId) {
                this._timer.disconnect(this._timerId);
                this._timerId = 0;
            }
            this._timer.destroy();
            this._timer = null;
        }
        super.destroy();
    }
});

export default class FocusTimerExtension extends Extension {
    enable() {
        this._indicator = new FocusIndicator();
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator.destroy();
        this._indicator = null;
    }
}
