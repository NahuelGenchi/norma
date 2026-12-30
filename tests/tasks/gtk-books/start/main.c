/*
 * Reading Log: a small reading tracker.
 *
 * The main window currently shows the book titles as plain labels in a column.
 */
#include <adwaita.h>
#include <string.h>

#include "books.h"

typedef enum {
    STR_APP_TITLE,
    STR_STATUS_READING,
    STR_STATUS_FINISHED,
    STR_STATUS_WANT_TO_READ,
    STR_COUNT
} StringId;

/* All of the text, in English and Spanish. LANG picks the column. */
static const char *const text[STR_COUNT][2] = {
    [STR_APP_TITLE] = {"Reading Log", "Registro de lectura"},
    [STR_STATUS_READING] = {"Reading", "Leyendo"},
    [STR_STATUS_FINISHED] = {"Finished", "Terminados"},
    [STR_STATUS_WANT_TO_READ] = {"Want to read", "Por leer"},
};

static int language = 0;

static const char *tr(StringId id)
{
    return text[id][language];
}

static void choose_language(void)
{
    const char *lang = g_getenv("LANG");

    language = (lang != NULL && g_str_has_prefix(lang, "es")) ? 1 : 0;
}

static void on_activate(GtkApplication *app, gpointer user_data)
{
    (void)user_data;

    GtkWidget *window = adw_application_window_new(app);
    gtk_window_set_title(GTK_WINDOW(window), tr(STR_APP_TITLE));
    gtk_window_set_default_size(GTK_WINDOW(window), 900, 640);

    GtkWidget *scrolled = gtk_scrolled_window_new();
    gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(scrolled),
                                   GTK_POLICY_NEVER, GTK_POLICY_AUTOMATIC);

    GtkWidget *column = gtk_box_new(GTK_ORIENTATION_VERTICAL, 12);
    gtk_widget_set_margin_top(column, 24);
    gtk_widget_set_margin_bottom(column, 24);
    gtk_widget_set_margin_start(column, 24);
    gtk_widget_set_margin_end(column, 24);

    int count = 0;
    Book *books = books_list(&count);
    for (int i = 0; i < count; i++) {
        GtkWidget *label = gtk_label_new(books[i].title);
        gtk_label_set_xalign(GTK_LABEL(label), 0.0f);
        gtk_label_set_wrap(GTK_LABEL(label), TRUE);
        gtk_box_append(GTK_BOX(column), label);
    }

    gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(scrolled), column);
    adw_application_window_set_content(ADW_APPLICATION_WINDOW(window), scrolled);
    gtk_window_present(GTK_WINDOW(window));
}

int main(int argc, char *argv[])
{
    choose_language();

    /* --empty and --add are recognized but have no effect yet. */
    GPtrArray *args = g_ptr_array_new();
    g_ptr_array_add(args, argv[0]);
    for (int i = 1; i < argc; i++) {
        if (g_strcmp0(argv[i], "--empty") != 0 && g_strcmp0(argv[i], "--add") != 0)
            g_ptr_array_add(args, argv[i]);
    }
    g_ptr_array_add(args, NULL);

    AdwApplication *app = adw_application_new("com.example.ReadingLog",
                                              G_APPLICATION_DEFAULT_FLAGS);
    g_signal_connect(app, "activate", G_CALLBACK(on_activate), NULL);

    int status = g_application_run(G_APPLICATION(app), (int)args->len - 1,
                                   (char **)args->pdata);

    g_ptr_array_unref(args);
    g_object_unref(app);
    return status;
}
