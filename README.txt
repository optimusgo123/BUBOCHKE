BUBOCHKA V7 — MARIANA ROUTE UPGRADE

This update specifically upgrades Mariana's journey and fixes stale-image caching.
Arman's route and character are retained from V6.

UPLOAD ALL 12 FILES IN THIS ZIP TO THE ROOT OF YOUR GITHUB PAGES REPOSITORY.
Choose to replace existing files when GitHub asks.

Files:
- index.html
- style.css
- game.js
- mariana.png
- mariana_jump_v7.png
- arman.png
- london.png
- paris.png
- germany.png
- ukraine_v7.png
- poland_v7.png
- README.txt

Mariana route:
Ukraine → Poland → Germany.
Ukraine now uses a detailed sunflower-field / Kyiv-inspired panorama.
Poland uses a new Warsaw panorama with the Polish flag and recognizable skyline.
Her character is slightly larger, has a dedicated jump pose extracted from the supplied sprite reference, and a more visible walk bob/lean animation.
The movement, collision, camera and level systems are shared with Arman's route.

Controls:
- Left / Right arrows or A / D: move.
- Space / Up / W: jump.
- Phone: hold arrow buttons and tap Jump.
- Escape: pause.

Installation:
1. Unzip this archive.
2. Open repository BUBOCHKE.
3. Add file → Upload files.
4. Select all 12 files from this folder.
5. Commit changes to main.
6. Wait for GitHub Pages to publish.
7. Open https://optimusgo123.github.io/BUBOCHKE/ and hard refresh with Ctrl+Shift+R.

Important:
The updated Mariana route uses versioned image filenames (ukraine_v7.png, poland_v7.png, mariana_jump_v7.png) and game.js?v=7 to avoid the browser showing cached V6 images.
