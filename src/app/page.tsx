'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { RotateCcw, Terminal, Code2, Trophy, Hash, User, Cpu, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

// ============================================================
// Tipos
// ============================================================
type Celula = 'X' | 'O' | null
type Jogador = 'X' | 'O'
type Resultado = Jogador | 'EMPATE' | null

interface Token {
  t: string // texto
  c: string // classe tailwind
}

interface LogLine {
  id: number
  segments: Token[]
  effect?: () => void
}

// ============================================================
// Constantes — combinações vencedoras do jogo da velha
// ============================================================
const COMBINACOES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // linhas
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // colunas
  [0, 4, 8], [2, 4, 6],            // diagonais
]

// ============================================================
// Helpers de tokens (syntax highlighting)
// ============================================================
const kw    = (s: string): Token => ({ t: s, c: 'text-pink-400 font-medium' })        // if, for, return, function...
const str   = (s: string): Token => ({ t: s, c: 'text-emerald-400' })                  // "X", "O"...
const num   = (s: string | number): Token => ({ t: String(s), c: 'text-amber-300' })   // 0, 1, 9...
const fn    = (s: string): Token => ({ t: s, c: 'text-yellow-300' })                   // verificarVencedor, clicarCelula...
const vr    = (s: string): Token => ({ t: s, c: 'text-sky-300' })                      // tabuleiro, jogadorAtual...
const cm    = (s: string): Token => ({ t: s, c: 'text-zinc-500 italic' })              // // comentário
const op    = (s: string): Token => ({ t: s, c: 'text-zinc-300' })                     // operadores = === ,
const out   = (s: string): Token => ({ t: s, c: 'text-emerald-300 font-medium' })      // saída do console (linhas >)
const punct = (s: string): Token => ({ t: s, c: 'text-zinc-400' })                     // { } ( ) ;

// ============================================================
// Builders de linhas de log
// ============================================================
let logIdCounter = 0
const newId = () => ++logIdCounter

function line(...segments: Token[]): LogLine {
  return { id: newId(), segments }
}
function lineWithEffect(effect: () => void, ...segments: Token[]): LogLine {
  return { id: newId(), segments, effect }
}

// Linha de comentário: // texto
function comentario(texto: string): LogLine {
  return line(cm(`// ${texto}`))
}

// Linha de "chamada de função no console": > verificarVencedor()
function chamadaConsole(texto: string, args: string = ''): LogLine {
  return line(out('> '), fn(texto), punct(args))
}

// ============================================================
// Lógica do jogo
// ============================================================
function verificarVencedor(tabuleiro: Celula[]): { vencedor: Jogador; combinacao: number[] } | null {
  for (const combinacao of COMBINACOES) {
    const [a, b, c] = combinacao
    if (tabuleiro[a] && tabuleiro[a] === tabuleiro[b] && tabuleiro[a] === tabuleiro[c]) {
      return { vencedor: tabuleiro[a] as Jogador, combinacao }
    }
  }
  return null
}

// ============================================================
// Construtores de sequência de log para cada tipo de ação
// ============================================================
function construirLogsJogada(
  tabuleiro: Celula[],
  indice: number,
  jogador: Jogador,
  jogadaNumero: number,
  efeitos: {
    aplicarJogada: () => void
    trocarJogador: () => void
    definirVencedor: (v: Jogador, combo: number[]) => void
    definirEmpate: () => void
  }
): LogLine[] {
  const linha = Math.floor(indice / 3)
  const coluna = indice % 3
  const proximoJogador: Jogador = jogador === 'X' ? 'O' : 'X'

  const logs: LogLine[] = [
    comentario(`=== Jogada #${jogadaNumero} — vez do jogador ${jogador} ===`),
    chamadaConsole('clicarCelula', `(linha=${linha}, coluna=${coluna})`),
    comentario('Verifica se o jogo já terminou'),
    line(
      kw('if '), punct('('), vr('vencedor'), op(' !== '), str('null'), punct(') '), punct('{'),
      kw(' return'), punct('; '), punct('}')
    ),
    comentario('Verifica se a célula está livre'),
    line(
      kw('if '), punct('('), vr('tabuleiro'), punct('['), num(linha), punct(']['), num(coluna), punct(']'),
      op(' !== '), kw('null'), punct(') '), punct('{'),
      kw(' return'), punct('; '), punct('}')
    ),
    comentario('Marca a célula com o símbolo do jogador atual'),
    lineWithEffect(
      efeitos.aplicarJogada,
      vr('tabuleiro'), punct('['), num(linha), punct(']['), num(coluna), punct(']'),
      op(' = '), str(`"${jogador}"`), punct(';'),
      cm(`  // celula marcada`),
    ),
    comentario('Incrementa o contador de jogadas'),
    line(vr('jogadas'), op('++'), punct(';'), cm(`  // agora vale ${jogadaNumero}`)),
    comentario('Passa a vez para o próximo jogador'),
    lineWithEffect(
      efeitos.trocarJogador,
      vr('jogadorAtual'), op(' = '), str(`"${proximoJogador}"`), punct(';'),
    ),
    chamadaConsole('verificarVencedor', '()'),
    comentario('Percorre as 8 combinações vencedoras (3 linhas, 3 colunas, 2 diagonais)'),
    line(
      kw('for '), punct('('), kw('const '), vr('combo'), op(' of '), vr('COMBINACOES'), punct(') '), punct('{'),
      cm(' verificar combo...'), punct(' }')
    ),
  ]

  // Simula o resultado da verificação usando o estado futuro do tabuleiro
  const novoTabuleiro = [...tabuleiro]
  novoTabuleiro[indice] = jogador
  const resultado = verificarVencedor(novoTabuleiro)

  if (resultado) {
    logs.push(
      comentario(`COMBINAÇÃO VENCEDORA ENCONTRADA: [${resultado.combinacao.join(', ')}]`),
      lineWithEffect(
        () => efeitos.definirVencedor(resultado.vencedor, resultado.combinacao),
        vr('vencedor'), op(' = '), str(`"${resultado.vencedor}"`), punct(';'),
        cm('  // fim de jogo!'),
      ),
      chamadaConsole('destacarCelulas', `(${resultado.combinacao.join(', ')})`),
      comentario(`>>> Jogador ${resultado.vencedor} venceu a partida! <<<`),
    )
  } else if (novoTabuleiro.every(c => c !== null)) {
    logs.push(
      comentario('Nenhuma combinação vencedora — verifica empate'),
      chamadaConsole('verificarEmpate', '()'),
      comentario('Todas as 9 células preenchidas sem vencedor'),
      lineWithEffect(
        efeitos.definirEmpate,
        vr('vencedor'), op(' = '), str('"EMPATE"'), punct(';'),
        cm('  // fim de jogo!'),
      ),
      comentario('>>> Empate! Nenhum vencedor. <<<'),
    )
  } else {
    const restantes = 9 - jogadaNumero
    logs.push(
      comentario('Nenhuma combinação completa — sem vencedor até agora'),
      chamadaConsole('verificarEmpate', '()'),
      comentario(`Ainda há ${restantes} célula(s) livre(s) — jogo continua`),
    )
  }

  return logs
}

function construirLogsReinicio(): LogLine[] {
  const nulls: Token[] = []
  for (let i = 0; i < 9; i++) {
    nulls.push(kw('null'))
    if (i < 8) nulls.push(punct(', '))
  }
  return [
    comentario('=== Reiniciando o jogo ==='),
    line(kw('function '), fn('reiniciarJogo'), punct('() {')),
    line(vr('  tabuleiro'), op(' = '), punct('['), ...nulls, punct('];')),
    line(vr('  jogadorAtual'), op(' = '), str('"X"'), punct(';')),
    line(vr('  vencedor'), op(' = '), kw('null'), punct(';')),
    line(vr('  jogadas'), op(' = '), num(0), punct(';')),
    line(vr('  combinacaoVencedora'), op(' = '), kw('null'), punct(';')),
    line(punct('}')),
    chamadaConsole('reiniciarJogo', '()'),
    comentario('Estado resetado — pronto para nova partida'),
  ]
}

function construirLogsIniciais(): LogLine[] {
  return [
    comentario('=== Inicialização do jogo da velha ==='),
    line(kw('const '), vr('COMBINACOES'), op(' = '), punct('['),
         cm(' 8 combinações vencedoras'), punct(']')),
    line(kw('let '),   vr('tabuleiro'),         op(' = '), fn('Array'), punct('('), num(9), punct(').'), fn('fill'), punct('('), kw('null'), punct(');')),
    line(kw('let '),   vr('jogadorAtual'),      op(' = '), str('"X"'),   punct(';')),
    line(kw('let '),   vr('vencedor'),          op(' = '), kw('null'),   punct(';')),
    line(kw('let '),   vr('jogadas'),           op(' = '), num(0),       punct(';')),
    comentario('Tabuleiro pronto. Clique em uma célula para começar!'),
  ]
}

// ============================================================
// Componente principal
// ============================================================
export default function Home() {
  const [tabuleiro, setTabuleiro] = useState<Celula[]>(Array(9).fill(null))
  const [jogadorAtual, setJogadorAtual] = useState<Jogador>('X')
  const [vencedor, setVencedor] = useState<Resultado>(null)
  const [combinacaoVencedora, setCombinacaoVencedora] = useState<number[] | null>(null)
  const [jogadas, setJogadas] = useState(0)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [placar, setPlacar] = useState({ X: 0, O: 0, empates: 0 })
  const [destaqueRecente, setDestaqueRecente] = useState<number | null>(null)

  // Fila de logs para "datilografar" linha por linha
  const filaRef = useRef<LogLine[]>([])
  const processandoRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const logContainerRef = useRef<HTMLDivElement>(null)

  // Inicializa o log ao montar
  useEffect(() => {
    enfileirarLogs(construirLogsIniciais())
  }, [])

  // Processa a fila de logs com pequeno atraso entre cada linha
  const enfileirarLogs = useCallback((novas: LogLine[]) => {
    filaRef.current = filaRef.current.concat(novas)

    // Se já há um tick agendado, ele continuará processando a fila
    if (timerRef.current) return

    const tick = () => {
      if (filaRef.current.length === 0) {
        timerRef.current = null
        processandoRef.current = false
        return
      }

      const proximo = filaRef.current[0]
      filaRef.current = filaRef.current.slice(1)
      processandoRef.current = true

      setLogs(prev => [...prev, proximo])
      setDestaqueRecente(proximo.id)
      if (proximo.effect) proximo.effect()

      const atraso = proximo.segments.length > 4 ? 110 : 70
      timerRef.current = setTimeout(tick, atraso)
    }

    timerRef.current = setTimeout(tick, 0)
  }, [])

  // Limpa o timer ao desmontar
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  // Auto-scroll para o final quando novos logs chegam
  useEffect(() => {
    const el = logContainerRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [logs])

  // ============================================================
  // Handler de clique numa célula
  // ============================================================
  const handleClickCelula = (indice: number) => {
    if (vencedor !== null) return
    if (tabuleiro[indice] !== null) return
    if (processandoRef.current && filaRef.current.length > 2) return // evita spam

    const jogador = jogadorAtual
    const jogadaNumero = jogadas + 1

    const novasLinhas = construirLogsJogada(
      tabuleiro,
      indice,
      jogador,
      jogadaNumero,
      {
        aplicarJogada: () => {
          setTabuleiro(prev => {
            const next = [...prev]
            next[indice] = jogador
            return next
          })
          setJogadas(n => n + 1)
        },
        trocarJogador: () => setJogadorAtual(jogador === 'X' ? 'O' : 'X'),
        definirVencedor: (v, combo) => {
          setVencedor(v)
          setCombinacaoVencedora(combo)
          setPlacar(p => ({ ...p, [v]: (p as any)[v] + 1 }))
        },
        definirEmpate: () => {
          setVencedor('EMPATE')
          setPlacar(p => ({ ...p, empates: p.empates + 1 }))
        },
      }
    )
    enfileirarLogs(novasLinhas)
  }

  // ============================================================
  // Reiniciar o jogo
  // ============================================================
  const handleReiniciar = () => {
    setTabuleiro(Array(9).fill(null))
    setJogadorAtual('X')
    setVencedor(null)
    setCombinacaoVencedora(null)
    setJogadas(0)
    enfileirarLogs(construirLogsReinicio())
  }

  // ============================================================
  // Render
  // ============================================================
  const statusTexto = vencedor === null
    ? `Vez do jogador: ${jogadorAtual}`
    : vencedor === 'EMPATE'
      ? 'Empate! Jogo encerrado.'
      : `Jogador ${vencedor} venceu!`

  const statusCor = vencedor === null
    ? jogadorAtual === 'X' ? 'text-cyan-400' : 'text-amber-400'
    : vencedor === 'EMPATE' ? 'text-zinc-300' : vencedor === 'X' ? 'text-cyan-400' : 'text-amber-400'

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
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
                Jogo da Velha <span className="text-zinc-500 font-normal">— Lógica de Programação</span>
              </h1>
              <p className="text-xs text-zinc-500 hidden sm:block">
                Veja em tempo real os comandos e a lógica sendo executados a cada jogada
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="hidden md:flex border-zinc-700 text-zinc-400 bg-zinc-900/50">
              <Code2 className="w-3 h-3 mr-1" />
              jogo_da_velha.js
            </Badge>
            <Button
              onClick={handleReiniciar}
              variant="outline"
              size="sm"
              className="border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white"
            >
              <RotateCcw className="w-4 h-4 mr-1.5" />
              Reiniciar
            </Button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 h-full">

          {/* ============ Coluna esquerda: Jogo ============ */}
          <section className="lg:col-span-2 flex flex-col gap-4">
            {/* Placar */}
            <div className="grid grid-cols-3 gap-2">
              <PlacarCard
                icone={<span className="text-cyan-400 font-bold text-lg">X</span>}
                rotulo="Vitórias"
                valor={placar.X}
                cor="cyan"
              />
              <PlacarCard
                icone={<Hash className="w-4 h-4 text-zinc-400" />}
                rotulo="Empates"
                valor={placar.empates}
                cor="zinc"
              />
              <PlacarCard
                icone={<span className="text-amber-400 font-bold text-lg">O</span>}
                rotulo="Vitórias"
                valor={placar.O}
                cor="amber"
              />
            </div>

            {/* Status */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {vencedor === null ? (
                  <User className={`w-4 h-4 ${statusCor}`} />
                ) : vencedor === 'EMPATE' ? (
                  <Hash className={`w-4 h-4 ${statusCor}`} />
                ) : (
                  <Trophy className={`w-4 h-4 ${statusCor}`} />
                )}
                <span className="text-sm font-medium text-zinc-300">Status:</span>
                <span className={`text-sm font-bold ${statusCor}`}>{statusTexto}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Zap className="w-3 h-3" />
                <span>{jogadas}/9 jogadas</span>
              </div>
            </div>

            {/* Tabuleiro */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6 flex items-center justify-center">
              <div className="grid grid-cols-3 gap-2 sm:gap-3 aspect-square w-full max-w-[360px]">
                {tabuleiro.map((celula, i) => {
                  const linha = Math.floor(i / 3)
                  const coluna = i % 3
                  const ehVencedora = combinacaoVencedora?.includes(i) ?? false
                  const desabilitada = vencedor !== null || celula !== null
                  return (
                    <button
                      key={i}
                      onClick={() => handleClickCelula(i)}
                      disabled={desabilitada}
                      aria-label={`Célula linha ${linha}, coluna ${coluna}${celula ? `, marcada com ${celula}` : ', vazia'}`}
                      className={`
                        relative aspect-square rounded-lg border-2 transition-all
                        flex items-center justify-center
                        ${ehVencedora
                          ? 'border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                          : celula
                            ? 'border-zinc-700 bg-zinc-800/50'
                            : 'border-zinc-800 bg-zinc-800/30 hover:border-zinc-600 hover:bg-zinc-800/60 cursor-pointer'
                        }
                        ${desabilitada && !ehVencedora ? 'cursor-not-allowed' : ''}
                      `}
                    >
                      <AnimatePresence mode="wait">
                        {celula && (
                          <motion.span
                            key={celula + '-' + i}
                            initial={{ scale: 0, rotate: -45, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 280, damping: 18 }}
                            className={`text-5xl sm:text-6xl font-bold leading-none
                              ${celula === 'X' ? 'text-cyan-400' : 'text-amber-400'}
                              ${ehVencedora ? 'drop-shadow-[0_0_12px_currentColor]' : ''}
                            `}
                          >
                            {celula}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Legenda de cores */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-400">
              <div className="flex items-center gap-2 mb-2 text-zinc-500 font-medium">
                <Cpu className="w-3.5 h-3.5" />
                <span>Como o jogo funciona</span>
              </div>
              <p className="leading-relaxed">
                Cada clique dispara a função <code className="text-yellow-300 bg-zinc-800 px-1 rounded">clicarCelula()</code>,
                que valida a jogada, atualiza o tabuleiro e verifica vitória ou empate.
                Acompanhe a execução no terminal ao lado.
              </p>
            </div>
          </section>

          {/* ============ Coluna direita: Terminal ============ */}
          <section className="lg:col-span-3 flex flex-col min-h-[500px] lg:min-h-0 lg:h-[calc(100vh-180px)]">
            <div className="flex flex-col flex-1 rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden shadow-2xl">
              {/* Barra de título do terminal */}
              <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-900 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-red-500/80" />
                    <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                    <div className="w-3 h-3 rounded-full bg-green-500/80" />
                  </div>
                  <div className="ml-3 flex items-center gap-2 text-xs text-zinc-500">
                    <Terminal className="w-3.5 h-3.5" />
                    <span className="font-mono">jogo_da_velha.js — console</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-600 font-mono">
                  <span className="hidden sm:inline">node v20.10.0</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                    {logs.length} linhas
                  </span>
                </div>
              </div>

              {/* Conteúdo do terminal */}
              <div
                ref={logContainerRef}
                className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 font-mono text-[12.5px] sm:text-[13px] leading-relaxed terminal-scroll"
              >
                {logs.map((logLine, idx) => (
                  <div
                    key={logLine.id}
                    className={`
                      flex gap-3 px-2 py-0.5 rounded-sm transition-colors duration-500
                      ${destaqueRecente === logLine.id ? 'bg-zinc-800/60' : 'bg-transparent'}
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

                {/* Cursor piscando */}
                <div className="flex gap-3 px-2 py-0.5">
                  <span className="select-none text-zinc-700 w-8 text-right flex-shrink-0">{logs.length + 1}</span>
                  <span className="flex items-center">
                    <span className="text-emerald-300">{'>'} </span>
                    <span className="inline-block w-2 h-4 bg-emerald-400 ml-1 animate-blink" />
                  </span>
                </div>
              </div>

              {/* Barra inferior */}
              <div className="px-4 py-2 border-t border-zinc-800 bg-zinc-900/80 flex items-center justify-between text-[11px] text-zinc-500 font-mono">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    execução em tempo real
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline">UTF-8</span>
                  <span>Javascript</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer fixo no rodapé */}
      <footer className="mt-auto border-t border-zinc-800 bg-zinc-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 text-center text-xs text-zinc-600">
          Aprenda lógica de programação observando o código rodando — cada jogada é uma chamada de função.
        </div>
      </footer>
    </div>
  )
}

// ============================================================
// Subcomponente: card de placar
// ============================================================
function PlacarCard({
  icone,
  rotulo,
  valor,
  cor,
}: {
  icone: React.ReactNode
  rotulo: string
  valor: number
  cor: 'cyan' | 'amber' | 'zinc'
}) {
  const corMap = {
    cyan: 'border-cyan-500/30 bg-cyan-500/5',
    amber: 'border-amber-500/30 bg-amber-500/5',
    zinc: 'border-zinc-700 bg-zinc-800/30',
  }
  const textoMap = {
    cyan: 'text-cyan-400',
    amber: 'text-amber-400',
    zinc: 'text-zinc-300',
  }
  return (
    <div className={`rounded-lg border ${corMap[cor]} px-3 py-2 flex flex-col items-center justify-center`}>
      <div className="flex items-center gap-1.5 mb-0.5">
        {icone}
        <span className="text-[10px] uppercase tracking-wide text-zinc-500 font-medium">{rotulo}</span>
      </div>
      <span className={`text-2xl font-bold ${textoMap[cor]}`}>{valor}</span>
    </div>
  )
}

