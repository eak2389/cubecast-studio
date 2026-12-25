# Camera shots on hotkeys (roadmap item 3.2)

Approved on 2026-12-25.

## Why
The three framing buttons cut at once and only sit in the menu, and only the last dragged view is remembered.
A streamer wants to punch in on the face and back out without leaving the game.

## What the user sees
| Default key | Action |
|---|---|
| `Shift+1` / `2` / `3` | Face / Half body / Full body |
| `Shift+4` / `5` / `6` | My shot 1 / 2 / 3 |
| `Shift+R` | Once around the avatar (4 s), ending where it began |

They sit in the normal hotkey table, so "Use gaming hotkeys" makes them work in games. The Scene/OBS tab gets,
under Camera framing: the three buttons, three rows "My shot n" with Go and Save this view, Turn around once,
and the glide time (0.8 s; 0 = cut).

## Rules
- The camera travels around the avatar, never through it. The same time at every frame rate.
- The same hotkey again goes back to the view before. The menu buttons always go to their view.
- Another shot can start half-way; the mouse stops any movement and takes over.
- A free shot slot says so instead of moving. The background picture doesn't turn.
- The app opens in the last shot, or in the last dragged view.
- My shots go along in the avatar file. The last view still doesn't.
- A new default key that the user already uses for something else stays empty.

## Approaches
- **A, picked: three fixed slots of your own.** Keys are easy to remember, and it is the hotkey table that exists.
- B: any number of named shots, each with its own speed. More to set up and a longer menu.
