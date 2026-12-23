# Encounter Creator

A free web app for Dungeons & Dragons game masters. You can build monster stat blocks, show several of them side by side while you play, plan sessions and campaigns, and keep your own magic items.

**Open it here:** https://user-gk24.github.io/encounter-creator/

It runs in the browser on a computer, tablet or phone. You don't need to install anything or create an account. Everything is saved in your browser, or in the cloud if you log in (see [Saving and the cloud](#saving-and-the-cloud)).

> Built with the help of [Claude](https://claude.ai), Anthropic's AI assistant. Claude wrote much of the code and the tests, guided, reviewed and tested by the author.

---

## Features

- **Builder:** fill in a form and the stat block updates as you type, in the 2024 style (like the 2024 Monster Manual / SRD 5.2) or the classic 2014 style.
- **Viewer:** show several monsters and magic items next to each other at the table.
- **Session Prep:** plan a game night in blocks (story, combat, riddle, lore …) with people, places, pictures, loot and monsters. Group sessions into campaigns, with a party list, a loot overview and a world map of your places.
- **Magic Items:** write your own items with rarity, attunement, features and tables.
- **Dice:** click a number in any stat block to roll it.
- **Search everything** with 🔍 or Ctrl+K.
- **Share** a monster, magic item or session as a read-only link.
- **Export / import** everything as JSON files, plus JPEG images, printing and "Copy as text".
- **Light and dark mode**, and it works on phones.

## How to use it

The four tabs at the top (or ☰ on a phone) switch between the sections. The menu also has split screen (two sections side by side), the stat block style and the colours.

### Builder: making a monster

1. Click **New monster** and type a name. Everything saves by itself; there is no Save button.
2. Fill in the parts you need. Empty fields don't show up in the stat block. The **arrows** on the ability scores start at 10.
3. Add actions, traits, reactions and so on with **+ Add …**. You can move entries with ▲▼ and remove them with ✕.
4. Use the buttons above the form: **Export JSON**, **Download JPEG**, **Copy as text**, **Print**, **Add to viewer**, **Duplicate**.
5. Where exports are saved (Chrome and Edge can save into a folder you pick) is set in the menu under **Settings → Folder for exports**.
6. **Import JSON…** reads Encounter Creator files and SRD 5.2 monster lists. With many monsters at once, a dialog lets you choose which ones to import.

### Viewer: at the table

- Pick monsters or magic items from the list on the left, add the monster you are building, or import JSON files.
- **Columns** sets how many cards are shown next to each other. Drag a card's corner to change its size; double-click the corner to reset it.
- **Clear all** empties the viewer. Your saved monsters are not deleted, and **Undo** brings them back.

### Session Prep: planning sessions and campaigns

- **New session prep** starts an empty session. **From template…** starts one with ready blocks (Social evening, Combat night, Dungeon crawl or your own). **New campaign** groups sessions.
- A session is made of **blocks**: story, combat, riddle, lore, combat + riddle, or your own type. Each block can have a location, story parts, pictures (drag & drop or Ctrl+V), loot (coins, items, magic items) and, in combat blocks, monsters from your list.
- **People and places** go in the column on the right. Write **@Name** in any text to link to them.
  - Switch an entry to **Advanced** for more fields. For people: species, role, attitude, personality traits, ideals, bonds, flaws, history, a stat block and an inventory. For places: type, environment, which place it lies in, capital, history and treasure.
  - The characters of the campaign's party list can be mentioned too: **@** and the character's or the player's name.
  - ▾ folds an entry down to its name, ▲▼ move it up or down.
  - **To campaign** moves a person or place into the campaign, so every session of it can use them.
- **Encounter difficulty:** combat blocks show Low / Moderate / High for your party (number of characters and level), using the 2024 XP budgets.
- **Read** mode shows the session ready to run. Click a name to see that person or place, and click a monster to open its stat block.
- **Tab** in a text field types a tab (for simple columns); **Esc** and then Tab, or Shift+Tab, leaves the field.
- **Printing** (Ctrl+P or Print) always prints the read version with everything opened, including every stat block and magic item.
- On the campaign page you'll find the sessions, the party, the loot of all sessions and the **World**: your places as a tree, built from "lies in". Click a place to see it.
- **Copy to…** copies a block, with the people and places it uses, into another session. **Save as template** keeps a session's layout for later. Earlier versions of a session can be restored under **Versions**.

### Magic Items

- **New magic item**: name, type, rarity (or your own), attunement, a description and features. A feature can include a table.
- Sort the list by name or rarity, add items to the Viewer, or give them as loot in Session Prep.

### Dice

Click a highlighted number in any stat block or magic item:

- **+5** (to hit, a saving throw, a skill, initiative) rolls a d20 + 5.
- **2d6 + 3** rolls the damage.
- Hold **Shift** for advantage or **Alt** for disadvantage.

The results stay in a box at the bottom right until you close them.

### Search

Click **🔍** in the header or press **Ctrl+K** (⌘K on a Mac). Type part of a name to find monsters, magic items, sessions, campaigns, people and places, then open the one you want with the arrow keys and Enter.

### Deleting and Undo

Deleting doesn't ask first. It happens at once, and a bar at the bottom offers **Undo** until you click **OK** or delete something else.

## Saving and the cloud

- **Without logging in**, everything is saved in this browser on this device. Use **Export JSON** for backups, or to move your work to another device.
- **Logged in with Google**, you can save in the cloud and use your monsters, sessions, campaigns and magic items on every device. Cloud saving is for friends of the owner: when you log in for the first time, a request is sent, and once it is approved everything you make is saved in the cloud.
- After logging in, the app tells you what is still **only in this browser** and can move all of it to the cloud.
- **Offline** is shown in the header when there is no connection. Your changes are kept and saved to the cloud when you're back online.
- If the same thing is changed on two devices at the same moment, nothing is overwritten: your changes are kept as a separate copy.
- **Share links** show a read-only copy to anyone who has the link. Delete the entry to remove its link.
- **Own session templates are saved only in the browser** where you made them; they don't go to the cloud.
- `recover.html` can find session preps that are still in this browser's storage if one went missing.

## Running your own copy

The app is plain HTML, CSS and JavaScript. It has no build step, no package manager and no framework.

1. Copy the repository and serve the folder with any web server. For example:
   ```
   python3 -m http.server 8000
   ```
   Then open http://localhost:8000.
   Opening `index.html` directly as a file does not work, because the cloud part is a JavaScript module.
2. For GitHub Pages: in the repository settings, go to **Pages** and deploy from the `main` branch (root folder).
3. **Cloud features (optional):** create a Firebase project with Google sign-in and Firestore, then put its settings into `firebase-config.js`:
   - `firebaseConfig`: the project settings.
   - `adminUid`: your own user id; this account approves friends.
   - `ntfyTopic`: optional, for push notifications about new requests via [ntfy](https://ntfy.sh).

   Firestore needs security rules that let each user access only their own data, and let only the admin approve friends.

   Without Firebase, everything still works and is saved in the browser.
4. When you change a script or style file, raise every `?v=` value in `index.html`, keeping the `YYYYMMDD` + letter format. This makes browsers load the new files, and the menu shows the version from it.
5. When you change how something is saved, raise its number in `schema.js` and add an upgrade there, so that older data still opens.
6. To check a change, run the browser tests (see [tests/README.md](tests/README.md)).

### Project structure

| File | What it does |
|---|---|
| `index.html`, `style.css`, `fonts.css` | Page and layout |
| `shared.js` | Small helpers, dialogs inside the page, the Undo bar |
| `schema.js` | The data formats: defaults of sessions, blocks, people, places and campaigns, and the data version |
| `store.js` | Safe saving: drafts, browser / cloud, conflicts |
| `app.js` | The stat block form and rendering |
| `monsters.js` | The monster list and saving monsters |
| `viewer.js` | The Viewer |
| `images.js` | Pictures for Session Prep |
| `campaigns.js` | Campaign data |
| `prep-data.js` … `prep.js` | Session Prep, in eight files that share their parts through `window.ECPrep`: data, saving, the list (with templates), people and places, the editor, read mode, the campaign page, and `prep.js` (export, share, import, versions; starts it) |
| `items.js` | Magic items |
| `ui.js` | Tabs, menu, split screen, theme, search, printing |
| `formats.js` | JSON import (also SRD 5.2) |
| `dice.js` | Dice rolls in stat blocks |
| `cloud.js` | Google login, Firestore, sharing, friends |
| `recover.html` | Finds lost session preps in browser storage |
| `tests/` | Browser tests, see [tests/README.md](tests/README.md) |

The scripts are classic scripts and must stay in the order they appear in `index.html`.

## Credits

- Built with the help of [Claude](https://claude.ai) by Anthropic.
- [html2canvas](https://html2canvas.hertzen.com/) for the JPEG downloads (MIT, see `vendor/html2canvas-LICENSE.txt`).
- Fonts **Bitter** and **Libre Baskerville** via [Fontsource](https://fontsource.org/) (SIL Open Font License, see the license files in `fonts/`).
- [Firebase](https://firebase.google.com/) for login and the cloud.
- The 2024 stat block layout and encounter rules follow the D&D System Reference Document 5.2 (SRD 5.2), which Wizards of the Coast publishes under CC-BY-4.0. No SRD monsters or items are included in the app; you can import them yourself.

Encounter Creator is an unofficial fan project. It is not affiliated with or endorsed by Wizards of the Coast. Dungeons & Dragons and D&D are trademarks of Wizards of the Coast LLC.

## License

No license has been chosen for this project yet, so all rights are reserved by the author. The third-party parts above keep their own licenses.
