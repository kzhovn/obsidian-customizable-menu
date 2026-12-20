import { PluginSettingTab, App, Setting, setIcon, Command, debounce } from "obsidian";
import CustomMenuPlugin from "src/main";
import CommandSuggester from "./commandSuggester";
import IconPicker from "./iconPicker";


export interface CustomMenuSettings {
    menuCommands: Command[];
    hideTitles: string[];
}

export const DEFAULT_SETTINGS: CustomMenuSettings = {
    menuCommands: [],
    hideTitles: [],
}


export default class CustomMenuSettingsTab extends PluginSettingTab {
    plugin: CustomMenuPlugin;

    constructor(app: App, plugin: CustomMenuPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        let { containerEl } = this;
        containerEl.empty();
        containerEl.createEl('h2', { text: 'Add commands' });

        new Setting(containerEl)
            .setName("Add command to menu")
            .setDesc("Add a new command to the right-click menu")
            .addButton((button) => {
                button.setButtonText("Add Command")
                    .onClick(() => {
                        new CommandSuggester(this.plugin, this).open();
                    });
            });

        const commandsEl = containerEl.createDiv({ cls: "custom-menu-command-list" });
        let draggedIndex: number | null = null;

        this.plugin.settings.menuCommands.forEach((command, index) => {
            const iconDiv = createDiv({ cls: "custom-menu-settings-icon" });
            setIcon(iconDiv, command.icon);
            const setting = new Setting(commandsEl)
                .setName(command.name)
                .addExtraButton(button => {
                    button.setIcon("trash")
                        .setTooltip("Remove command")
                        .onClick(async () => {
                            this.plugin.settings.menuCommands.remove(command);
                            await this.plugin.saveSettings();
                            this.plugin.refreshMenuItems();
                            this.display();
                        })
                })
                .addExtraButton(button => {
                    button.setIcon("gear")
                        .setTooltip("Edit icon")
                        .onClick(() => {
                            new IconPicker(new CommandSuggester(this.plugin, this), command, true).open(); //rewrite icon picker so it isn't taking a command suggester
                        })
                });
            setting.nameEl.prepend(iconDiv);
            setting.nameEl.addClass("custom-menu-flex");

            // Drag handle for reordering
            const handle = createDiv({ cls: "custom-menu-drag-handle" });
            handle.setAttribute("draggable", "true");
            handle.setAttribute("aria-label", "Drag to reorder");
            setIcon(handle, "grip-vertical");
            setting.settingEl.prepend(handle);
            setting.settingEl.addClass("custom-menu-draggable");

            handle.addEventListener("dragstart", (e: DragEvent) => {
                draggedIndex = index;
                e.dataTransfer?.setData("text/plain", String(index));
                if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
                e.dataTransfer?.setDragImage(setting.settingEl, 20, 20);
                setting.settingEl.addClass("custom-menu-dragging");
            });

            handle.addEventListener("dragend", () => {
                draggedIndex = null;
                setting.settingEl.removeClass("custom-menu-dragging");
                commandsEl.querySelectorAll<HTMLElement>(".custom-menu-drop-before, .custom-menu-drop-after")
                    .forEach(el => el.removeClass("custom-menu-drop-before", "custom-menu-drop-after"));
            });

            const clearDropIndicator = () => {
                setting.settingEl.removeClass("custom-menu-drop-before", "custom-menu-drop-after");
            };

            setting.settingEl.addEventListener("dragover", (e: DragEvent) => {
                if (draggedIndex === null) return;
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                const rect = setting.settingEl.getBoundingClientRect();
                const after = e.clientY > rect.top + rect.height / 2;
                setting.settingEl.toggleClass("custom-menu-drop-after", after);
                setting.settingEl.toggleClass("custom-menu-drop-before", !after);
            });

            setting.settingEl.addEventListener("dragleave", clearDropIndicator);

            setting.settingEl.addEventListener("drop", async (e: DragEvent) => {
                e.preventDefault();
                clearDropIndicator();
                if (draggedIndex === null || draggedIndex === index) return;

                const rect = setting.settingEl.getBoundingClientRect();
                const after = e.clientY > rect.top + rect.height / 2;
                const commands = this.plugin.settings.menuCommands;
                let insertIndex = after ? index + 1 : index;
                if (draggedIndex < insertIndex) insertIndex--;

                const [moved] = commands.splice(draggedIndex, 1);
                commands.splice(insertIndex, 0, moved);
                draggedIndex = null;

                await this.plugin.saveSettings();
                this.plugin.refreshMenuItems();
                this.display();
            });
        });

        /* Hide commands */
        containerEl.createEl('h2', { text: 'Hide commands' });

        // https://github.com/ozntel/file-explorer-note-count/blob/main/src/settings.ts#L117=
        new Setting(containerEl)
            .setDesc("Enter the names of the commands as a comma-separated list. Commands are case-sensitive.")
            .addTextArea(text => {
                const onChange = async (value: string) => {
                    const list = value.split(',').map((v) => v.trim()).filter(Boolean);
                    this.plugin.settings.hideTitles = list;
                    await this.plugin.saveSettings();
                };
                text.setPlaceholder(
                    'Enter commands to hide',
                );
                text.setValue(
                    this.plugin.settings.hideTitles.join(', '),
                ).onChange(debounce(onChange, 500, true));
                text.inputEl.rows = 5;
                text.inputEl.cols = 30;
            });
    }
}



