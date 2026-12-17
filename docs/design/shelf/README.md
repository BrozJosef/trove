# The design canvas

The canvas is <https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D>. `project/` is a copy of it: one `.dc.html` file per board
and `canvas.json`, which places them.

- **A board is spec only if its title on the canvas says approved, or an entry in [../decisions.md](../decisions.md) does.** Most
  boards are options that were not picked. The built app wins over any board.
- For a new screen, start from `project/StarterScreen.dc.html` and [../system.md](../system.md).
- `tone.py`: the dot shadows' maths, ported to `web/src/ui/shade.ts`.
- `handoff-book/`, `handoff-contents/`, `handoff-cover-names/`: measured mock code behind the live open book, contents page
  and cover names.
