# GTK 4, Libadwaita and GNOME Shell

Open this after `SKILL.md` when the job is a GTK 4 or Libadwaita program, or a GNOME Shell extension. The widget names, defaults and deprecations below match GTK 4.22, Libadwaita 1.9 and GNOME Shell 50.1; on an older release, check a widget's version note before using it.

## What finished looks like

**A form in a dialog.** `content-width` of 480 to 560, set on purpose: without it an `AdwDialog` shrinks to fit its narrowest content and looks cramped. The title is in the middle with clear space on both sides. Fields are split into two or three `AdwPreferencesGroup`s by meaning, such as what it is, where it goes and when it runs, 24px apart, each with a short title when the meaning is not obvious. Up to about four short fields, put "Cancel" and the main verb in the header bar. With more, or when the title gets squeezed, put them in a bottom bar at the end, side by side, with the main one in the accent color. The whole form is visible with no scrolling. Leave `content-height` unset so the dialog ends right after the buttons, with no empty area.

**A main window.** Around 900 by 640. A header bar with the main action as a button with an icon and a word. Then the content in an `AdwClamp` of 700 to 860, or a sidebar and a content page when there are categories. Rows are `AdwActionRow`s with something to look at at the start (an icon on a tinted rounded square, a picture, or the first letter), title, subtitle, and at the end the state as a small filled label and the main action for that row. Group rows under titles with a count. When there are totals worth knowing, put them on top as two to four `card`s with a large `title-1` number and a `caption` below.

**An empty screen.** An `AdwStatusPage` with a large symbolic icon in the accent color, a title, one sentence, and a `pill` `suggested-action` button.

**A popup in the top bar.** The one value that matters is large, bold and centered at the top, in the full text color and never muted, with a short line of context under it. Then the main button, filled with the accent color, and the secondary one beside it with the same width. Then the choices, visible, with a clear mark on the selected one. Separate the parts with 12 to 18px or one separator, and keep the popup 280 to 360px wide.

Not when: the app already has its own window layout; match it.

## Pick the widget

- **Window with a header bar.** An `AdwApplicationWindow` whose content is an `AdwToolbarView`: add an `AdwHeaderBar` with `adw_toolbar_view_add_top_bar` (UI file: `<child type="top">`), and put the page in the content slot. In plain GTK use `GtkApplicationWindow` with a `GtkHeaderBar` as titlebar.
- **Settings page.** `AdwPreferencesDialog` holding `AdwPreferencesPage`s of `AdwPreferencesGroup`s. Rows: `AdwSwitchRow` for on/off, `AdwComboRow` for one of many, `AdwSpinRow` for numbers, `AdwEntryRow` and `AdwPasswordEntryRow` for text, `AdwActionRow` for a label with a control at its end, `AdwButtonRow` for an action, `AdwExpanderRow` for extra options. Set `search-enabled` TRUE when there is more than one page; `adw_preferences_dialog_add_toast` shows a toast over the pages.
- **List of options.** In settings, `AdwComboRow` opens a popover list and mirrors `GtkDropDown`. Elsewhere: `GtkDropDown` for one choice; `AdwToggleGroup` or `AdwInlineViewSwitcher` (1.7) for a few choices visible at once; `GtkListBox` with the `.boxed-list` class for a short list of rows; `GtkListView`, `GtkColumnView` or `GtkGridView` for long or column data.
- **Form in a dialog.** An `AdwDialog` with `content-width` 480 to 560 and an `AdwToolbarView`: `AdwHeaderBar` on top, an `AdwPreferencesPage` with two or three `AdwPreferencesGroup`s of rows as content, and for longer forms a bottom bar (`adw_toolbar_view_add_bottom_bar`) with "Cancelar" and the confirming verb. The confirming verb has `suggested-action`; when both sit in the header bar, set `show-end-title-buttons` and `show-start-title-buttons` to FALSE so there is no close button beside them; set the dialog's `default-widget` to the confirm button and `activates-default` TRUE on each `AdwEntryRow`.
- **Confirmation.** `AdwAlertDialog`: the heading is the question, the body states the consequence, two or three responses name their outcome, the destructive response gets `ADW_RESPONSE_DESTRUCTIVE`, and `default-response` names "cancel".
- **Passing message.** `AdwToast` added to an `AdwToastOverlay` with `adw_toast_overlay_add_toast`. Timeout defaults to 5 s; one optional button (`button-label` plus `action-name`), for example "Deshacer". For a warning that stays until fixed, use `AdwBanner` (`revealed`), not a toast, and keep errors that need a decision on the page.
- **Empty, error or loading page.** `AdwStatusPage`: `icon-name`, `title` (plain text), `description` (markup) and `child` for the action button. Add the `.compact` class in sidebars and popovers; for loading, set an `AdwSpinnerPaintable` as `paintable`.
- **Sidebar that folds.** `AdwNavigationSplitView` (1.4) with two `AdwNavigationPage`s, `sidebar` and `content`: `collapsed` TRUE turns it into a navigation stack with a back button, `show-content` picks the visible page. `AdwOverlaySplitView` is for a utility pane that slides over the content. `AdwSidebar` and `AdwViewSwitcherSidebar` need 1.9; on older releases put a `GtkListBox` with `.navigation-sidebar` inside the sidebar page.
- **Switching views.** `AdwViewStack` with `AdwViewSwitcher` as the header bar's `title-widget`; below 550sp reveal `AdwViewSwitcherBar` at the bottom and clear `title-widget`. `AdwInlineViewSwitcher` (1.7) is for a switcher inside a page.

Libadwaita 1.9 marks these as deprecated, with the replacement to use instead:

- 1.4: `AdwFlap` -> `AdwOverlaySplitView` or `AdwNavigationSplitView`; `AdwLeaflet` -> `AdwNavigationView` or `AdwNavigationSplitView`; `AdwSqueezer` -> `AdwBreakpoint` setters; `AdwViewSwitcherTitle` -> `AdwViewSwitcher` in the header bar with `AdwBreakpoint` and `AdwViewSwitcherBar`.
- 1.6: `AdwMessageDialog` -> `AdwAlertDialog`; `AdwPreferencesWindow` -> `AdwPreferencesDialog`; `AdwAboutWindow` -> `AdwAboutDialog`.
- 1.3 and 1.4: `adw_action_row_set_icon_name` -> `adw_action_row_add_prefix`; `adw_expander_row_set_icon_name` -> `adw_expander_row_add_prefix`; `adw_expander_row_add_action` -> `adw_expander_row_add_suffix`.

GTK 4.22 marks these as deprecated in 4.10 (4.18 for the shortcuts window):

- `GtkDialog` -> `GtkWindow` or `AdwDialog`; `GtkMessageDialog` -> `GtkAlertDialog` or `AdwAlertDialog`; `GtkFileChooserDialog`, `GtkFileChooserNative` -> `GtkFileDialog`; `GtkColorButton`, `GtkColorChooserDialog` -> `GtkColorDialogButton`, `GtkColorDialog`; `GtkFontButton` -> `GtkFontDialogButton`; `GtkComboBox` -> `GtkDropDown`; `GtkTreeView`, `GtkIconView` -> `GtkColumnView`, `GtkListView`, `GtkGridView`; `GtkInfoBar` -> `AdwBanner` or a `GtkRevealer` holding a box; `GtkAssistant` -> `AdwNavigationView` or a `GtkStack` with your own buttons; `GtkStatusbar` has no replacement (use a toast or a label); `GtkStyleContext` -> `gtk_widget_add_css_class` and `gtk_widget_remove_css_class`; `GtkAppChooserButton`, `GtkAppChooserDialog` -> a `GtkDropDown` or list you build; `GtkShortcutsWindow` -> `AdwShortcutsDialog` (1.8).

## Space and size

- Build gaps and margins from 6 and 12: 6 between an icon and its label, a title and its subtitle, or adjacent buttons; 12 for window and page margins and between related controls; 24 between sections. Use 36 or 48 only between whole regions. A settings or utility screen stays tighter than a reading screen.
- Standard containers already carry their spacing, so do not add margins inside them. `AdwPreferencesPage` uses 24px top and bottom, 12px at the sides and 24px between groups; `AdwPreferencesGroup` puts 6px between its header and rows; a row header has 12px side margins, 6px between elements and a 50px minimum height. Add margins to your own boxes and pages instead.
- `AdwClamp` limits reading width. Defaults are `maximum-size` 600 and `tightening-threshold` 400, in sp, so the measure follows text size. `AdwPreferencesPage` and `AdwStatusPage` already contain a clamp; wrap long text, documentation or a wide form in `AdwClamp`, and leave tables, media and list views unclamped.
- Window sizes. Libadwaita windows (`AdwWindow`, and `AdwApplicationWindow`, which shares its features) default to a minimum of 360×200 px. Start a main window at `default-width` 800 and `default-height` 600, the size Libadwaita's sidebar example uses. If 360×200 clips your content, set `width-request` and `height-request` on the window to the smallest size where nothing clips. A dialog in automatic presentation mode becomes a bottom sheet when the window is 450px wide or less, or 360px tall or less.
- `AdwBreakpoint` is a child of `AdwWindow`, `AdwApplicationWindow`, `AdwDialog` or `AdwBreakpointBin`, not part of `content`. Write its condition in `sp` units so it follows text size (`max-width: 400sp` to fold a sidebar, `max-width: 550sp` to move a view switcher to the bottom). Each setter sets a property while the condition holds and restores the previous value afterward. Keep the window's minimum size larger than the narrowest state you design.

```xml
<object class="AdwWindow">
  <property name="content">
    <object class="AdwNavigationSplitView" id="split_view"><!-- two AdwNavigationPage children -->
    </object>
  </property>
  <child>
    <object class="AdwBreakpoint">
      <condition>max-width: 400sp</condition>
      <setter object="split_view" property="collapsed">True</setter>
    </object>
  </child>
</object>
```

## Color and style

- In a Libadwaita app, write CSS with named theme colors and never a fixed hex for a background, text or border. They resolve for light, dark, high contrast and the person's accent color:
  - Surfaces and text: `@window_bg_color`, `@window_fg_color`, `@view_bg_color`, `@view_fg_color`, `@headerbar_bg_color`, `@headerbar_fg_color`, `@card_bg_color`, `@card_fg_color`, `@dialog_bg_color`, `@dialog_fg_color`, `@popover_bg_color`, `@popover_fg_color`, `@sidebar_bg_color`, `@sidebar_fg_color`, `@borders`, `@shade_color`.
  - Accent: `@accent_bg_color` with `@accent_fg_color` for a filled accent surface, `@accent_color` for accent text or an icon.
  - Meaning: `@error_color`, `@warning_color`, `@success_color` and `@destructive_color` for text and icons; the matching `@error_bg_color`, `@warning_bg_color`, `@success_bg_color`, `@destructive_bg_color` with `_fg_color` for filled marks.
  - For a tint, mix instead of inventing a color: `color-mix(in srgb, @warning_color 12%, @card_bg_color)`, which GTK 4.22 parses.
- For custom drawing, read `AdwStyleManager` (`dark`, `high-contrast`, `accent-color`, `accent-color-rgba`) or `adw_accent_color_to_rgba()` instead of sampling pixels. `accent-color-rgba` is a background color; take its foreground from `@accent_fg_color` in CSS. High contrast cannot be overridden by the app.
- Light and dark follow the system by default; leave `AdwStyleManager:color-scheme` at its default unless the app has its own appearance switch. In CSS, `@media (prefers-color-scheme: dark)` and `@media (prefers-contrast: more)` work in GTK 4.22, so custom rules need no fixed colors either.
- Ready-made classes in Libadwaita 1.9:
  - Buttons: `suggested-action`, `destructive-action`, `flat` (icon buttons in bars and rows), `raised`, `circular`, `pill` (a large rounded call-to-action button, for example "Empezar"; Libadwaita only), `linked` to join adjacent buttons.
  - Containers and lists: `card` (a 12px-radius surface, for figures and for groups that are not rows), `boxed-list` on a `GtkListBox`, `boxed-list-separate` for a row per card, `navigation-sidebar` on a `GtkListBox`, `toolbar` on a box used as a bar in `AdwToolbarView`.
  - Text: `title-1` (181%, weight 800), `title-2` and `title-3` (136%), `title-4` (118%), `heading` (bold), `body`, `caption` and `caption-heading` (82%), `numeric` (tabular figures), `monospace`, `dimmed`, `error`, `warning`, `success`, `accent`.
  - Rows: `property` on an `AdwActionRow` or `AdwExpanderRow` when a read-only value matters more than its name; combine it with `monospace` for IDs and paths.
- `dimmed` is the current name for muted text. `dim-label` still matches in Libadwaita 1.9 as an alias and is the only one of the two that plain GTK's built-in theme defines.
- When color is the content (chart series, swatches, syntax colors, cover art), keep those values in one place and draw everything around them with theme colors.

```css
.notes-card {
  background-color: @card_bg_color;
  color: @card_fg_color;
  border: 1px solid @borders;
  border-radius: 12px;
  padding: 12px;
}
.notes-card.due-soon {
  background-color: color-mix(in srgb, @warning_color 12%, @card_bg_color);
  border-color: @warning_color;
}
```

## Behavior

- One `suggested-action` per view or dialog, on the main verb. Use `destructive-action` only for deleting or discarding, and put it on the destructive button, never on cancel. If no action is primary, no button gets the accent.
- Header bar order, from start to end in a left-to-right language: back or navigation at the start, title in the center, then at the end the main action button, the menu button (`open-menu-symbolic`) and the window controls. The first widget given to `adw_header_bar_pack_end` lands nearest the window controls, so pack the menu button first and the main action second; `GtkHeaderBar` does the same. `AdwHeaderBar` places the window controls from the desktop's `gtk-decoration-layout`; do not set `decoration-layout` or draw your own controls. Keep the title short and secondary actions in the menu.
- Dialogs. In `AdwAlertDialog`, Escape activates `close-response` (default `"close"`) and Enter activates the response named in `default-response`, which becomes the default widget; without it, the last response added has focus. Set `default-response` to the safe response on destructive dialogs. In a custom `AdwDialog` form, set `default-widget` to the confirm button and `activates-default` TRUE on its `AdwEntryRow`s; Escape closes unless `can-close` is FALSE, in which case handle `close-attempt` (for example to ask before discarding changes).
- Mnemonics. A `_` before a letter turns Alt plus that letter into a shortcut when the label or button has `use-underline` TRUE; `AdwAlertDialog` response labels always read `_` as a mnemonic. Give unique letters to dialog responses and form labels, not to every toolbar button.
- Icon-only buttons need both a tooltip and an accessible name, because a tooltip is not read as the name. Use `gtk_accessible_update_property (GTK_ACCESSIBLE (button), GTK_ACCESSIBLE_PROPERTY_LABEL, _("Agregar"), -1)` or, in a UI file, `<accessibility><property name="label">Agregar</property></accessibility>`. A `PanelMenu.Button` in the shell takes its accessible name from its second constructor argument.
- Icons. Use symbolic names from the icon theme, such as `list-add-symbolic`, `document-open-symbolic`, `edit-delete-symbolic`, `edit-find-symbolic`, `open-menu-symbolic`, `go-previous-symbolic`, `view-refresh-symbolic`, `user-trash-symbolic`, `dialog-warning-symbolic`; do not ship a private SVG for a standard command.
- Motion. `AdwAnimation` follows `gtk-enable-animations` by default; before animating by hand, ask `adw_get_enable_animations(widget)`. In plain GTK read `GtkSettings:gtk-enable-animations`; in CSS put transitions under `@media (prefers-reduced-motion: no-preference)` or turn them off under `prefers-reduced-motion: reduce` (GTK 4.22 supports the query). When motion is off, jump to the final state and keep the meaning.
- Focus. Keep the platform focus ring; if you hide a native control, carry a visible focus mark yourself. Open a dialog with focus on its first field or its safe action, and let GTK return focus to the control that opened it.

```c
AdwDialog *dialog = adw_alert_dialog_new (_("¿Eliminar 3 archivos?"), _("Esta acción no se puede deshacer."));
adw_alert_dialog_add_response (ADW_ALERT_DIALOG (dialog), "cancel", _("_Cancelar"));
adw_alert_dialog_add_response (ADW_ALERT_DIALOG (dialog), "delete", _("_Eliminar 3 archivos"));
adw_alert_dialog_set_response_appearance (ADW_ALERT_DIALOG (dialog), "delete", ADW_RESPONSE_DESTRUCTIVE);
adw_alert_dialog_set_default_response (ADW_ALERT_DIALOG (dialog), "cancel");
g_signal_connect (dialog, "response", G_CALLBACK (on_delete_response), self);
adw_dialog_present (dialog, GTK_WIDGET (self));
```

## Text

- Wrap visible text in gettext: `_("...")` in C, `translatable="yes"` in UI files, `this.gettext()` in a GNOME Shell `Extension`. Use `ngettext()` for counts ("1 archivo", "3 archivos") and `C_()` or `this.pgettext()` when a word needs context. Translate whole sentences with placeholders (`_("Se eliminaron %d archivos")`) and never glue translated pieces together.
- Wording. Use sentence case ("Guardar cambios", "Nombre para mostrar"). Header bar buttons are verbs that name the result ("Agregar", "Abrir", "Guardar"), and dialog responses repeat the verb ("Eliminar 3 archivos", "Descartar cambios"), not "Aceptar". Add "…" (one character) when the action opens another dialog or window that needs input ("Abrir…", "Exportar…"), and omit it when the action happens at once. Keep one name per thing through the app.
- Spanish. Leave room for roughly 30% more text than English: no fixed widths or heights on labels, buttons or header bar titles, and let labels wrap. Check the real strings ("Nombre para mostrar", "No se pudo guardar el archivo", "Restablecer valores") in a narrow window. Correct forms: "¿Eliminar 3 archivos?", "¡Listo!", "Configuración", "Búsqueda", "Año".
- Long names. In an `AdwActionRow`, the title wraps by default; set `title-lines` to 1 to cut it at one line. For a `GtkLabel`, set `ellipsize` to `PANGO_ELLIPSIZE_END`, give it `hexpand` TRUE (an ellipsized label asks only for room for "..."), and set `tooltip-text` to the full name. Whenever text is shortened, the full value stays reachable on hover, in a detail view or as selectable text.
- User-supplied names in `AdwToast` titles, `AdwBanner` titles, `AdwStatusPage` descriptions and `AdwActionRow` titles and subtitles are read as Pango markup by default. Set `use-markup` FALSE on that widget or row, or escape the text, so a name containing `&` or `<` shows as written.

## Plain GTK without Libadwaita

- Still applies: steps of 6 and 12, one suggested action, the header bar order with a `GtkHeaderBar` set as the window's titlebar, Enter and Escape in dialogs, mnemonics, accessible names on icon-only buttons, symbolic icons, ellipsizing with a tooltip, gettext and the wording above, focus rings and reduced motion.
- Use the GTK widgets that replace the deprecated ones: `GtkAlertDialog` with `cancel-button` and `default-button` indices for confirmations; `GtkFileDialog`, `GtkColorDialogButton` and `GtkFontDialogButton` for pickers; `GtkDropDown` for one of many; `GtkStack` with `GtkStackSwitcher` or `GtkToggleButton`s for views; a `GtkRevealer` with a box for a dismissible bar; `GtkListBox` or `GtkListView` for lists. For a custom modal dialog, use a `GtkWindow` with `modal` TRUE, `gtk_window_set_default_widget` and your own button row with at least 6px between buttons.
- Theme colors come from the GTK theme: `@theme_bg_color`, `@theme_fg_color`, `@theme_base_color`, `@theme_text_color`, `@theme_selected_bg_color`, `@theme_selected_fg_color`, `@borders`. The `@window_*`, `@card_*`, `@accent_bg_color`, `@accent_fg_color`, `@sidebar_*` and semantic `@*_bg_color` names belong to Libadwaita's stylesheet, so do not use them unless the project loads that stylesheet.
- GTK's built-in Default theme styles `suggested-action`, `destructive-action`, `flat`, `circular`, `linked`, `boxed-list` (on a `GtkListBox`, with 8px corners), `navigation-sidebar`, `title-1` to `title-4`, `heading`, `body`, `caption`, `caption-heading`, `monospace` and `dim-label`. `card`, `pill`, `raised`, `property`, `numeric`, `dimmed`, `boxed-list-separate` and `compact` come from Libadwaita; without it, use `dim-label` and a bordered box where you would have used a card.
- This section does not apply when the project already links Libadwaita; there the classes and colors above are available.

## GNOME Shell extensions

- St and Clutter are not GTK. You get St actors (`St.BoxLayout`, `St.Label`, `St.Icon`, `St.Button`), Clutter layout and `PopupMenu` items; `Gtk*` widgets, GTK CSS and GTK style classes do not exist in the shell.
- Build menus from the shell's items: `PopupMenu.PopupSwitchMenuItem` for a switch (`connect('toggled', (item, state) => ...)`), `PopupMenu.PopupMenuItem` for an action (`activate`), `PopupMenu.PopupMenuSection` to group items, `PopupMenu.PopupSeparatorMenuItem` between groups. `PopupMenu.PopupImageMenuItem` adds an icon and `PopupMenu.PopupSubMenuMenuItem` nests a submenu. GNOME Shell 50 has no slider row in `PopupMenu`: for a slider use `QuickSlider` from `resource:///org/gnome/shell/ui/quickSettings.js` and add it through a `SystemIndicator` passed to `Main.panel.statusArea.quickSettings.addExternalIndicator(indicator)`, or embed `Slider` from `ui/slider.js` in a `PopupBaseMenuItem` with an accessible name and Left and Right key handling.
- The shell theme styles menus and controls. Use its classes where one fits: `system-status-icon` on the panel icon, `popup-menu-icon` on icons in menu rows, `icon-button` and `flat` on square icon buttons. Leave colors, radii and padding to those classes so user themes keep working.
- Prefix every class you define, for example `notes-sync-icon`, and scope selectors to that prefix. Your `stylesheet.css` is loaded into the global shell theme, so a selector such as `.popup-menu-item` or `.panel-button` restyles every menu in the shell; do not restyle the panel, quick settings, overview, dash, lock screen or another extension's actors. An extension whose stated purpose is theming the shell is the exception, and it should put the original look back in `disable()`.
- GNOME Shell 50 loads `stylesheet-light.css` or `stylesheet-dark.css` from the extension folder when present, falls back to `stylesheet.css`, and reloads the file when the color scheme changes. Ship both color variants instead of tracking the scheme yourself, and use `-st-accent-color` and `-st-accent-fg-color` for accent fills instead of a fixed accent hex.
- St's CSS is a small subset of GTK's. `var(--x)`, `calc()`, `:not()`, `::before` and `@media` conditions do not work (`@media` blocks are ignored), and nesting like `& .child` is a parse error that rejects the whole file and stops the extension from activating. What does work: `.class` and `#id` selectors, descendant and `>` child selectors, `:hover`, `:focus`, `:active`, `:checked`, `:insensitive`, `:selected`, `:ltr`, `:rtl`, `!important`, `transition-duration`, `box-shadow`, `outline`, `-st-icon-style`, `st-mix()`, `st-darken()`, `st-lighten()` and `st-transparentize()`.
- Keep the top bar item small: a `PanelMenu.Button` holding one `St.Icon` with `style_class: 'system-status-icon'`, with the extension name as its accessible name. No text label, wide spacer or custom background in the panel; put counts and labels in the popup menu.
- `enable()` must work again after `disable()`. In `disable()`, destroy the indicator and every quick settings item you added (`quickSettingsItems.forEach(item => item.destroy())`, then the `SystemIndicator`), disconnect signals with `disconnectObject()`, remove GLib sources, and set fields to `null`. The sample is the body of an `Extension` subclass (`resource:///org/gnome/shell/extensions/extension.js`); `St`, `Main`, `PanelMenu` and `PopupMenu` are the imports from `gi://St` and `resource:///org/gnome/shell/ui/`.

```js
enable() {
    this._item = new PopupMenu.PopupSwitchMenuItem(this.gettext('Sincronizar'), false);
    this._item.connectObject('toggled', (_item, on) => this._setSync(on), this);
    this._indicator = new PanelMenu.Button(0.0, this.metadata.name, false);
    this._indicator.add_child(new St.Icon({ icon_name: 'view-refresh-symbolic', style_class: 'system-status-icon notes-icon' }));
    this._indicator.menu.addMenuItem(this._item);
    Main.panel.addToStatusArea(this.uuid, this._indicator);
}
disable() {
    this._item.disconnectObject(this); this._indicator.destroy();
    this._item = this._indicator = null;
}
```

## Look at the result without the live desktop

- For a GTK or Libadwaita app, run it on a private X server with `xvfb-run -a env GDK_BACKEND=x11 ./app`, adding `-s "-screen 0 1280x800x24"` before the program for the screen size. To capture, start the app in the background inside the same `xvfb-run -a` command, wait for the first frame, grab the private display with an X11 capture tool such as `ffmpeg -loglevel error -f x11grab -video_size 1280x800 -i "$DISPLAY" -frames:v 1 shot.png`, then stop the app. Nothing appears on the person's screen. If the app needs a session bus, start a private one with `dbus-run-session` and a temporary `XDG_RUNTIME_DIR` (mode 700); with the real one, helper services started there can unmount folders the live desktop is using.
- Check both schemes and the longest text in one run. In a Libadwaita app set `AdwStyleManager:color-scheme` to `ADW_COLOR_SCHEME_FORCE_LIGHT` and later `ADW_COLOR_SCHEME_FORCE_DARK` from the test build (Libadwaita ignores `GTK_THEME`); open the real dialog, toast, empty page and narrow window, and keep the normal default in shipped code.
- For an extension, run a private headless shell with its own folders and session bus. Create a temporary folder, point `HOME`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME` and `XDG_RUNTIME_DIR` (mode 700) at it, put the extension under `$XDG_DATA_HOME/gnome-shell/extensions/<uuid>/`, enable it with `GSETTINGS_BACKEND=keyfile` in `$XDG_CONFIG_HOME/glib-2.0/settings/keyfile` (`[org/gnome/shell]`, `enabled-extensions=['<uuid>']`, `disable-user-extensions=false`), and run `dbus-run-session -- env -u DISPLAY -u WAYLAND_DISPLAY gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800 --unsafe-mode`. Read extension messages and JS errors in the shell log.
- On that private bus, call `org.gnome.Shell.Extensions` methods `DisableExtension` and `EnableExtension` with the UUID (object path `/org/gnome/Shell/Extensions`) to check that `disable()` and a second `enable()` leave no errors. In `--unsafe-mode`, `org.gnome.Shell.Eval` on `/org/gnome/Shell` runs JavaScript in the shell: open your menu with `Main.panel.statusArea['<uuid>'].menu.open()`, inspect actors, and save a stage capture with `Shell.Screenshot` into a `Gio.FileOutputStream` inside the temporary folder. Never point this at the live session bus.

## Before you finish

Answer yes or no for each by looking at the running result:

1. Does each window use the platform header bar, with the main verb at the end, the menu button before the window controls and no hand-drawn window buttons?
2. Is there at most one `suggested-action` per view or dialog, and does each destructive action carry `destructive-action` or `ADW_RESPONSE_DESTRUCTIVE`?
3. Do settings and forms use Libadwaita rows in an `AdwPreferencesGroup`, with none of the deprecated widgets (`AdwMessageDialog`, `AdwPreferencesWindow`, `GtkComboBox`, `GtkMessageDialog`, `GtkInfoBar`) still in the code?
4. At the narrow breakpoint (about 400px wide with default text), does the sidebar fold into navigation, and do all labels and buttons in the longest Spanish text wrap or ellipsize without clipping or sideways scroll?
5. In light, dark and high contrast, do text, surfaces, borders and accent stay readable with no fixed hex values in the app's CSS outside content colors?
6. Does Escape close the top dialog, does Enter trigger its default response, and is the safe response the default on destructive dialogs?
7. Does every icon-only button have both a tooltip and an accessible name, and does every shortened name keep its full text reachable?
8. Are animations and CSS transitions off when reduced motion or `gtk-enable-animations` is off?
9. For an extension, is every custom class prefixed, is the top bar item one small symbolic icon, and does disabling then enabling the extension leave no error and no leftover actor or quick settings item?
10. Is every dialog at least 480px wide with its title and buttons clear of each other, and does no window have a large empty area by accident?
11. Was the result checked under `xvfb-run -a` or in the private headless shell, never on the live desktop?
