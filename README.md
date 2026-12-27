# String Art Winder – G-code generator

Your Bambu Lab **A1, A1 mini or A2L** prints a frame with pins, pauses, and then winds string art by itself with a needle clipped onto the toolhead. This page makes the print job for your own design.

**[Open the generator](https://gelepdesign.github.io/string-winder/)** – runs in your browser, nothing is uploaded.

▶️ **Watch on YouTube:** [Full guide, 10 min](https://youtu.be/WattbVruDFo) · [Short version, print + wind, 4 min](https://youtu.be/8R2SbtllfXM) · [Diamond, 1 min](https://youtu.be/azdu61UuF98) · [House, 1 min](https://youtu.be/K5gEjanIwG0)

[![Support me on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-f2d21f?logo=kofi&logoColor=0c274f)](https://ko-fi.com/gelepdesign) The generator and the files are free. If they saved you time, you can buy me a coffee ☕

## ❤️ Shaped frames
24 shapes. Pick a **heart**, star, six-point star, sun, flower, butterfly, four-leaf clover, Easter egg, diamond, drop, shield, bell, Christmas tree, house, pumpkin, ghost, mushroom, teddy head, rugby ball, triangle, square, pentagon, hexagon or octagon: the printer prints a frame in that shape and winds a ready pattern on it (**Outline** or **Full**; ten shapes have Full only), in one job. About 140 mm, the same on all three printers. **Heart – Full** ([step by step, PDF](docs/String-Art-Winder-Your-First-Heart.pdf))**, Diamond – Full and House – Full are tested on the A1**; the other shapes are checked by simulation, watch the first job.

For a picture from a photo, use any other string-art program and paste its pin list in **My own pin list** (round frame): the page shows how many pins to set.

## ⚠️ Two rules for every job
- **Use only the files with YOUR printer in the name** (`_A1`, `_A1_mini`, `_A2L`). The printed parts fit all three printers, the G-code files do not.
- **The needle mount is OFF when you send a job.** Every job starts with homing; you clip the mount on only at the pause.

Tested on the A1. The A1 mini and A2L files are made from the official Bambu Studio profiles but are **not tested on a real printer yet**.

## What is here
| Folder | Contents |
|---|---|
| `web/` | The generator page |
| `web/data/` | Frames for the generator: round frame and shaped frames, one set per printer |
| `web/files/<printer>/` | Ready jobs: needle height (`calib_gap_…`), demo star (`string_job_demo_…`), grid on a rectangular frame (`string_job_grid_…`) or on a round one (`string_job_grid_circle_…`); on the A1 also `winding_only_…`: only the winding again, on the frame still on the plate |
| `docs/` | [Assembly and user guide](docs/String-Art-Winder-Guide.pdf) · [Generator manual](docs/String-Art-Winder-Generator-Manual.pdf) · [Your first heart](docs/String-Art-Winder-Your-First-Heart.pdf) |

## Download
Green **Code** button → **Download ZIP**. To use the generator offline, open a terminal in the unzipped `web` folder, run `python3 -m http.server`, then open http://localhost:8000.

## Print the parts
The 3D parts and print profiles (A1, A1 mini, A2L) are on MakerWorld: **[String Art Winder on MakerWorld](https://makerworld.com/en/models/3824927)**

Only use winder files from this page. A changed file can move the needle where it should not.

## ✉️ Contact
Questions, ideas or collaborations: **[gelep.design@outlook.com](mailto:gelep.design@outlook.com)**

String Art Winder by Gelep Design · free for personal use · no warranty: watch your printer while it runs.
