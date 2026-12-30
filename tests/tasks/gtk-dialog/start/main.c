/*
 * Photo Backup: copies photos from a source folder into a backup folder.
 *
 * The main window shows the list of backups, which is empty for now, and a
 * "New backup" button that opens the dialog where a backup is set up.
 */
#include <adwaita.h>
#include <string.h>

typedef enum {
    STR_APP_TITLE,
    STR_NEW_BACKUP,
    STR_NO_BACKUPS,
    STR_NO_BACKUPS_HINT,
    STR_COUNT
} StringId;

/* All of the text, in English and Spanish. LANG picks the column. */
static const char *const text[STR_COUNT][2] = {
    [STR_APP_TITLE] = {"Photo Backup", "Copia de fotos"},
    [STR_NEW_BACKUP] = {"New backup", "Nueva copia"},
    [STR_NO_BACKUPS] = {"No backups yet", "Aún no hay copias"},
    [STR_NO_BACKUPS_HINT] = {
        "Backups you create will appear here.",
        "Las copias que crees aparecerán aquí.",
    },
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

static GtkWidget *main_window = NULL;
static GtkWidget *backups_list = NULL;
static gboolean open_dialog_on_start = FALSE;

/* Opens the "New backup" dialog. It has no content yet. */
static void show_new_backup_dialog(void)
{
    AdwDialog *dialog = adw_dialog_new();
    adw_dialog_set_title(dialog, tr(STR_NEW_BACKUP));

    GtkWidget *toolbar = adw_toolbar_view_new();
    adw_toolbar_view_add_top_bar(ADW_TOOLBAR_VIEW(toolbar), adw_header_bar_new());

    /* The form goes in this box. */
    GtkWidget *form = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    adw_toolbar_view_set_content(ADW_TOOLBAR_VIEW(toolbar), form);

    adw_dialog_set_child(dialog, toolbar);
    adw_dialog_present(dialog, main_window);
}

static void on_new_backup_clicked(GtkButton *button, gpointer user_data)
{
    (void)button;
    (void)user_data;

    show_new_backup_dialog();
}

static void on_activate(GtkApplication *app, gpointer user_data)
{
    (void)user_data;

    main_window = adw_application_window_new(app);
    gtk_window_set_title(GTK_WINDOW(main_window), tr(STR_APP_TITLE));
    gtk_window_set_default_size(GTK_WINDOW(main_window), 900, 640);

    GtkWidget *toolbar = adw_toolbar_view_new();

    GtkWidget *header = adw_header_bar_new();
    GtkWidget *new_button = gtk_button_new_with_label(tr(STR_NEW_BACKUP));
    g_signal_connect(new_button, "clicked", G_CALLBACK(on_new_backup_clicked), NULL);
    adw_header_bar_pack_end(ADW_HEADER_BAR(header), new_button);
    adw_toolbar_view_add_top_bar(ADW_TOOLBAR_VIEW(toolbar), header);

    /* The list of backups, empty until a backup is created. */
    backups_list = gtk_list_box_new();
    gtk_list_box_set_selection_mode(GTK_LIST_BOX(backups_list), GTK_SELECTION_NONE);

    GtkWidget *empty = adw_status_page_new();
    adw_status_page_set_icon_name(ADW_STATUS_PAGE(empty), "folder-pictures-symbolic");
    adw_status_page_set_title(ADW_STATUS_PAGE(empty), tr(STR_NO_BACKUPS));
    adw_status_page_set_description(ADW_STATUS_PAGE(empty), tr(STR_NO_BACKUPS_HINT));
    gtk_list_box_set_placeholder(GTK_LIST_BOX(backups_list), empty);

    GtkWidget *scrolled = gtk_scrolled_window_new();
    gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(scrolled),
                                   GTK_POLICY_NEVER, GTK_POLICY_AUTOMATIC);
    gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(scrolled), backups_list);
    adw_toolbar_view_set_content(ADW_TOOLBAR_VIEW(toolbar), scrolled);

    adw_application_window_set_content(ADW_APPLICATION_WINDOW(main_window), toolbar);
    gtk_window_present(GTK_WINDOW(main_window));

    if (open_dialog_on_start)
        show_new_backup_dialog();
}

int main(int argc, char *argv[])
{
    choose_language();

    /* --dialog opens the New backup dialog straight away. */
    GPtrArray *args = g_ptr_array_new();
    g_ptr_array_add(args, argv[0]);
    for (int i = 1; i < argc; i++) {
        if (g_strcmp0(argv[i], "--dialog") == 0)
            open_dialog_on_start = TRUE;
        else
            g_ptr_array_add(args, argv[i]);
    }
    g_ptr_array_add(args, NULL);

    AdwApplication *app = adw_application_new("com.example.PhotoBackup",
                                              G_APPLICATION_DEFAULT_FLAGS);
    g_signal_connect(app, "activate", G_CALLBACK(on_activate), NULL);

    int status = g_application_run(G_APPLICATION(app), (int)args->len - 1,
                                   (char **)args->pdata);

    g_ptr_array_unref(args);
    g_object_unref(app);
    return status;
}
