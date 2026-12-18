# Promo library

Pictures for the itch.io page and for posting elsewhere. Screenshots 01–03, and the cover, banner and social card cropped from them, show main at `7eb3b62`; 04, 05 and 07 show `5b80ca8`, with the tutorial, ghosts and the ship screen merged. All were shot with `npm run shots` on a copy of their commit with the DEV tab hidden. Nothing here is mocked up: the art is the game's own, cropped.

## What goes where

| File | Size | Where it goes |
|---|---|---|
| `cover-630x500-gameplay.png` | 630×500 | itch cover image (pick one cover). Their Pulse Laser's danger-red projection at Close. |
| `cover-630x500-emblem.png` | 630×500 | itch cover image, the quieter option: the title screen's emblem. |
| `banner-960x200.png` | 960×200 | itch theme editor, banner image (replaces the title text). Short, so the 720px game stays above the fold. |
| `starfield-1920x1080.png` | 1920×1080 | A background: the game's own starfield (seed 1977, the Dusk star colors on its space color, `#0a0912`), with no text. It tiles seamlessly, so it can fill the itch page as a repeating background image, or sit full-bleed behind slides and posts. |
| `starfield-2560x1440.png` | 2560×1440 | The same sky at the same density and star size, for bigger screens. |
| `starfield-1920x1080-transparent.png` | 1920×1080 | Stars only, to lay over another color. The slide deck's dark slides carry this one. |
| `social-card-1200x630.png` | 1200×630 | Posts and chat links (Bluesky, Discord, class channel). itch uses the cover for its own link previews. Carries the title's pitch from `src/data/text.ts`, word for word. |
| `screenshots/01-close-their-laser.png` | 1280×720 | Screenshot 1: the danger language. Their Pulse Laser focused, its beam drawn to your ship, landing at once. |
| `screenshots/02-close-your-missile.png` | 1280×720 | Screenshot 2: your Swarm Missile's details and its arc to the target. |
| `screenshots/03-long-volleys.png` | 1280×720 | Screenshot 3: Long range, missiles in flight both ways, their hand behind sensor static. |
| `screenshots/04-title-cheat-sheet.png` | 1280×720 | Screenshot 4: the title, with START RUN and TUTORIAL, and the how-to-play cheat sheet. Answers the "I don't understand the controls" comments. |
| `screenshots/05-loot.png` | 1280×720 | Extra: the loot pick (sample data). |
| `screenshots/06-jump.png` | 1280×720 | Extra: fight on or extract (sample data). |
| `screenshots/07-destroyed.png` | 1280×720 | Extra: the destroyed screen. NEXT RUN goes to the ship screen. |

## Retaking the screenshots

From a checkout of the build you want, with the DEV tab hidden (add `#dev-tab { display: none !important; }` to the `<style>` in `index.html` for the run, then undo it):

| File | Command |
|---|---|
| 01 | `npm run shots -- --seed 7 --keys 1,ArrowUp,ArrowRight,ArrowRight,ArrowRight --turns 3` |
| 02 | `npm run shots -- --seed 5 --keys 1,Tab,Tab,Tab --turns 3` |
| 03 | `npm run shots -- --seed 2 --keys 1,2 --turns 3` |
| 04 | `npm run shots -- --screen first` |
| 05–07 | `npm run shots -- --screen loot` (or `jump`, `destroyed`) |

The keys focus a card so its details and projection show: arrows move focus up into their hand, Tab along yours. A tuning change can change what a seed deals, so check the picture before you replace one.

The commands for 01–03 don't reproduce their pictures on `5b80ca8`. `npm run shots` presses Space once on the title, which now opens the tutorial offer on a first launch, so fight shots stop at the title until the script presses on through the ship screen. And a run now starts in the ship screen's first pick, not a random class, so seeds 7, 5 and 2 deal other fights: choose new seeds and keys once the script is fixed.

The starfields come from `node promo/starfield.mjs` (`--size WxH` for another size, `--transparent` for stars only), plain Node with no dependencies. It draws the sky the way `Starfield` in `src/client/ui.ts` does, so 1920×1080 is the game's 1280×720 sky at 1.5×; if the palette's star colors or the starfield change, change the script to match.

The cover, banner and social card were laid out as HTML at their exact sizes and captured in headless Firefox. They use the game's own font stack (`FONT` in `src/client/icons.ts`, DejaVu Sans Mono on Linux). If the game bundles a font later, redo them in it.

## itch page theme (Dusk, from `src/client/palette.ts`)

| Theme field | Color | Game role |
|---|---|---|
| Background | `#07060c` | page |
| Inner column | `#13111b` | panel |
| Text | `#efe6d2` | text |
| Links | `#ff8a3d` | you |
| Buttons | `#ff8a3d`, text `#140f0c` | you, ink |
| Borders | `#2e2a3a` | edge |

Embed: 1280×720 (the game's size, so text stays at 1:1), fullscreen button on, click to launch, no scrollbars, not mobile friendly (card details need hover or focus).

## Not here yet

- **A face-off clip (GIF).** `npm run shots` shoots at the commit prompt, before the reveal. A clip needs a mode that keeps shooting frames after Space, and an encoder.
- **Taglines or other copy.** The words are yours to write; only the title and your pitch appear.
