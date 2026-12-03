# Card Game ("Monster Mash"): Requirements

Status: approved concept (face-to-face duel, "Charge, Strike, Shield", fully physical selection). Halloween theme.
Jury criteria served: Design (a complete game with menus, tutorial and results), Innovation (paper cards summon 3D monsters with no install), versatility (the opposite of Talking Objects: fixed camera, a screen, 3D, two players).

## Goal
Two players sit face to face at a table, each with one printed card. On the screen they see the camera view with a Halloween monster standing on each card. They fight by moving and flipping the paper cards. There is no controller and no touch screen.

## Setup
- Camera: fixed, looking down at the table (a phone on a stand or a webcam on an arm). Camera configuration `{ mobility: "fixed", reference: "none" }`: there is no arena and no reference marker.
- Cards: one per player, 63 x 88 mm (playing-card size), a 40 mm marker on each side. Player 1 (orange) uses ids 1 (front) and 2 (back). Player 2 (purple) uses ids 3 (front) and 4 (back).
- Printable: a single A4 PDF with both cards, cut lines and the player colours.

## Monsters
| Monster | HP | Power | Seconds per energy pip | Passive |
|---|---|---|---|---|
| Pumpkin King (jack-o'-lantern brute) | 14 | 2 | 1.2 | Its shield blocks all damage |
| Wisp (ghost) | 8 | 2 | 0.6 | None: the fastest charge |
| Mummy | 11 | 2 | 0.9 | Heals 1 HP each time it raises its shield (at most once every 3 s) |
| Hex Witch | 10 | 3 | 1.0 | A 3-pip hit also empties the opponent's energy |
All numbers are game data in the app, tuned by playtests.

## Behaviour (EARS)

### Flow
- F1. THE APP SHALL show the title screen first, with "Show both cards to start" and a "How to play" option.
- F2. WHEN both front faces are visible for 1 s on the title screen, THE APP SHALL go to monster selection. The Enter key does the same.
- F3. WHILE selecting, WHEN a player's card emits `rotated` about its own normal (|axis.z| >= 0.7), THE APP SHALL show the next monster for a counter-clockwise turn and the previous one for a clockwise turn, wrapping around the 4 monsters.
- F4. WHILE selecting, WHEN a player flips the card (`faceChanged` front to back), THE APP SHALL lock that player's choice. Flipping back to the front unlocks it.
- F5. WHEN both players are locked, THE APP SHALL show a 3-2-1 countdown and start round 1. Players flip back to the front during the countdown.
- F6. A match is a single round. WHEN a monster reaches 0 HP, THE APP SHALL play its knock-out and, after 3 s, the winner jumpscare (if enabled) and the winner screen. (`ROUNDS_TO_WIN` in `monsters.ts` allows best-of-N later.)
- F7. On the winner screen: Flipping both cards (or Enter) starts a rematch with the same monsters. Removing both cards for 2 s (or Escape) returns to selection.

### Fight
- C1. WHILE the two cards are not `near` and a card shows its front, THE APP SHALL fill that player's energy by one pip per monster charge interval, up to 3 pips.
- C2. WHEN `near` fires, THE APP SHALL decide the attacker from the pose stream: a card is attacking if it moved toward the other card faster than `approachSpeed` (default 0.05 m/s) during the last 300 ms. If both cards were attacking, both monsters strike (a clash). If neither, the faster one strikes.
- C3. WHEN a monster strikes, THE APP SHALL deal damage = pips x power to the other monster, then reset the striker's pips to 0. A strike with 0 pips deals no damage and shows "Too weak!".
- C4. WHILE a card shows its back during a fight, its monster SHALL be shielded: incoming damage is reduced by 75 % (100 % for Pumpkin King), and its energy SHALL NOT fill.
- C5. A new strike needs the cards to be `apart` first (core hysteresis), so holding the cards together never repeats damage.
- C6. Passives: Mummy heals as in the table; Hex Witch's 3-pip strike sets the target's pips to 0.

### Doubt and tracking loss
- D1. WHEN `uncertain` or `ambiguous` concerns a card and an event the game uses (`appear`, `near`, `apart`, `rotated`, `faceChanged`), THE APP SHALL show a "?" above that monster for 500 ms. Doubt about other events (for example `moved`) is ignored.
- D2. WHEN a card is not seen for more than 2.5 s during a fight, THE APP SHALL pause the round with "Show your card, player N" and resume after a 3-2-1 countdown when it is back.
- D3. Doubt events never change the game: no damage, no selection change and no lock come from `uncertain` or `ambiguous`. The game acts only on events the core emitted, which are above the core's confidence threshold. A confident event right after a doubt counts: a replay test showed the core doubts `near` for one frame during a fast push, then confirms it 33 ms later.

### Screens and UI (Halloween theme)
- U1. Palette: blood red and black, pumpkin orange (player 1), ghost violet (player 2), bone white text. Player identity is never carried by colour alone: player 1 is marked with a circle, player 2 with a diamond.
- U2. The fight HUD shows, per player in their top corner: name, monster, HP bar with a number, 3 energy pips, shield state and rounds won. Centre messages: "STRIKE!", "CLASH!", "SHIELD!", "Too weak!", "K.O.!".
- U3. A 20-second animated "How to play" shows the three gestures: keep apart to charge, push to strike, flip to shield.
- U4. Every sound has a caption, and every centre message is also in an `aria-live` region. Menus work with the keyboard (arrows, Enter, Escape). Text contrast is at least 4.5:1. Motion effects respect `prefers-reduced-motion`.

## Outputs
Three.js scene (monsters anchored with `@tangible/three`), DOM HUD, Web Audio sound effects. All inside the app.

## Anti-overfitting check
- Core events used: `appear`, `disappear`, `near`, `apart`, `rotated`, `faceChanged`, `uncertain`, `ambiguous`, plus the pose stream. All already exist.
- Game words (card, monster, strike, shield) appear only in `apps/card-game`. The core sees two objects with two faces.
- No core change needed.

## Replay tests (written before code)
- Title: both cards visible for 1 s leads to selection; one card only does not.
- Selection: turn +40° then -50° gives next then previous monster; flip locks; both locked starts the countdown.
- Charge: apart for 2 s fills Wisp to 3 pips, Pumpkin King to 1.
- Strike: player 1 pushes into a still player 2 card: only player 1 strikes, with damage = pips x power.
- Clash: both push at once: both strike.
- Shield: player 2 flips, then player 1 strikes with 3 pips: damage reduced by 75 %.
- Holding cards together after a strike: no second strike.
- Doubt: a doubt event alone changes nothing; a confident `near` right after it counts.
- Tracking loss: a card hidden 2 s does not pause; hidden 3 s pauses the round.
- Full match: the first K.O. ends on the winner screen.

- U5. WHEN a match is won, THE APP SHALL show a short jumpscare (ghoul face, scream, one red flash, no strobing) before the winner screen. It is a surprise and is not announced in the menu. `?calm=1` turns it off (documented in the README). Reduced-motion users get a still face without flash or shake.
- U6. WHILE a monster is at 30 % HP or less, the screen edges pulse red with a heartbeat.
- U7. Tension comes from game state only: a drone that rises with danger; darkness that closes in the longer a fight lasts; lights that die for a moment now and then (dimming, never flashing; more often at low health); a growl and a trembling opponent panel at full energy; blood on the side of the player who was hit; a heartbeat countdown.
