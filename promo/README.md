# Promo library

Pictures for the itch.io page and for posting elsewhere, all built from this checkout by `npm run promo`. Nothing here is mocked up: the screenshots are the game running, and the drawn art is the game's own drawing code (its ships, sky, grid and weapon effects) at the size each picture needs.

## What goes where

| File | Size | Where it goes |
|---|---|---|
| `social-card-1200x630.png` | 1200×630 | itch: **Social media image**, shown when the page is linked. Also posts and chat links. The title and the title screen's pitch from `src/data/text.ts`, word for word, beside screenshot 01. |
| `favicon-512.png` | 512×512 | itch: **Favicon**. The unknown contact's diamond, the title's emblem, on space. Still a diamond at 16 px. |
| `wide-cover-2520x1080.png` | 2520×1080 (21:9) | itch: **Wide cover**, for home page featuring. The viewport at Close: the enemy Corvette firing a beam at you, your missiles climbing. No words, since itch lays the logo over it. |
| `logo.png` | 1799×322 | itch: **Logo**, transparent. The emblem beside the title, light letters with a dark edge, so it reads on white and on black. |
| `cover-630x500-gameplay.png` | 630×500 | itch: **Cover image** (pick one cover). The enemy at Close firing, above the title. |
| `cover-630x500-emblem.png` | 630×500 | itch: **Cover image**, the quieter option: the title screen's emblem. |
| `banner-960x200.png` | 960×200 | itch theme editor, banner image (replaces the title text). Short, so the 720px game stays above the fold. |
| `starfield-1920x1080.png` | 1920×1080 | A background: the sky the title screen draws (seed 1977, the Dusk star colors on its space color, `#0a0912`), with no text. It tiles seamlessly, so it can fill the itch page as a repeating background image, or sit full-bleed behind slides and posts. |
| `starfield-2560x1440.png` | 2560×1440 | The same sky at the same density and star size, for bigger screens. |
| `starfield-1920x1080-transparent.png` | 1920×1080 | Stars only, to lay over another color. The slide deck's dark slides carry this one. |
| `screenshots/01-close-their-laser.png` | 1280×720 | Screenshot 1: the danger language. Their Pulse Laser focused, its beam drawn to your ship, landing at once. |
| `screenshots/02-close-your-missile.png` | 1280×720 | Screenshot 2: your Torpedo's details and its arc to the target. |
| `screenshots/03-long-volleys.png` | 1280×720 | Screenshot 3: Long range, missiles in flight both ways, their hand behind sensor static. |
| `screenshots/04-title-cheat-sheet.png` | 1280×720 | Screenshot 4: the title, with START RUN, TUTORIAL and CREDITS, and the how-to-play cheat sheet. Answers the "I don't understand the controls" comments. |
| `screenshots/05-loot.png` | 1280×720 | Extra: the loot pick (sample data). |
| `screenshots/06-jump.png` | 1280×720 | Extra: fight on or extract (sample data). |
| `screenshots/07-destroyed.png` | 1280×720 | Extra: the destroyed screen. NEXT RUN goes to the ship screen. |

## Building them

`npm run promo` builds every picture here, in about 40 seconds; `npm run promo -- art` (or `shots`, `stars`) builds one kind. The same checkout gives the same pictures, byte for byte. Rebuild after a change to the screens, the words or the art, and look at what changed before you upload it.

- **shots**: the screenshots, each taken by `npm run shots` with the options in `SHOTS` in `build.mjs`. `--clean` hides the DEV tab, `--ship 3` flies the Monitor for its missiles, and there is no ghost server, so no contact depends on one running. The keys focus a card so its details and projection show: arrows move focus up into their hand, Tab along yours. A tuning change can change what a seed deals, so after one, check 01 to 03 and change their seed or keys in `SHOTS`.
- **art**: the pictures `render/` draws, at the sizes in `ART` in `build.mjs`. `render/art.ts` lays out each one; `render/viewport.ts` draws the fight's viewport with the game's own code (`ShipArt`, `Starfield`, `Effects` and the numbers in `fightLayout.ts`), scaled to the picture; `render/main.ts` draws it on a canvas of that size and hands it back. The social card is a page of its own (`render/social.html`), laid out over screenshot 01, so build the shots first when both change.
- **stars**: `starfield.mjs`, plain Node: the title screen's sky (`SCREEN_SKY` in `src/client/ui.ts`) at 1.5×, wrapped at its edges so it tiles. If that sky changes, change the script to match.

`build.mjs` also writes checks to `shots/promo/`, which git ignores: the logo on white, black and the game's space, and the favicon at 64, 32 and 16 px on light and dark tabs.

The words use the game's font stack (`FONT` in `src/client/icons.ts`): DejaVu Sans Mono on Linux, Menlo on a Mac. Build on the same kind of machine as last time, or the pictures with words change.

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

- **A face-off clip (GIF).** `npm run shots -- --during` shoots the round resolving after Space, at the moments it names. A clip needs those frames at a steady rate, and an encoder.
- **Taglines or other copy.** The words are yours to write; only the title and your pitch appear.
