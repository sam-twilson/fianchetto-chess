# Fianchetto, an openings trainer

Double-click `index.html` to open it. It needs no install and works offline. Progress is stored in the browser you use, so stick to one.

- **Explore**: walk through lines, see the best move, why it works, the bigger idea, and what comes next. Play anything you like; Stockfish takes over past the prepared lines.
- **Practice**: play against an opponent that varies its replies. After each move you see the other good paths from that spot.
- **Puzzles**: key ideas from the lines, plus tactics from real games in the same openings.
- **Home**: nine prepared courses, and a search over 3,865 named openings.

Draw arrows: right-click and drag from one square to another. Right-click a square to circle it, repeat to remove, left-click to clear. Hold Ctrl for red, Shift for green or Alt for blue. On a touchscreen, use the Draw button.

Keyboard: left and right arrows step through moves in Explore. With the board focused, Shift + arrows move a cursor and Enter picks a piece or square.

## Add or change lines

Edit or add a text file in `tools/courses`, then run:

    pip install chess
    python tools/build_data.py

The script checks that every move is legal and rewrites `data/courses.js`.

## Credits and licenses

| Part | Source | License |
|---|---|---|
| Engine | Stockfish 18 lite, via the `stockfish` npm package (Nathan Rugg), https://github.com/nmrugg/stockfish.js | GPL-3.0, text in `vendor/licenses` |
| Rules | chess.js 0.10.3, Jeff Hlywa | BSD-2-Clause |
| 3D | three.js r128 | MIT |
| Opening names, puzzles | Lichess | CC0 |
| Pieces: Classic | Colin M.L. Burnett | GPL-2.0+ |
| Pieces: Merida | Armando Hernandez Marroquin | GPL-2.0+ |
| Pieces: Bold (mpchess) | Maxime Chupin | GPL-3.0+ |
| Pieces: Chessnut | Alexis Luengas | Apache-2.0 |
| Pieces: Celtic, Fantasy | Maurizio Monge | MIT |
| Pieces: Soft | RhosGFX | CC0 |
| Fonts | Newsreader, Instrument Sans | SIL OFL 1.1 |

The 3D pieces are generated in `js/board3d.js`. The look was inspired by Opening Atlas by Andre Spencer; none of its code is used.
