'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { RotateCcw, Terminal, Code2, Trophy, Hash, User, Cpu, Zap, Bot, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

// ============================================================
// Types
// ============================================================
type Cell = 'X' | 'O' | null
type Player = 'X' | 'O'
type Outcome = Player | 'DRAW' | null
type GameMode = 'PVP' | 'BOT'

interface Token {
  t: string // text
  c: string // tailwind class
}

interface LogLine {
  id: number
  segments: Token[]
  effect?: () => void
}

// ============================================================
// Constants — winning combinations for tic-tac-toe
// ============================================================
const WINNING_COMBOS: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6],            // diagonals
]

// Strategic positions used by the bot
const CORNERS = [0, 2, 6, 8]
const EDGES = [1, 3, 5, 7]
const CENTER = 4

// ============================================================
// Token helpers (syntax highlighting)
// ============================================================
const kw    = (s: string): Token => ({ t: s, c: 'text-pink-400 font-medium' })        // if, for, return, function...
const str   = (s: string): Token => ({ t: s, c: 'text-emerald-400' })                  // "X", "O"...
const num   = (s: string | number): Token => ({ t: String(s), c: 'text-amber-300' })   // 0, 1, 9...
const fn    = (s: string): Token => ({ t: s, c: 'text-yellow-300' })                   // checkWinner, handleCellClick...
const vr    = (s: string): Token => ({ t: s, c: 'text-sky-300' })                      // board, currentPlayer...
const cm    = (s: string): Token => ({ t: s, c: 'text-zinc-500 italic' })              // // comment
const op    = (s: string): Token => ({ t: s, c: 'text-zinc-300' })                     // operators = === ,
const out   = (s: string): Token => ({ t: s, c: 'text-emerald-300 font-medium' })      // console output (> lines)
const punct = (s: string): Token => ({ t: s, c: 'text-zinc-400' })                     // { } ( ) ;

// ============================================================
// Log line builders
// ============================================================
// IDs are kept on `window` so they survive HMR reloads (which would
// otherwise reset the module-level counter and produce duplicate keys).
let logIdCounter = 0
const newId = (): number => {
  if (typeof window !== 'undefined') {
    const w = window as unknown as { __logIdCounter?: number }
    w.__logIdCounter = (w.__logIdCounter ?? 0) + 1
    return w.__logIdCounter
  }
  return ++logIdCounter
}

function line(...segments: Token[]): LogLine {
  return { id: newId(), segments }
}
function lineWithEffect(effect: () => void, ...segments: Token[]): LogLine {
  return { id: newId(), segments, effect }
}

// Comment line: // text
function comment(text: string): LogLine {
  return line(cm(`// ${text}`))
}

// Function call line in the console: > checkWinner()
function consoleCall(text: string, args: string = ''): LogLine {
  return line(out('> '), fn(text), punct(args))
}

// ============================================================
// Game logic
// ============================================================
function checkWinner(board: Cell[]): { winner: Player; combo: number[] } | null {
  for (const combo of WINNING_COMBOS) {
    const [a, b, c] = combo
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as Player, combo }
    }
  }
  return null
}

// Would placing `player` on index `i` win the game?
function wouldWin(board: Cell[], i: number, player: Player): boolean {
  const next = [...board]
  next[i] = player
  return checkWinner(next)?.winner === player
}

// Returns first index that wins for `player`, or -1
function findWinningMove(board: Cell[], player: Player): number {
  for (let i = 0; i < 9; i++) {
    if (board[i] === null && wouldWin(board, i, player)) return i
  }
  return -1
}

// ============================================================
// Bot: strategy-based AI (teachable, beats casual players)
//   1. If it can win this turn, take the win
//   2. If the opponent can win next turn, block them
//   3. Take the center if it's free
//   4. Take a corner if any is free
//   5. Otherwise take any edge
// ============================================================
interface BotDecision {
  move: number
  reason: string
  step: number
}

function decideBotMove(board: Cell[], botPlayer: Player): BotDecision {
  const humanPlayer: Player = botPlayer === 'X' ? 'O' : 'X'

  // Step 1 — try to win
  const winMove = findWinningMove(board, botPlayer)
  if (winMove !== -1) {
    return { move: winMove, reason: `Bot can win by placing at index ${winMove}`, step: 1 }
  }

  // Step 2 — block opponent
  const blockMove = findWinningMove(board, humanPlayer)
  if (blockMove !== -1) {
    return { move: blockMove, reason: `Opponent would win at index ${blockMove} — blocking`, step: 2 }
  }

  // Step 3 — center
  if (board[CENTER] === null) {
    return { move: CENTER, reason: 'Center is open — strongest strategic position', step: 3 }
  }

  // Step 4 — corner
  const openCorners = CORNERS.filter(i => board[i] === null)
  if (openCorners.length > 0) {
    const pick = openCorners[Math.floor(Math.random() * openCorners.length)]
    return { move: pick, reason: `No winning/blocking move — taking corner at index ${pick}`, step: 4 }
  }

  // Step 5 — edge
  const openEdges = EDGES.filter(i => board[i] === null)
  if (openEdges.length > 0) {
    const pick = openEdges[Math.floor(Math.random() * openEdges.length)]
    return { move: pick, reason: `Falling back to edge at index ${pick}`, step: 5 }
  }

  // Should never reach here — board is full
  return { move: -1, reason: 'No moves available', step: -1 }
}

// ============================================================
// Post-move log sequence (shared between human and bot moves).
// Assumes the cell has just been marked. Emits the moves++, the
// player switch, the checkWinner() call and the outcome handling.
// ============================================================
function buildPostMoveLogs(
  boardAfterMove: Cell[],
  player: Player,
  moveNumber: number,
  actorLabel: string,
  effects: {
    switchPlayer: () => void
    setWinner: (v: Player, combo: number[]) => void
    setDraw: () => void
  }
): LogLine[] {
  const nextPlayer: Player = player === 'X' ? 'O' : 'X'
  const logs: LogLine[] = [
    comment('Increment the move counter'),
    line(vr('moves'), op('++'), punct(';'), cm(`  // now equals ${moveNumber}`)),
    comment('Pass the turn to the next player'),
    lineWithEffect(
      effects.switchPlayer,
      vr('currentPlayer'), op(' = '), str(`"${nextPlayer}"`), punct(';'),
    ),
    consoleCall('checkWinner', '()'),
    comment('Iterate the 8 winning combinations (3 rows, 3 columns, 2 diagonals)'),
    line(
      kw('for '), punct('('), kw('const '), vr('combo'), op(' of '), vr('WINNING_COMBOS'), punct(') '), punct('{'),
      cm(' check combo...'), punct(' }')
    ),
  ]

  const result = checkWinner(boardAfterMove)

  if (result) {
    logs.push(
      comment(`WINNING COMBINATION FOUND: [${result.combo.join(', ')}]`),
      lineWithEffect(
        () => effects.setWinner(result.winner, result.combo),
        vr('winner'), op(' = '), str(`"${result.winner}"`), punct(';'),
        cm('  // game over!'),
      ),
      consoleCall('highlightCells', `(${result.combo.join(', ')})`),
      comment(`>>> ${result.winner === player ? actorLabel : `Player ${result.winner}`} wins the game! <<<`),
    )
  } else if (boardAfterMove.every(c => c !== null)) {
    logs.push(
      comment('No winning combination — check for a draw'),
      consoleCall('checkDraw', '()'),
      comment('All 9 cells are filled with no winner'),
      lineWithEffect(
        effects.setDraw,
        vr('winner'), op(' = '), str('"DRAW"'), punct(';'),
        cm('  // game over!'),
      ),
      comment('>>> Draw! No winner. <<<'),
    )
  } else {
    const remaining = 9 - moveNumber
    logs.push(
      comment('No complete combination — no winner so far'),
      consoleCall('checkDraw', '()'),
      comment(`${remaining} cell(s) still free — game continues`),
    )
  }

  return logs
}

// ============================================================
// Human move log sequence
// ============================================================
function buildHumanMoveLogs(
  board: Cell[],
  index: number,
  player: Player,
  moveNumber: number,
  effects: {
    applyMove: () => void
    switchPlayer: () => void
    setWinner: (v: Player, combo: number[]) => void
    setDraw: () => void
  }
): LogLine[] {
  const row = Math.floor(index / 3)
  const col = index % 3
  const actorLabel = `Player ${player}`

  const preMove: LogLine[] = [
    comment(`=== Move #${moveNumber} — ${actorLabel}'s turn ===`),
    consoleCall('handleCellClick', `(row=${row}, col=${col})`),
    comment('Check if the game has already ended'),
    line(
      kw('if '), punct('('), vr('winner'), op(' !== '), str('null'), punct(') '), punct('{'),
      kw(' return'), punct('; '), punct('}')
    ),
    comment('Check if the cell is empty'),
    line(
      kw('if '), punct('('), vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
      op(' !== '), kw('null'), punct(') '), punct('{'),
      kw(' return'), punct('; '), punct('}')
    ),
    comment('Mark the cell with the current player\'s symbol'),
    lineWithEffect(
      effects.applyMove,
      vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
      op(' = '), str(`"${player}"`), punct(';'),
      cm(`  // cell marked`),
    ),
  ]

  const boardAfter = [...board]
  boardAfter[index] = player
  const postMove = buildPostMoveLogs(boardAfter, player, moveNumber, actorLabel, effects)
  return [...preMove, ...postMove]
}

// ============================================================
// Bot "thinking" log sequence — explains the AI's reasoning
// ============================================================
function buildBotThinkingLogs(
  board: Cell[],
  botPlayer: Player,
  decision: BotDecision,
  moveNumber: number,
  applyBotMove: () => void
): LogLine[] {
  const humanPlayer: Player = botPlayer === 'X' ? 'O' : 'X'
  const row = Math.floor(decision.move / 3)
  const col = decision.move % 3

  const logs: LogLine[] = [
    comment(`=== Bot thinking — Player ${botPlayer}'s turn ===`),
    consoleCall('botMove', `(board, "${botPlayer}")`),
    comment('Step 1 — check if the bot can win this turn'),
    line(
      kw('const '), vr('winMove'), op(' = '), fn('findWinningMove'), punct('('), vr('board'), punct(', '), str(`"${botPlayer}"`), punct(');'),
      cm(`  // returns ${decision.step === 1 ? decision.move : -1}`),
    ),
  ]

  if (decision.step === 1) {
    logs.push(
      comment(`Found winning move at index ${decision.move} — taking it!`),
      lineWithEffect(
        applyBotMove,
        vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
        op(' = '), str(`"${botPlayer}"`), punct(';'),
        cm(`  // bot plays here`),
      ),
    )
    return logs
  }

  logs.push(comment('No winning move available — move on to step 2'))
  logs.push(
    comment('Step 2 — block the opponent if they could win next turn'),
    line(
      kw('const '), vr('blockMove'), op(' = '), fn('findWinningMove'), punct('('), vr('board'), punct(', '), str(`"${humanPlayer}"`), punct(');'),
      cm(`  // returns ${decision.step === 2 ? decision.move : -1}`),
    ),
  )

  if (decision.step === 2) {
    logs.push(
      comment(`Opponent would win at index ${decision.move} — blocking!`),
      lineWithEffect(
        applyBotMove,
        vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
        op(' = '), str(`"${botPlayer}"`), punct(';'),
        cm(`  // bot blocks here`),
      ),
    )
    return logs
  }

  logs.push(comment('No blocking needed — move on to step 3'))
  logs.push(
    comment('Step 3 — take the center if it is free'),
    line(
      kw('if '), punct('('), vr('board'), punct('['), num(4), punct(']'), op(' === '), kw('null'), punct(') '),
      kw('return'), num(4), punct(';'),
      cm(decision.step === 3 ? `  // returns ${decision.move}` : '  // center is taken, skip'),
    ),
  )

  if (decision.step === 3) {
    logs.push(
      comment('Center is free — taking it'),
      lineWithEffect(
        applyBotMove,
        vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
        op(' = '), str(`"${botPlayer}"`), punct(';'),
        cm(`  // bot takes center`),
      ),
    )
    return logs
  }

  logs.push(comment('Center is taken — move on to step 4'))
  logs.push(
    comment('Step 4 — take an available corner'),
    line(
      kw('const '), vr('corners'), op(' = '), punct('['), num(0), punct(', '), num(2), punct(', '), num(6), punct(', '), num(8), punct('].'),
      fn('filter'), punct('('), vr('i'), op(' => '), vr('board'), punct('['), vr('i'), punct(']'), op(' === '), kw('null'), punct(');'),
    ),
  )

  if (decision.step === 4) {
    logs.push(
      comment(`Corners available — taking index ${decision.move}`),
      lineWithEffect(
        applyBotMove,
        vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
        op(' = '), str(`"${botPlayer}"`), punct(';'),
        cm(`  // bot takes a corner`),
      ),
    )
    return logs
  }

  logs.push(comment('No corners available — move on to step 5'))
  logs.push(
    comment('Step 5 — fall back to any available edge'),
    lineWithEffect(
      applyBotMove,
      vr('board'), punct('['), num(row), punct(']['), num(col), punct(']'),
      op(' = '), str(`"${botPlayer}"`), punct(';'),
      cm(`  // bot takes an edge`),
    ),
  )

  return logs
}

function buildResetLogs(): LogLine[] {
  const nulls: Token[] = []
  for (let i = 0; i < 9; i++) {
    nulls.push(kw('null'))
    if (i < 8) nulls.push(punct(', '))
  }
  return [
    comment('=== Resetting the game ==='),
    line(kw('function '), fn('resetGame'), punct('() {')),
    line(vr('  board'), op(' = '), punct('['), ...nulls, punct('];')),
    line(vr('  currentPlayer'), op(' = '), str('"X"'), punct(';')),
    line(vr('  winner'), op(' = '), kw('null'), punct(';')),
    line(vr('  moves'), op(' = '), num(0), punct(';')),
    line(vr('  winningCombination'), op(' = '), kw('null'), punct(';')),
    line(punct('}')),
    consoleCall('resetGame', '()'),
    comment('State reset — ready for a new game'),
  ]
}

function buildInitialLogs(mode: GameMode): LogLine[] {
  return [
    comment('=== Initializing tic-tac-toe ==='),
    line(kw('const '), vr('WINNING_COMBOS'), op(' = '), punct('['),
         cm(' 8 winning combinations'), punct(']')),
    line(kw('let '),   vr('board'),            op(' = '), fn('Array'), punct('('), num(9), punct(').'), fn('fill'), punct('('), kw('null'), punct(');')),
    line(kw('let '),   vr('currentPlayer'),    op(' = '), str('"X"'),   punct(';')),
    line(kw('let '),   vr('winner'),           op(' = '), kw('null'),   punct(';')),
    line(kw('let '),   vr('moves'),            op(' = '), num(0),       punct(';')),
    line(kw('const '), vr('mode'),             op(' = '), str(`"${mode}"`), punct(';')),
    comment(mode === 'BOT'
      ? 'Mode: vs Bot — you are X, the bot is O. Click a cell to start!'
      : 'Mode: 2 Players — X and O take turns. Click a cell to start!'),
  ]
}

// ============================================================
// Main component
// ============================================================
export default function Home() {
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null))
  const [currentPlayer, setCurrentPlayer] = useState<Player>('X')
  const [winner, setWinner] = useState<Outcome>(null)
  const [winningCombination, setWinningCombination] = useState<number[] | null>(null)
  const [moves, setMoves] = useState(0)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [score, setScore] = useState({ X: 0, O: 0, draws: 0 })
  const [recentHighlight, setRecentHighlight] = useState<number | null>(null)
  const [mode, setMode] = useState<GameMode>('BOT') // default: play vs Bot
  const [botThinking, setBotThinking] = useState(false)

  // The bot is always 'O'
  const BOT_PLAYER: Player = 'O'

  // Log queue for typing effect (line by line)
  const queueRef = useRef<LogLine[]>([])
  const processingRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const logContainerRef = useRef<HTMLDivElement>(null)

  // Mirror of state used by the queue's tick to decide if it should
  // trigger the bot once the queue empties. Refs don't trigger re-renders,
  // so we keep this in sync via a small effect.
  const stateRef = useRef({ mode, currentPlayer, winner, board, moves })
  useEffect(() => {
    stateRef.current = { mode, currentPlayer, winner, board, moves }
  }, [mode, currentPlayer, winner, board, moves])

  // Forward declaration so the tick can call back into the bot trigger.
  const maybeTriggerBotRef = useRef<() => void>(() => {})

  // Enqueue logs and process them one at a time
  const enqueueLogs = useCallback((newLines: LogLine[]) => {
    queueRef.current = queueRef.current.concat(newLines)
    if (timerRef.current) return

    const tick = () => {
      if (queueRef.current.length === 0) {
        timerRef.current = null
        processingRef.current = false
        // Queue is empty — see if the bot should move next.
        maybeTriggerBotRef.current()
        return
      }

      const nextLine = queueRef.current[0]
      queueRef.current = queueRef.current.slice(1)
      processingRef.current = true

      setLogs(prev => [...prev, nextLine])
      setRecentHighlight(nextLine.id)
      if (nextLine.effect) nextLine.effect()

      const delay = nextLine.segments.length > 4 ? 110 : 70
      timerRef.current = setTimeout(tick, delay)
    }

    timerRef.current = setTimeout(tick, 0)
  }, [])

  // Initialize logs on mount
  useEffect(() => {
    enqueueLogs(buildInitialLogs('BOT'))
  }, [enqueueLogs])

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    const el = logContainerRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [logs])

  // ============================================================
  // Apply a move (used by both human and bot)
  // ============================================================
  const applyMove = useCallback((index: number, player: Player) => {
    setBoard(prev => {
      const next = [...prev]
      next[index] = player
      return next
    })
    setMoves(n => n + 1)
  }, [])

  // ============================================================
  // Resolve a HUMAN move: build logs + apply state changes
  // ============================================================
  const resolveHumanMove = (index: number, player: Player) => {
    const moveNumber = moves + 1

    const moveLogs = buildHumanMoveLogs(board, index, player, moveNumber, {
      applyMove: () => applyMove(index, player),
      switchPlayer: () => setCurrentPlayer(player === 'X' ? 'O' : 'X'),
      setWinner: (v, combo) => {
        setWinner(v)
        setWinningCombination(combo)
        setScore(p => ({ ...p, [v]: (p as any)[v] + 1 }))
      },
      setDraw: () => {
        setWinner('DRAW')
        setScore(p => ({ ...p, draws: p.draws + 1 }))
      },
    })
    enqueueLogs(moveLogs)
  }

  // ============================================================
  // Bot move: pick a move via strategy, build "thinking" logs +
  // post-move logs (switch player + check winner).
  // ============================================================
  const triggerBotMove = useCallback((currentBoard: Cell[], moveNumber: number) => {
    const decision = decideBotMove(currentBoard, BOT_PLAYER)
    if (decision.move === -1) return

    // Bot thinking logs end with the applyBotMove effect (sets the cell).
    const botLogs = buildBotThinkingLogs(
      currentBoard,
      BOT_PLAYER,
      decision,
      moveNumber,
      () => applyMove(decision.move, BOT_PLAYER),
    )

    // After the bot applies its move, build the shared post-move logs
    // (moves++, switch player back to X, checkWinner, outcome).
    const boardAfter = [...currentBoard]
    boardAfter[decision.move] = BOT_PLAYER
    const postLogs = buildPostMoveLogs(boardAfter, BOT_PLAYER, moveNumber, `Bot (${BOT_PLAYER})`, {
      switchPlayer: () => setCurrentPlayer('X'),
      setWinner: (v, combo) => {
        setWinner(v)
        setWinningCombination(combo)
        setScore(p => ({ ...p, [v]: (p as any)[v] + 1 }))
      },
      setDraw: () => {
        setWinner('DRAW')
        setScore(p => ({ ...p, draws: p.draws + 1 }))
      },
    })

    enqueueLogs([...botLogs, ...postLogs])
  }, [enqueueLogs, applyMove])

  // ============================================================
  // Check whether it's the bot's turn and, if so, schedule its move.
  // Called by the queue's tick when the queue empties.
  // ============================================================
  const maybeTriggerBot = useCallback(() => {
    const s = stateRef.current
    if (s.mode !== 'BOT') return
    if (s.winner !== null) return
    if (s.currentPlayer !== BOT_PLAYER) return
    if (queueRef.current.length > 0 || processingRef.current) return

    // It's the bot's turn and the queue is empty — trigger the bot.
    setBotThinking(true)
    const moveNumber = s.moves + 1
    const t = setTimeout(() => {
      setBotThinking(false)
      triggerBotMove(s.board, moveNumber)
    }, 700)
    return () => clearTimeout(t)
  }, [triggerBotMove])

  // Keep the ref pointed at the latest version of maybeTriggerBot.
  useEffect(() => {
    maybeTriggerBotRef.current = maybeTriggerBot
  }, [maybeTriggerBot])

  // ============================================================
  // Click handler — only used when it's a human's turn
  // ============================================================
  const handleCellClick = (index: number) => {
    if (winner !== null) return
    if (board[index] !== null) return
    if (processingRef.current && queueRef.current.length > 2) return // avoid spam
    if (mode === 'BOT' && currentPlayer === BOT_PLAYER) return // not your turn

    resolveHumanMove(index, currentPlayer)
  }

  // ============================================================
  // Reset the game
  // ============================================================
  const handleReset = () => {
    setBoard(Array(9).fill(null))
    setCurrentPlayer('X')
    setWinner(null)
    setWinningCombination(null)
    setMoves(0)
    setBotThinking(false)
    enqueueLogs(buildResetLogs())
  }

  // ============================================================
  // Switch game mode
  // ============================================================
  const handleModeChange = (newMode: GameMode) => {
    if (newMode === mode) return
    setMode(newMode)
    setBoard(Array(9).fill(null))
    setCurrentPlayer('X')
    setWinner(null)
    setWinningCombination(null)
    setMoves(0)
    setBotThinking(false)
    enqueueLogs([
      ...buildResetLogs(),
      ...buildInitialLogs(newMode),
    ])
  }

  // ============================================================
  // Render
  // ============================================================
  const statusText = winner === null
    ? botThinking
      ? 'Bot is thinking...'
      : `Current turn: ${currentPlayer}`
    : winner === 'DRAW'
      ? 'Draw! Game over.'
      : `${winner === BOT_PLAYER && mode === 'BOT' ? 'Bot' : `Player ${winner}`} wins!`

  const statusColor = winner === null
    ? currentPlayer === 'X' ? 'text-cyan-400' : 'text-amber-400'
    : winner === 'DRAW' ? 'text-zinc-300' : winner === 'X' ? 'text-cyan-400' : 'text-amber-400'

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
                <span className="text-cyan-400 font-bold text-lg">X</span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                <span className="text-amber-400 font-bold text-lg">O</span>
              </div>
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-semibold leading-tight">
                Tic-Tac-Toe <span className="text-zinc-500 font-normal">— Programming Logic</span>
              </h1>
              <p className="text-xs text-zinc-500 hidden sm:block">
                Watch the commands and logic execute in real time on every move
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Mode toggle */}
            <div className="flex items-center rounded-lg border border-zinc-700 bg-zinc-900 overflow-hidden">
              <button
                onClick={() => handleModeChange('BOT')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === 'BOT' ? 'bg-amber-500/15 text-amber-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
                aria-pressed={mode === 'BOT'}
              >
                <Bot className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">vs Bot</span>
                <span className="sm:hidden">Bot</span>
              </button>
              <button
                onClick={() => handleModeChange('PVP')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === 'PVP' ? 'bg-cyan-500/15 text-cyan-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
                aria-pressed={mode === 'PVP'}
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">2 Players</span>
                <span className="sm:hidden">2P</span>
              </button>
            </div>
            <Badge variant="outline" className="hidden md:flex border-zinc-700 text-zinc-400 bg-zinc-900/50">
              <Code2 className="w-3 h-3 mr-1" />
              tic_tac_toe.js
            </Badge>
            <Button
              onClick={handleReset}
              variant="outline"
              size="sm"
              className="border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white"
            >
              <RotateCcw className="w-4 h-4 mr-1.5" />
              Reset
            </Button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 h-full">

          {/* ============ Left column: Game ============ */}
          <section className="lg:col-span-2 flex flex-col gap-4">
            {/* Scoreboard */}
            <div className="grid grid-cols-3 gap-2">
              <ScoreCard
                icon={
                  mode === 'BOT' ? (
                    <User className="w-4 h-4 text-cyan-400" />
                  ) : (
                    <span className="text-cyan-400 font-bold text-lg">X</span>
                  )
                }
                label={mode === 'BOT' ? 'You (X)' : 'Wins X'}
                value={score.X}
                color="cyan"
              />
              <ScoreCard
                icon={<Hash className="w-4 h-4 text-zinc-400" />}
                label="Draws"
                value={score.draws}
                color="zinc"
              />
              <ScoreCard
                icon={
                  mode === 'BOT' ? (
                    <Bot className="w-4 h-4 text-amber-400" />
                  ) : (
                    <span className="text-amber-400 font-bold text-lg">O</span>
                  )
                }
                label={mode === 'BOT' ? 'Bot (O)' : 'Wins O'}
                value={score.O}
                color="amber"
              />
            </div>

            {/* Status */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {winner === null ? (
                  botThinking ? (
                    <Bot className={`w-4 h-4 ${statusColor} animate-pulse`} />
                  ) : (
                    <User className={`w-4 h-4 ${statusColor}`} />
                  )
                ) : winner === 'DRAW' ? (
                  <Hash className={`w-4 h-4 ${statusColor}`} />
                ) : (
                  <Trophy className={`w-4 h-4 ${statusColor}`} />
                )}
                <span className="text-sm font-medium text-zinc-300 flex-shrink-0">Status:</span>
                <span className={`text-sm font-bold ${statusColor} truncate`}>{statusText}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-500 flex-shrink-0">
                <Zap className="w-3 h-3" />
                <span>{moves}/9 moves</span>
              </div>
            </div>

            {/* Board */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6 flex items-center justify-center relative">
              <div className="grid grid-cols-3 gap-2 sm:gap-3 aspect-square w-full max-w-[360px]">
                {board.map((cell, i) => {
                  const row = Math.floor(i / 3)
                  const col = i % 3
                  const isWinning = winningCombination?.includes(i) ?? false
                  const isBotTurn = mode === 'BOT' && currentPlayer === BOT_PLAYER && winner === null
                  const disabled = winner !== null || cell !== null || isBotTurn
                  return (
                    <button
                      key={i}
                      onClick={() => handleCellClick(i)}
                      disabled={disabled}
                      aria-label={`Cell row ${row}, col ${col}${cell ? `, marked ${cell}` : ', empty'}`}
                      className={`
                        relative aspect-square rounded-lg border-2 transition-all
                        flex items-center justify-center
                        ${isWinning
                          ? 'border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                          : cell
                            ? cell === 'X'
                              ? 'border-cyan-700/50 bg-cyan-900/20'
                              : 'border-amber-700/50 bg-amber-900/20'
                            : 'border-zinc-800 bg-zinc-800/30 hover:border-zinc-600 hover:bg-zinc-800/60 cursor-pointer'
                        }
                        ${disabled && !isWinning ? 'cursor-not-allowed' : ''}
                      `}
                    >
                      <AnimatePresence mode="wait">
                        {cell && (
                          <motion.span
                            key={cell + '-' + i}
                            initial={{ scale: 0, rotate: -45, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 280, damping: 18 }}
                            className={`text-5xl sm:text-6xl font-bold leading-none
                              ${cell === 'X' ? 'text-cyan-400' : 'text-amber-400'}
                              ${isWinning ? 'drop-shadow-[0_0_12px_currentColor]' : ''}
                            `}
                          >
                            {cell}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>
                  )
                })}
              </div>

              {/* Bot thinking overlay */}
              <AnimatePresence>
                {botThinking && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 rounded-xl bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center pointer-events-none"
                  >
                    <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-900 border border-amber-500/40 shadow-lg">
                      <Bot className="w-4 h-4 text-amber-400 animate-pulse" />
                      <span className="text-sm text-amber-300 font-mono">Bot is computing its move...</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Legend / how it works */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-400">
              <div className="flex items-center gap-2 mb-2 text-zinc-500 font-medium">
                <Cpu className="w-3.5 h-3.5" />
                <span>How it works</span>
              </div>
              <p className="leading-relaxed">
                Each click triggers <code className="text-yellow-300 bg-zinc-800 px-1 rounded">handleCellClick()</code>,
                which validates the move, updates the board and checks for a win or draw.
                {mode === 'BOT' && (
                  <> When it&apos;s the bot&apos;s turn, <code className="text-yellow-300 bg-zinc-800 px-1 rounded">botMove()</code> runs a 5-step strategy: win → block → center → corner → edge.</>
                )}{' '}
                Follow the execution in the terminal on the right.
              </p>
            </div>
          </section>

          {/* ============ Right column: Terminal ============ */}
          <section className="lg:col-span-3 flex flex-col min-h-[500px] lg:min-h-0 lg:h-[calc(100vh-180px)]">
            <div className="flex flex-col flex-1 rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden shadow-2xl">
              {/* Terminal title bar */}
              <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-900 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-red-500/80" />
                    <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                    <div className="w-3 h-3 rounded-full bg-green-500/80" />
                  </div>
                  <div className="ml-3 flex items-center gap-2 text-xs text-zinc-500">
                    <Terminal className="w-3.5 h-3.5" />
                    <span className="font-mono">tic_tac_toe.js — console</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-600 font-mono">
                  <span className="hidden sm:inline">node v20.10.0</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                    {logs.length} lines
                  </span>
                </div>
              </div>

              {/* Terminal content */}
              <div
                ref={logContainerRef}
                className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 font-mono text-[12.5px] sm:text-[13px] leading-relaxed terminal-scroll"
              >
                {logs.map((logLine, idx) => (
                  <div
                    key={logLine.id}
                    className={`
                      flex gap-3 px-2 py-0.5 rounded-sm transition-colors duration-500
                      ${recentHighlight === logLine.id ? 'bg-zinc-800/60' : 'bg-transparent'}
                    `}
                  >
                    <span className="select-none text-zinc-700 w-8 text-right flex-shrink-0">
                      {idx + 1}
                    </span>
                    <span className="whitespace-pre-wrap break-words flex-1">
                      {logLine.segments.map((seg, i) => (
                        <span key={i} className={seg.c}>{seg.t}</span>
                      ))}
                    </span>
                  </div>
                ))}

                {/* Blinking cursor */}
                <div className="flex gap-3 px-2 py-0.5">
                  <span className="select-none text-zinc-700 w-8 text-right flex-shrink-0">{logs.length + 1}</span>
                  <span className="flex items-center">
                    <span className="text-emerald-300">{'>'} </span>
                    <span className="inline-block w-2 h-4 bg-emerald-400 ml-1 animate-blink" />
                  </span>
                </div>
              </div>

              {/* Bottom bar */}
              <div className="px-4 py-2 border-t border-zinc-800 bg-zinc-900/80 flex items-center justify-between text-[11px] text-zinc-500 font-mono">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${botThinking ? 'bg-amber-500' : 'bg-emerald-500'} animate-pulse`} />
                    {botThinking ? 'bot computing' : 'real-time execution'}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline">UTF-8</span>
                  <span>JavaScript</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-zinc-800 bg-zinc-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 text-center text-xs text-zinc-600">
          Learn programming logic by watching the code run — every move is a function call.
        </div>
      </footer>
    </div>
  )
}

// ============================================================
// Subcomponent: scorecard
// ============================================================
function ScoreCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode
  label: string
  value: number
  color: 'cyan' | 'amber' | 'zinc'
}) {
  const colorMap = {
    cyan: 'border-cyan-500/30 bg-cyan-500/5',
    amber: 'border-amber-500/30 bg-amber-500/5',
    zinc: 'border-zinc-700 bg-zinc-800/30',
  }
  const textMap = {
    cyan: 'text-cyan-400',
    amber: 'text-amber-400',
    zinc: 'text-zinc-300',
  }
  return (
    <div className={`rounded-lg border ${colorMap[color]} px-3 py-2 flex flex-col items-center justify-center`}>
      <div className="flex items-center gap-1.5 mb-0.5">
        {icon}
        <span className="text-[10px] uppercase tracking-wide text-zinc-500 font-medium">{label}</span>
      </div>
      <span className={`text-2xl font-bold ${textMap[color]}`}>{value}</span>
    </div>
  )
}
