# Tests

These are browser tests for Encounter Creator. They open the app in Chromium (through [Playwright](https://playwright.dev/python/)), click through it like a user, and check the results.

The cloud is tested in the **Firebase emulator** with made-up accounts, never with your real Firebase project or real data.

The app itself doesn't need any of this. The tests are only for checking changes.

## What you need once

- **Python 3.10+** with Playwright:

  ```
  pip install playwright
  python -m playwright install chromium
  ```

- **The Firebase JavaScript SDK** that the app loads. The tests serve it from this folder instead of from gstatic.com, also when logged out. You need Node.js for this:

  ```
  npm install --prefix tests/.sdk firebase@10.12.2
  ```

- **For the logged-in and cloud tests** (optional):

  - Java 11+
  - The Firebase CLI:

    ```
    npm install -g firebase-tools
    ```

The `tests/.sdk` folder is ignored by git.

## Running

From the repository folder:

1. **Only if you want the logged-in and cloud tests:** start the emulator in a second terminal and leave it running:

   ```
   sh tests/emulator/start.sh
   ```

   On Windows without a shell, run the command from that file in the `tests/emulator` folder instead: `firebase emulators:start --project demo-ec --only auth,firestore`.

2. Run the tests:

   ```
   python3 tests/run_all.py
   ```

   - `run_all.py` starts a small web server for the app on port 8000 if none is running.
   - Without the emulator, only the logged-out runs happen.
   - It prints `ok` or `FAIL` for each run and a total at the end.

Other ways to run them:

- `python3 tests/run_all.py --out`: only the logged-out runs, no emulator needed.
- `python3 tests/run_all.py t25 t26`: only some tests.
- `python3 tests/t25_dice.py --out`: one file directly, logged out. Without `--out` it runs logged in, which needs the emulator.

A full run takes about 45 minutes. Running one file takes about a minute.

## Settings

All settings are environment variables and all are optional.

| Variable | Default | What it is |
|---|---|---|
| `CHROME` | Playwright's Chromium | Path to another Chrome or Chromium |
| `EC_BASE` | `http://localhost:8000/index.html` | Where the app is served |
| `EC_FIREBASE_SDK` | `tests/.sdk/node_modules/firebase/` | Where the Firebase SDK is |
| `EC_SRD_ITEMS` | `tests/fixtures/srd52_magic_items.json` | The SRD 5.2 magic items that several tests import |

Temporary files (browser profiles, screenshots, PDFs) go to `<temp folder>/ec-tests`.

## What is in here

| File | Tests |
|---|---|
| `t02_builder.py` | Builder: form, stat block, lists, saving, import / export |
| `t03_viewer.py` | Viewer: cards, magic items, import, printing |
| `t04_session_prep.py` | Session Prep: blocks, people, places, campaigns, export / import |
| `t05_magic_items.py` | Magic items: editor, features, tables, Copy as text |
| `t06_whole_app.py` | Whole app: menu, split screen, phones, two tabs, data from the old version |
| `t07_cloud.py` | Cloud: saving, "To cloud", share links (logged in) |
| `t08_loot.py` | Loot: coins, items, magic items |
| `t09_ability_arrows.py` | Ability score arrows start at 10 |
| `t10_campaign_notes.py` | Session notes on the campaign page |
| `t11_srd_switches.py` | SRD on/off per list |
| `t12_rarity_sort.py` | Sorting magic items by rarity |
| `t13_phone_popup.py` | People / places as a popup on phones |
| `t14_to_campaign.py` | "To campaign" for people and places |
| `t15_sections.py` | Images / Loot sections only when added |
| `t16_people.py` | Advanced people: species, stat block, inventory |
| `t17_locations.py` | Advanced places: type, environment, "lies in", capital |
| `t18_found_at_world.py` | "Found at", treasure, the World tree |
| `t19_scroll.py` | Redraws keep the scroll position |
| `t20_theme.py` | Colours: computer setting / Light / Dark |
| `t21_dialogs_undo.py` | Dialogs inside the page, the Undo bar |
| `t22_fold_empty_states.py` | Folding people and places, empty pages |
| `t23_browser_reminder_offline.py` | "Only in this browser" after login, offline (logged in only) |
| `t24_search.py` | Search everything (Ctrl+K) |
| `t25_dice.py` | Dice in stat blocks |
| `t26_difficulty.py` | Encounter difficulty |
| `t27_clickable_world.py` | Clickable places and World popups |
| `t28_templates_copy.py` | Session templates, "Copy to…" |
| `t29_header.py` | The header stays at the top |
| `t30_person_sheet.py` | Advanced people: personality traits, ideals, bonds, flaws, history; history of places |
| `t31_player_mentions.py` | @mentions of the party's player characters |
| `t32_print_expanded.py` | Printing: always the read version, every stat block and item shown |
| `t33_tabs.py` | Tabs: the Tab key in text fields, tabs shown as gaps |
| `t34_folder_in_menu.py` | The folder for exports is chosen in the menu |
| `t35_move_people_places.py` | Moving people and places up and down |
| `c01_account_switch.py` | Switching accounts never saves into the wrong one |
| `c02_friends_share.py` | Friend requests, approving, conflicts, share links |
| `c03_blocking_campaign_delete.py` | Removing and unblocking friends; deleting a campaign with its sessions |
| `lib/th.py` | Helpers: open the app, log in, check, Undo bar, … |
| `lib/fbh.py` | Connects the app to the emulator, and creates or resets the test accounts |
| `lib/fsval.py` | Writes documents into the emulator as the old version did |
| `fixtures/` | Files the tests import (monsters, sessions, a picture), and data saved by the version before the cleanup (`old-version/`). `goblin.json` and `srd52_magic_items.json` contain material from the System Reference Document 5.2 by Wizards of the Coast LLC, licensed under CC-BY-4.0. |
| `emulator/` | Emulator settings and a copy of the Firestore rules. Keep the rules the same as the ones in the Firebase console. |

## Writing a test

Copy a short one, for example `t20_theme.py`. These are the helpers you'll use most:

- `newctx(p, name)` opens a fresh browser that's already logged in as the test friend, unless `--out` is given.
- `show(pg, 'prep')` switches to a section.
- `check(label, condition, detail)` records a result.
- `summary()` prints the totals at the end.

Dialogs inside the page are answered automatically:

- "OK" or "Yes" by default.
- `window.__ecAnswer = false` answers "Cancel".
- A string answers a text question with that text.
