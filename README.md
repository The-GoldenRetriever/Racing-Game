# Tidebreak GP

An original kart racer. Open `index.html` in a browser. There is nothing to install or build.

- **Tidebreak Cup:** four races with points, standings, a podium and a trophy for each difficulty. You can leave and continue later.
- Every race has twelve karts. **Single race** on any track, or **Time trial** with medals, a ghost of your best run and an online leaderboard.
- **Tracks:** Saltglass Harbor, Lantern Marsh, Kiln Canyon, Whitecap Glacier.
- **Play online:** up to 12 players in a room with a five-letter code. See below.
- **Garage:** twelve racers and five karts. Pearls you pick up and win unlock the karts.
- Drifting, grind rails, rideable walls, charge jumps, tricks, slipstreaming and eight items. You can hold two items, and a gold stacked float fills both slots.
- **Gliders:** blue ramps open one. Steer in the air, hold S to pull up a little and then float, hold Space to dive.
- **Short cuts:** two sandy side paths on every track, marked by yellow signs. Sand is very slow, and only a Tailwind or a boost panel carries you through it. Drift, trick and jump boosts do not.

## Playing online

One player picks **Play online > Create a room** and shares the code; the others type it in. The host chooses the track, and whether CPUs fill the empty karts. Points add up from race to race while the room is open.

- Everyone needs the same version of this folder. Or put the folder on any static web host: then **Copy invite link** gives a link that opens the game with the code filled in.
- It needs internet access. The free public [PeerJS](https://peerjs.com) service introduces players to each other; after that they connect directly to the host (WebRTC), so the host and each player can see each other's IP address. Very strict networks may block this. To use your own service, set `SERVICE` at the top of `js/net.js`.
- If a player drops out, a CPU takes over their kart. If the host leaves, the room closes. Once the first player finishes, the others have 60 seconds.
- Each player's own computer decides what happens to their kart. That keeps steering instant, but it trusts players not to cheat.

## Online leaderboard

The **Time trial** screen shows the ten fastest players on each track, and your own place. Type a name and press **Post my times** to join; after that every new record goes up by itself. **Take my times down** removes them again.

- There is no server to run and no account. Times are small signed notes on five free public [Nostr](https://nostr.com) relays, listed at the top of `js/ladder.js`. The board works as long as one of them does.
- Your name, times and kart are public. Relays see your IP address, as any website does; other players do not.
- Your browser holds the key that signs your times. If you clear the browser's data, you start again as a new player and the old times stay up.
- The game checks that times are signed and believable, but it cannot prove that a run really happened, so a determined cheat can post a fake one. Add their key to `BLOCKED` in `js/ladder.js` to hide them.
- After a big handling change, raise `SEASON` in the same file: everyone then starts an empty board.

Progress is saved in the browser (localStorage) and can be erased in Settings.

## Code

- `js/tracks.js`: the course layouts. `js/track.js` turns one into geometry.
- `js/physics.js`: handling (all feel values are in `TUNE`), racers and karts.
- `js/items.js`, `js/itemfx.js`: item rules and odds, and how they look.
- `js/net.js`: online rooms, the shared clock and the connections. `js/replica.js`: keeps everyone's karts and items in step.
- `js/ladder.js`: the online leaderboard.
- `js/ai.js`: CPU drivers. They use the same controls and physics as the player.
- `js/progress.js`: points, medals, unlocks and saving.
- `js/themes.js`, `js/world.js`: each track's colours, and the scenery built from them.
- `js/karts.js`, `js/fx.js`: models, particles, sound and music, all generated in code.
- `js/menu.js`, `js/main.js`: menus, and the game loop, modes, camera and HUD.

## Tests (macOS)

`test/sim.js` (physics and items), `test/tracks.js` (every track), `test/layout.js` and `test/progress.js` run with `jsc`; the command is at the top of each file.
`test/net.js` (also `jsc`) runs whole online races over a simulated bad connection. `test/online.sh race`, `late` and `trouble` run real ones between several Chromes.
`test/ladder.js` (also `jsc`) checks the leaderboard against made-up relays. `test/ladder.sh` uses the real ones from two Chromes, on a separate test board.
`test/play.sh` presses real keys in Chrome. `test/shot.sh` takes a screenshot.

Uses three.js r152, PeerJS 1.5.5 and noble-secp256k1 1.7.1 (all MIT), stored in `vendor/`.
