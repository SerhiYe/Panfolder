# Keyboard and mouse

The keys follow the habits of two-panel file managers. In the code they're all in one
table, `src/web/ui/keyboard.js`. Changing them in the app is planned.

## Moving around

| Key | Action |
|---|---|
| Arrows, Home, End, PgUp, PgDn | Move the cursor (Left and Right only in the grid) |
| Enter | Open the folder, or open the file in the default browser |
| Backspace | Go to the parent folder |
| `Ctrl+\` | Go to the root folder |
| Tab | Switch to the other panel |
| Ctrl+Left / Ctrl+Right | Show the folder under the cursor in the left / right panel |
| Ctrl+U | Swap the panels |
| Alt+F1 / Alt+F2 | Choose where the left / right panel starts, such as My Drive or Shared with me |
| Ctrl+R | Refresh both panels |

## Selecting

| Key | Action |
|---|---|
| Space, Insert | Select or unselect the item, and move to the next one |
| Shift+arrows | Select the items the cursor passes, or unselect them if the item under the cursor is selected |
| Ctrl+A | Select everything |
| Num+ / Num- | Select / unselect by mask, such as `*.jpg`. The selection changes as you type |
| Num* | Invert the selection |

## Working with files

| Key | Action |
|---|---|
| F2 | Rename |
| F5 / F6 | Copy / move to the other panel's folder |
| F7 | New folder |
| F8, Delete | Move to the trash |

## Views and zoom

| Key | Action |
|---|---|
| Ctrl+Shift+1, Ctrl+F2 | Show the panel as a list |
| Ctrl+Shift+2, Ctrl+Shift+F1 | Show the panel as a grid with thumbnails |
| Ctrl+Shift+mouse wheel | Larger or smaller thumbnails, in the panel under the mouse |
| Ctrl+mouse wheel | Zoom the whole window |

## Settings

| Key | Action |
|---|---|
| `Ctrl+,` | Open the settings |
| Ctrl+F | In the settings: search |
| Esc | In the settings: clear the search, or close the window |

## Mouse

| Action | What it does |
|---|---|
| Click | Moves the cursor |
| Double-click | Opens the folder or file |
| Ctrl+click | Selects or unselects the item |
| Shift+click | Selects up to the clicked item, or unselects if the item under the cursor is selected |
| Click on a column header | Sorts by that column, and again to reverse |
