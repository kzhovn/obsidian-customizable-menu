import { Command, Plugin, Menu } from 'obsidian';
import CustomMenuSettingsTab, { CustomMenuSettings, DEFAULT_SETTINGS } from './ui/settingsTab';
import { around } from 'monkey-around';

export default class CustomMenuPlugin extends Plugin {
	settings: CustomMenuSettings;

	async onload() {
		console.log('Loading customizable menu');

		await this.loadSettings();
		this.addSettingTab(new CustomMenuSettingsTab(this.app, this));

		this.settings.menuCommands.forEach(command => {
			this.addMenuItem(command);
		});

		// Filter items before Obsidian renders: native menus are built from menu.items, not the DOM, so CSS can't hide them.
		const settings = () => this.settings;
		this.register(around(Menu.prototype, {
			showAtPosition(old) {
				return function (...args: Parameters<Menu["showAtPosition"]>) {
					hideItems(this, settings().hideTitles);
					return old.apply(this, args);
				};
			}
		}));
	}

	//add command to right-click menu
	addMenuItem(command: Command) {
		this.registerEvent(
			this.app.workspace.on("editor-menu", (menu) => {
				menu.addItem((item) => {
					item.setTitle(command.name)
					.setIcon(command.icon)
					.onClick(() => {
						//@ts-ignore
						this.app.commands.executeCommandById(command.id);
					});
				});
			})
		);
	}

	//add command to the list of commands to be added to right-click menu (persistent, saved in settings)
	async addMenuItemSetting(command: Command, settingTab: CustomMenuSettingsTab) {
		this.addMenuItem(command);
		this.settings.menuCommands.push(command);
		await this.saveSettings();

		settingTab.display(); //refresh settings tab
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

// items, titleEl and submenu are private Obsidian API (Obsidian's own native-menu code reads them the same way).
function hideItems(menu: any, hidden: string[]) {
	menu.items = menu.items.filter((item: any) => {
		if (item.submenu) hideItems(item.submenu, hidden);
		const title = item.titleEl?.getText();
		return !(title && hidden.includes(title));
	});
}
