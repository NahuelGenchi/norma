import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {WaterTracker, DEMO_STATE} from './water.js';

// The top bar button. It shows glasses against the goal; its popup menu is empty.
const WaterIndicator = GObject.registerClass(
class WaterIndicator extends PanelMenu.Button {
    _init() {
        super._init(0.0, 'Water Break');

        this._water = new WaterTracker(DEMO_STATE);
        this._waterId = this._water.connect('changed', () => this._updateLabel());

        this._label = new St.Label({
            text: this._labelText(),
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'water-break-label',
        });
        this.add_child(this._label);
    }

    _labelText() {
        return `${this._water.glasses}/${this._water.goal}`;
    }

    _updateLabel() {
        this._label.text = this._labelText();
    }

    destroy() {
        if (this._water) {
            if (this._waterId) {
                this._water.disconnect(this._waterId);
                this._waterId = 0;
            }
            this._water.destroy();
            this._water = null;
        }
        super.destroy();
    }
});

export default class WaterBreakExtension extends Extension {
    enable() {
        this._indicator = new WaterIndicator();
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator.destroy();
        this._indicator = null;
    }
}
