# GIM Item Finder

A floating search bubble for Old School RuneScape Group Ironmen: find where to buy, grab, gather, make or loot any item, with a pinged world map and directions. Item data comes from the [OSRS Wiki](https://oldschool.runescape.wiki) (CC BY-NC-SA 3.0).

## Install (Windows)
**Easiest:** [Download the installer](https://github.com/arronagnew69-png/GIM-FINDER/raw/main/GIM-Item-Finder-Setup.zip), open the zip, and double-click **Install GIM Item Finder**. It downloads everything (about 120 MB), starts the finder, and puts a shortcut on your desktop. If Windows says it protected your PC, click **More info → Run anyway**.

**Or with PowerShell:**
1. Press the Windows key, type **PowerShell**, and open it.
2. Paste this line and press Enter:
   ```
   irm https://raw.githubusercontent.com/arronagnew69-png/GIM-FINDER/main/install.ps1 | iex
   ```
3. It downloads everything (about 120 MB), starts the finder, and puts a **GIM Item Finder** shortcut on your desktop.

## Using it
- Drag the gold bubble anywhere. Click it, or press **Ctrl+Shift+F**, to search.
- Drag the gold corner to resize. **✕ Close** or the tray icon's **Quit** closes it.

## Updates
The app checks this repository when it starts and every 30 minutes, downloads only what changed, and reloads itself. Tray menu → **Check for updates** checks right away.

Dungeon entrances (content/entrances.json) come from the transport list of the RuneLite Shortest Path plugin (github.com/Skretzo/shortest-path, BSD 2-Clause licence).
Slayer task lists are read live from the OSRS Wiki; player levels come from the official OSRS hiscores.
