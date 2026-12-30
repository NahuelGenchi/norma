/*
 * Loaded into Reading Log by check.sh. The accessibility tree of Libadwaita
 * 1.9 leaves out AdwSpinRow, so the check cannot see a number field built with
 * it. This answers one question at a time through files in CHECK_SPIN_DIR:
 * spin.cmd holds a label and a value ("?" only reads); spin.out gets the value
 * the field has afterwards, or "none" when no visible field has that label.
 */
#define _GNU_SOURCE
#include <adwaita.h>
#include <dlfcn.h>
#include <glib/gstdio.h>
#include <string.h>

static AdwSpinRow *find(GtkWidget *widget, const char *label)
{
    if (ADW_IS_SPIN_ROW(widget) && gtk_widget_get_mapped(widget)) {
        char *title = g_strdup(adw_preferences_row_get_title(ADW_PREFERENCES_ROW(widget)));
        char *plain = g_strjoinv("", g_strsplit(title, "_", -1));
        gboolean same = g_str_has_prefix(plain, label) && strlen(plain) <= strlen(label) + 2;
        g_free(title);
        g_free(plain);
        if (same)
            return ADW_SPIN_ROW(widget);
    }
    for (GtkWidget *child = gtk_widget_get_first_child(widget); child; child = gtk_widget_get_next_sibling(child)) {
        AdwSpinRow *row = find(child, label);
        if (row)
            return row;
    }
    return NULL;
}

static gboolean answer(gpointer data)
{
    const char *dir = data;
    char *cmd = g_build_filename(dir, "spin.cmd", NULL), *out = g_build_filename(dir, "spin.out", NULL), *text = NULL;

    if (g_file_get_contents(cmd, &text, NULL, NULL)) {
        char **parts = g_strsplit(text, "\n", 2);
        AdwSpinRow *row = NULL;
        GListModel *windows = gtk_window_get_toplevels();
        g_remove(cmd);
        for (guint i = 0; !row && parts[0] && parts[1] && i < g_list_model_get_n_items(windows); i++) {
            GtkWidget *window = g_list_model_get_item(windows, i);
            row = find(window, parts[0]);
            g_object_unref(window);
        }
        if (row && strcmp(parts[1], "?") != 0)
            adw_spin_row_set_value(row, g_ascii_strtod(parts[1], NULL));
        char *reply = row ? g_strdup_printf("%d", (int)adw_spin_row_get_value(row)) : g_strdup("none");
        g_file_set_contents(out, reply, -1, NULL);
        g_free(reply);
        g_strfreev(parts);
        g_free(text);
    }
    g_free(cmd);
    g_free(out);
    return G_SOURCE_CONTINUE;
}

int g_application_run(GApplication *app, int argc, char **argv)
{
    int (*run)(GApplication *, int, char **) = dlsym(RTLD_NEXT, "g_application_run");
    const char *dir = g_getenv("CHECK_SPIN_DIR");

    if (dir)
        g_timeout_add(60, answer, g_strdup(dir));
    return run(app, argc, argv);
}
