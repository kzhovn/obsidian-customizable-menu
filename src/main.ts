import { Command, Plugin, Menu, EventRef } from 'obsidian';
import CustomMenuSettingsTab, { CustomMenuSettings, DEFAULT_SETTINGS } from './ui/settingsTab';
import { around } from 'monkey-around';

export default class CustomMenuPlugin extends Plugin {
	settings: CustomMenuSettings;
	menuEventRefs: EventRef[] = [];

	async onload() {
		console.log('Loading customizable menu');

		await this.loadSettings();
		this.addSettingTab(new CustomMenuSettingsTab(this.app, this));

		this.register(() => {
			this.menuEventRefs.forEach(ref => this.app.workspace.offref(ref));
			this.menuEventRefs = [];
		});
		this.settings.menuCommands.forEach(command => {
			this.addMenuItem(command);
		});

		// Filter items before Obsidian renders: native menus are built from menu.items, not the DOM, so CSS can't hide them.
		// showAtMouseEvent too, in case older versions don't route it through showAtPosition; filtering twice is harmless.
		const settings = () => this.settings;
		const hideFirst = (old: (...args: any[]) => Menu) => function (this: Menu, ...args: any[]) {
			hideItems(this, settings().hideTitles);
			return old.apply(this, args);
		};
		this.register(around(Menu.prototype, { showAtPosition: hideFirst, showAtMouseEvent: hideFirst }));
	}

	//add command to right-click menu
	addMenuItem(command: Command) {
		const ref = this.app.workspace.on("editor-menu", (menu) => {
			menu.addItem((item) => {
				item.setTitle(command.name)
				.setIcon(command.icon)
				.onClick(() => {
					//@ts-ignore
					this.app.commands.executeCommandById(command.id);
				});
			});
		});
		this.menuEventRefs.push(ref);
	}

	//re-register menu items so a changed order in settings takes effect without restarting
	refreshMenuItems() {
		this.menuEventRefs.forEach(ref => this.app.workspace.offref(ref));
		this.menuEventRefs = [];
		this.settings.menuCommands.forEach(command => this.addMenuItem(command));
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

// items, titleEl, submenu and dom are private Obsidian API (Obsidian's own native-menu code reads them the same way).
// Removed items are also detached, for older versions that attach each item's DOM in addItem rather than on show.
function hideItems(menu: any, hidden: string[]) {
	const isSeparator = (item: any) => !item.titleEl;
	const kept: any[] = [];
	for (const item of menu.items) {
		let hide = false;
		if (!isSeparator(item)) {
			const sub = item.submenu;
			if (sub?.items.length) {
				hideItems(sub, hidden);
				hide = !sub.items.length;
			}
			const title = item.titleEl.getText();
			hide ||= !!title && hidden.includes(title);
		} else {
			// Hiding can leave leading or doubled separators.
			hide = !kept.length || isSeparator(kept[kept.length - 1]);
		}
		if (hide) item.dom?.detach();
		else kept.push(item);
	}
	while (kept.length && isSeparator(kept[kept.length - 1])) kept.pop().dom?.detach();
	menu.items = kept;
}
