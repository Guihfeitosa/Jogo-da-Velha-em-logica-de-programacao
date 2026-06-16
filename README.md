# Tic-Tac-Toe — Programming Logic Live

An interactive **tic-tac-toe** game where every move streams the underlying
JavaScript code into a terminal-style side panel in real time — like watching
a debugger execute as you play.

Built for learning programming logic: each click triggers
`handleCellClick()`, which validates the move, updates the board, and checks
for a winner. Every step shows up as syntax-highlighted code on the right.

## ✨ Features

- **Play vs Bot** — a 5-step strategy AI:
  1. Win if it can
  2. Block the opponent if they would win next turn
  3. Take the center
  4. Take a corner
  5. Fall back to an edge
- **2 Players mode** — local PvP for two humans
- **Live terminal panel** with:
  - macOS-style window chrome (red/yellow/green dots)
  - Line numbers + blinking cursor
  - Full syntax highlighting (keywords, strings, numbers, functions, variables, comments)
  - Auto-scroll + recent-line highlight
  - Bot reasoning printed as JS: `> botMove(board, "O")`, then each step's
    decision with `// returns -1` / `// returns 5` inline comments
- **Scoreboard** (X / Draws / O) that adapts to the mode
- **Winning cells** highlighted with an emerald glow
- **Spring animations** on every X/O placement (Framer Motion)
- **Fully responsive** (mobile-first, tested at 375×812)
- **Dark theme** with a cyan / amber / emerald palette

## 🧠 How the bot "thinks"

The bot's reasoning is shown live in the terminal as JavaScript:

```js
// === Bot thinking — Player O's turn ===
> botMove(board, "O")
// Step 1 — check if the bot can win this turn
const winMove = findWinningMove(board, "O");  // returns -1
// No winning move available — move on to step 2
// Step 2 — block the opponent if they could win next turn
const blockMove = findWinningMove(board, "X");  // returns 5
// Opponent would win at index 5 — blocking!
board[1][2] = "O";  // bot blocks here
// Increment the move counter
moves++;  // now equals 4
// Pass the turn to the next player
currentPlayer = "X";
> checkWinner()
// ...
```

## 🛠 Tech Stack

- **Next.js 16** (App Router)
- **TypeScript 5**
- **Tailwind CSS 4** + **shadcn/ui**
- **Framer Motion** for animations
- **Lucide React** for icons

## 🚀 Run locally

```bash
bun install
bun run dev
```

Then open http://localhost:3000.

## 📁 Project structure

```
src/
├── app/
│   ├── layout.tsx        # Root layout + metadata
│   ├── page.tsx          # Main component (game + terminal + bot AI)
│   └── globals.css       # Tailwind + terminal animations
├── components/ui/        # shadcn/ui components
└── lib/                  # utils
```

## 📜 License

MIT — free to use, modify, and share.
