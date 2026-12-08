# Otto - p5 Phone

A phone augmented-reality sketch. Point the rear camera at a tabletop, show it a centred ArUco marker, and an Otto anchors itself over the play area. The creature is drawn with the `Otto1.gif` sprite, and a join button connects several phones to the same shared room.

It is the same setup you have used in the p5 web editor:

- `index.html` links p5.js 2.x, p5-phone and `js-aruco2`.
- `sketch.js` is your sketch.

It also includes two extras. `.github/workflows/static.yml` tells GitHub to publish your sketch as a web page every time you push. `.agents/skills` teaches coding agents about p5.js 2.x and p5-phone (see the end of this page).

## Use it

The full walkthrough with screenshots is here:
https://digitalfuturesocadu.github.io/vsCodeSetup/guide/

The short version:

1. Click **Use this template**, then **Create a new repository**. Keep it **Public**.
2. In your new repository, open **Settings**, then **Pages**. Set **Source** to **GitHub Actions**.
3. In VS Code, choose **Clone Git Repository**, then **Clone from GitHub**, and pick your new repository.
4. Open `index.html` and click **Go Live** to see the sketch on your laptop.
5. Change `sketch.js`. In Source Control, write a message, click **Commit**, then **Sync Changes**.
6. Wait about a minute. Open this address on your phone:

```
https://YOUR-USERNAME.github.io/YOUR-REPO-NAME/
```

## What is in the sketch

**Otto** opens on a main menu with **PLAY**, **SPECTATE**, **INFO** and **SETTINGS**. The default view is the camera-free isometric board. Enable **SETTINGS → AR CAMERA** to open the rear camera and look for a centred ArUco marker:

- Each scan is downsampled to 480 × 270 and passed to `js-aruco2` using the `ARUCO_MIP_36h12` dictionary. Marker IDs 0–9 are accepted.
- The marker's four detected corners fix the play area's centre, scale and orientation. The play area is a larger square centred on the marker, spanning **MARKER SPAN** marker widths across (default 10, adjustable in dev mode).
- The marker's perspective is smoothed and mapped onto the field homography. Food, other Ottos and every movement in the rules are measured in field units, so behaviour stays physical when the phone moves closer or further away.
- The Otto is drawn from the animated `Otto1.gif` sprite, cropped to the creature and scaled by its **Size** stat.
- Placing an Otto no longer starts the day by itself. The room enters a **lobby pause**, and only active colonies vote. A simple majority starts a 10-second countdown; a unanimous vote starts immediately. The first day begins with a **LOBBY → DAY 1** transition.
- Placement is a drag: the screen dims, the Otto appears large in the centre, and you drag it into the field. Grabbing it shrinks it smoothly to the field scale under your finger. Dropping inside places it immediately when a pause is open; otherwise it is queued for the next pause. Dropping outside returns it to the centre. Tapping inside the field remains a shortcut.
- While Ottos are queued, **STORAGE** stays available so you can open the reserve and queue more of your stored Ottos. Each queued Otto keeps its own spot, and all queued Ottos appear when the field reaches its next pause.
- Every day change plays a short shared day-transition overlay. Votes are held until the overlay finishes, so every phone sees the new day together.
- Every quarter second the Otto picks the nearest thing inside its **Sight**: food it can eat, or another player's Otto. It then wanders, eats, flees or hunts. Its position is broadcast to the room, so each phone sees the other players' creatures in the same field.
- The game joins the shared room (`a1-orbit`) automatically on the p5-phone Share server. The main menu shows how many phones are online and how many Ottos are stored.
- **SETTINGS → DEV TOOLS** opens the tuning controls: simulation speed (**1×, 2×, 5×, 10×**), daily food per colony, marker span, board-field size slider, pause-all and lobby reset. In board view, the **BOARD FIELD** slider changes the visible field size without AR.

The **centre marker** is a printed `ARUCO_MIP_36h12` marker with an ID from 0–9. Place it in the middle of the play area, point the camera so it is visible, and keep the phone reasonably steady while the field locks on. The marker-oriented square can extend well beyond it; use the dev **MARKER SPAN** slider to set how much the play area bleeds out.

## How the stats behave

| Stat | Starting value | What it does |
| --- | --- | --- |
| Attack | 10 | Damage in a fight. Contact range scales with both Ottos' Size and mirrors the food-pickup range. |
| Speed | 2 | Field units per second. Wandering is slower than walking to food or a rival. |
| Size | 1 | Scales the sprite, increases food pickup range, and counts as threat: a larger Otto is scarier to others. |
| Sight | 8 | Radius, in field units, in which food and other Ottos are noticed. |
| Aggression | 10 | Compared with ten times the other Otto's Size. Below it the Otto flees; at or above it the Otto hunts. |
| EnergyRequirement | 50 | Food units needed per day. Energy drains steadily, and a one-minute day burns the whole requirement. |

The default **SPEED** is 2 field units per second. Each point spent on speed adds 0.1. Saved Ottos from before the base-speed change are shifted up by 1 on load so their spent points keep the same effect.

Decisions, in order, when the Otto looks around:

1. If another Otto is in sight and `Aggression < its Size × 10`, **flee** from it. A fleeing Otto turns and fights back when it is cornered or the attacker is already within reach, unless its HP is 25% or lower.
2. Otherwise, if it is hungry or at **25% HP or lower**, **walk to the food and eat** (+10 energy, capped at twice the daily requirement for reproduction). Food pickup range is **1.3 field units × Size**. Above 25% HP, a full-energy Otto ignores food instead of travelling to heal; if it eats for energy, the normal heal still applies.
3. Otherwise, if another Otto is in sight, **hunt** it. Attack reach mirrors the Size-scaled food range and includes a small tolerance for remote position updates, so larger Ottos and fast-moving targets do not miss contact hits. A hunter gives up after **4 seconds** in contact range without landing a hit from that same Otto; damage from another colony does not reset the chase.
4. Otherwise **wander** slowly near the marker.

Food lives in the shared room, so every phone sees the same pieces. When a **START GAME** or **NEXT DAY** vote passes, the day's food is seeded for that field from the active colonies plus any players with an Otto queued for it. Food is laid out once per field-day rather than topped up continuously. One Otto per phone, and every other phone's Otto is a potential rival.

Damage and healing appear as floating numbers just above each affected Otto's health bar. Hits and heals on the same Otto that land within **0.75 seconds** combine into one running total, so a direct hit and a burn tick stack together instead of flashing separately. Turn **COMPOUND NUMBERS** off to show every hit as its own number instead. Damage is red, healing is green with a **+** sign, and both drift upward and fade after the stack ends. Numbers also appear on other players' Ottos; remote damage is inferred from the health that phone broadcasts. Each number type can be switched off separately in **SETTINGS**.

## Mutations

Newborn Ottos mutate every stat—including **HP**—within **±25%** of the parent. Each newborn also has a **10% chance** to gain the **FIRE** mutation and a **10% chance** to gain **REGEN**; a child of a parent with either mutation has a **20% chance** for that mutation. Fire Ottos show the fire overlay on the field and a **FIRE** badge on their stat card. Regen Ottos show the **OttoRegen.gif** sparkle overlay and a **REGEN** badge.

Fire attacks apply a burn for **10% of the hit damage per simulation second for 3 ticks**. A new hit from the same Fire Otto refreshes and updates that stack; different Fire Ottos add their own separate stacks. Burned Ottos pulse red and show a **×N** stack counter, burn icon and timer bar above the health bar. Regen Ottos heal **5% of their max HP per second** while their field is running, as the positive counterpart to burning, and flash green on each heal tick. Burns are cleared at the end of each day. Mutations persist in storage. In dev mode, the stat card also shows a **GIVE MUTATION** row for testing every mutation.

## Otto names and the founder

The first Otto in a colony is its **FOUNDER**. At creation it gets a generated colony-themed name, a **FOUNDER** tag, and can be renamed with **EDIT** on the creation screen or the name row of its stat card. Renaming uses an in-game keyboard, so the native phone keyboard and its fullscreen interruption are avoided. The stat card also has **DELETE**, which asks for confirmation and warns that deleting an Otto is permanent. The **RANDOMIZE** button rerolls its name, stats, sprite and colour within the allowed values, including stat reductions.

The founder's name, stats, sprite and colour are saved locally. If the page is restarted, the creation screen defaults back to that founder instead of starting from scratch.

Every Otto born after the founder gets a new generated name. Names avoid duplicates in the colony when possible. If two Ottos end up with the same name, storage and the daily log show **Name 2**, **Name 3**, and so on, ordered by their birth number. The actual birth number (**#7**) appears only on the stat card, so gaps from dead Ottos stay visible.

## Daily log

When a day ends, the day transition plays and then the **DAY N LOG** appears as a centred card with generous side margins during the pause, starting below the vote banner. It covers this phone's colony and the fights it took part in:

- Short counts for births, starvation, kills, losses, burns and mutations.
- The full event list, scrollable by dragging inside the log or using the mouse wheel.
- A scrollbar appears when there are more events than fit.
- **SETTINGS → DAILY LOG** controls whether the log opens automatically at the end of a day.
- The **DAY LOG** button beside **STORAGE** always reopens the last completed log, even after you close it or resume the next day. Its label changes to **HIDE LOG** while open.
- The next completed day replaces the stored log.

## Main menu and play flow

The game opens on the main menu: **PLAY**, **SPECTATE**, **INFO** and **SETTINGS**.

- **PLAY** resumes the field of your living Otto if you have one. If not, it opens the field wheel and then a bottom sheet to use a stored Otto or create a new one. With AR enabled, PLAY skips the field wheel and the ArUco marker chooses the field.
- **SPECTATE** opens the field wheel and watches the chosen field. You can switch fields and pan/zoom/rotate the board, but cannot vote, place, store, examine, use dev tools, or read the day log. Your Ottos keep running.
- The hamburger button in the top-left opens the main menu during play or spectate, including while Ottos are queued. The field keeps simulating behind the menu.
- **INFO** explains stats, mutations, and controls.
- **SETTINGS** contains player name, damage-number and healing-number toggles, compounding, daily-log behaviour, AR camera, auto-skip, fullscreen and dev tools. The list scrolls when a device cannot fit every row.
- **SETTINGS → DAMAGE NUMBERS** and **SETTINGS → HEALING NUMBERS** turn each floating-number type on or off separately. **SETTINGS → COMPOUND NUMBERS** chooses whether nearby hits merge into one total or appear as separate numbers. **SETTINGS → DAILY LOG** controls whether the log opens automatically at day end. These choices are remembered on that device.
- Hovering a setting on a wide screen shows a short description in a card on the right side of the screen.
- Lobby starts and day-end resumes use a banner near the top edge, aligned with the score panel, with **START GAME** or **NEXT DAY**, the ready tally and a countdown. It overlaps the HUD and the day log so it stays visible.
- The Otto creation screen only shows the **FIELD** picker; AR is controlled from Settings.

## Player name and scoreboard

The first time the app opens it asks for a player name with the in-game keyboard. The name is remembered on that device and can be changed later in **SETTINGS → PLAYER NAME**. Duplicate names are allowed.

Each field has its own scoreboard in the top-right corner. Tap the header to collapse it to a small score pill; on phones it starts collapsed. Rows show **rank, player name and score**:

- **+100** for a kill. The victim's phone reports the killer from the last hit, including burn damage, so only the real killer is credited.
- **+20** at the end of each day to every player with at least one living Otto in that field.
- The top three ranks use gold, silver and bronze badges, your own row is highlighted, and new points float up beside the panel.
- Scores reset when the lobby is reset. The board is per field, so moving an Otto to another field starts that field's score from zero.


## Camera and field view

The camera-free isometric board view is the default. Use **SETTINGS → AR CAMERA** to enable the rear camera and request permission; the ArUco marker chooses the field in AR mode.

- **Different ArUco IDs are different fields.** Ottos and food are assigned to a field; only the active field is drawn and interacted with.
- Every field has its own lobby, day clock, pause vote and daily log. Fields with living Ottos keep running even when another field is being viewed.
- Pause votes for fields you are not viewing are auto-skipped, so those fields do not wait forever.
- The board view uses the app's dark navy background with a grid, tilted field and upright Ottos. Colony rings follow the tilted ground.
- Your own Ottos have a double colony ring; other players' Ottos keep a single, fainter ring so your colony stands out.
- The active field's day appears as plain semitransparent **DAY N** text at the top centre. Before the field starts it reads **DAY 0**.
- The board view adopts the last camera zoom, so placement Ottos and placed Ottos match the camera scale. Desktop: left-drag pans, right-drag rotates, and the mouse wheel zooms.
- Phone: one-finger drag rotates, two-finger drag pans, and pinching zooms.
- The **FIELD** button opens an alarm-style 0–9 wheel. Scroll to the field you want, then press **CONFIRM** to lock it in and close the picker. The picker shows whether the field is in lobby, running, paused, or empty, plus its day number.
- In the creation screen, the same **FIELD** picker chooses which field the new Otto belongs to.
- To move an Otto between fields, store it, switch to the destination field, then place it from storage. Storing your last field Otto opens the storage main menu.

## Tips for a good demo

- Print the ArUco marker large enough to stay legible at the camera distance, and keep all four of its edges in view without glare.
- A steady hand helps while the lock settles. After that the field follows the marker smoothly.
- On a laptop the same page works with the built-in webcam, so you can test marker detection before opening it on a phone.
- Open dev mode and adjust **MARKER SPAN** if the play area feels too small or too large around the printed marker.

## Skills for your coding agent

The `.agents/skills` folder holds two skills. A skill is a set of notes a coding agent reads when it needs them. OpenCode and the Chat in VS Code both look in this folder.

- `p5-phone` explains how p5-phone reaches the phone's sensors and asks for permissions.
- `p5js-2x` keeps the agent writing p5.js 2.x code, not the older 1.x code most models learned from.

They come from the [p5-phone repository](https://github.com/npuckett/p5-phone). Leave them as they are for now. You can add your own skills next to them later.
