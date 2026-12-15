# String Art Winder – G-code generator

Your Bambu Lab **A1, A1 mini or A2L** prints a frame with pins, pauses, and then winds string art by itself with a needle clipped onto the toolhead. This page makes the print job for your own design.

**[Open the generator](https://gelepdesign.github.io/string-winder/)** – runs in your browser, nothing is uploaded.

[![Support me on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-f2d21f?logo=kofi&logoColor=0c274f)](https://ko-fi.com/gelepdesign) The generator and the files are free. If they saved you time, you can buy me a coffee ☕

## ⚠️ Two rules for every job
- **Use only the files with YOUR printer in the name** (`_A1`, `_A1_mini`, `_A2L`). The printed parts fit all three printers, the G-code files do not.
- **The needle mount is OFF when you send a job.** Every job starts with homing; you clip the mount on only at the pause.

Tested on the A1. The A1 mini and A2L files are made from the official Bambu Studio profiles but are **not tested on a real printer yet**.

## What is here
| Folder | Contents |
|---|---|
| `web/` | The generator page |
| `web/files/<printer>/` | Ready jobs: needle height (`calib_gap_…`), demo star (`string_job_demo_…`), grid (`string_job_grid_…`) |
| `docs/` | [Assembly and user guide](docs/String-Art-Winder-Guide.pdf) · [Generator manual](docs/String-Art-Winder-Generator-Manual.pdf) |

## Download
Green **Code** button → **Download ZIP**. To use the generator offline, open a terminal in the unzipped `web` folder, run `python3 -m http.server`, then open http://localhost:8000.

## Print the parts
The 3D parts and print profiles (A1, A1 mini, A2L) are on MakerWorld: **[String Art Winder on MakerWorld](https://makerworld.com/en/models/3824927)**

Only use winder files from this page. A changed file can move the needle where it should not.

String Art Winder by Gelep Design · free for personal use · no warranty: watch your printer while it runs.
