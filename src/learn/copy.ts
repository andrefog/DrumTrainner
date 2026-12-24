/**
 * Every Modo Aprender string the child or the adult can read.
 * Code stays in English; tweak the Portuguese here.
 */

export const STICKERS = {
  bumbo: { id: "sticker-bumbo", name: "Bumbo dourado", line: "Você ganhou o adesivo do bumbo dourado!" },
  caixa: { id: "sticker-caixa", name: "Caixa sorridente", line: "A caixa sorriu para você. Novo adesivo!" },
  colcheias: { id: "sticker-colcheias", name: "Colcheias da caixa", line: "Colcheias na caixa. Novo adesivo!" },
  pausas: { id: "sticker-pausas", name: "Pausa esperta", line: "Você respeitou a pausa. Adesivo novo!" },
  acentos: { id: "sticker-acentos", name: "Acento forte", line: "O acento ficou forte. Olha o adesivo!" },
  juntos: { id: "sticker-juntos", name: "Dupla bumbo e caixa", line: "Bumbo e caixa viraram uma dupla. Olha o adesivo!" },
  chimbal: { id: "sticker-chimbal", name: "Chimbal brilhante", line: "O chimbal brilhou. Adesivo novo na coleção!" },
  rock: { id: "sticker-rock", name: "Banda de rock", line: "Sua banda de rock ganhou um adesivo!" },
  toms: { id: "sticker-toms", name: "Virada colorida", line: "Que virada! O adesivo dos toms é seu." },
  crash: { id: "sticker-crash", name: "Crash de festa", line: "O crash estourou em festa. Novo adesivo!" },
  threeStars: { id: "sticker-tres-estrelas", name: "Três estrelas", line: "Três estrelas! O adesivo de ouro é seu." },
  streak3: { id: "sticker-tres-dias", name: "Três dias seguidos", line: "Três dias seguidos. O calendário ganhou um adesivo!" },
  streak7: { id: "sticker-semana", name: "Semana inteira", line: "Uma semana inteira. Que adesivo lindo!" },
  unitHats: { id: "sticker-unidade-chimbal", name: "Porta do chimbal", line: "Nova unidade aberta: o chimbal está te esperando." },
  unitFills: { id: "sticker-unidade-viradas", name: "Porta das viradas", line: "Nova unidade aberta: hora das viradas e do crash." },
  unitSixteenths: { id: "sticker-unidade-16", name: "Porta das semicolcheias", line: "Nova unidade aberta: as semicolcheias chegaram." },
  unitDynamics: { id: "sticker-unidade-dinamica", name: "Porta da dinâmica", line: "Nova unidade aberta: chimbal vivo e dinâmica." },
  unitStyles: { id: "sticker-unidade-estilos", name: "Porta dos estilos", line: "Nova unidade aberta: grooves de vários estilos." },
  unitRudiments: { id: "sticker-unidade-rudimentos", name: "Porta dos rudimentos", line: "Nova unidade aberta: rudimentos no kit." },
  unitIndependence: { id: "sticker-unidade-independencia", name: "Porta da independência", line: "Nova unidade aberta: coordenação avançada." },
  unitAdvanced: { id: "sticker-unidade-avancado", name: "Porta do avançado", line: "Nova unidade aberta: ímpares, linear e velocidade." },
} as const;

export type StickerDef = (typeof STICKERS)[keyof typeof STICKERS];

const STICKER_BY_ID = new Map<string, StickerDef>(Object.values(STICKERS).map((sticker) => [sticker.id, sticker]));

export function stickerById(id: string): StickerDef | null {
  return STICKER_BY_ID.get(id) ?? null;
}

export const COPY = {
  artist: "Modo Aprender",
  players: {
    starter: ["Liz", "André"],
  },
  units: {
    c1: {
      title: "A caixa marca o tempo",
      description: "Só a caixa, no pulso. Depois vêm padrões novos.",
    },
    c2: {
      title: "Caixa e bumbo",
      description: "O bumbo entra e conversa com a caixa.",
    },
    c3: {
      title: "O chimbal entra",
      description: "O chimbal marca as colcheias e nasce o primeiro groove.",
    },
    c4: {
      title: "Viradas e crash",
      description: "Uma virada curta nos toms e um crash bem no tempo 1.",
    },
  },
  lessons: {
    "c1-pulso": {
      title: "Sequência de caixa",
      description: "Um toque da caixa em cada tempo. Segura o pulso.",
    },
    "c1-colcheias": {
      title: "Colcheias na caixa",
      description: "Dois toques da caixa em cada tempo.",
    },
    "c1-pausas": {
      title: "Caixa e pausa",
      description: "Toca, descansa, toca, descansa.",
    },
    "c1-acentos": {
      title: "Acentos na caixa",
      description: "Forte no 2 e no 4. Macio no 1 e no 3.",
    },
    "c2-dupla": {
      title: "Caixa e bumbo",
      description: "Bumbo no 1 e no 3. Caixa no 2 e no 4.",
    },
    "c3-chimbal": {
      title: "O chimbal entra",
      description: "Colcheias no chimbal: mais forte no tempo e mais leve no meio.",
    },
    "c3-groove": {
      title: "Meu primeiro groove de rock",
      description: "Chimbal em colcheias, bumbo no 1 e no 3, caixa no 2 e no 4.",
    },
    "c4-virada": {
      title: "Viradinha nos toms",
      description: "Dois compassos de base, uma virada nos toms e a base volta.",
    },
    "c4-crash": {
      title: "Crash no tempo 1",
      description: "O crash junto com o bumbo no tempo 1. A caixa responde no 2 e no 4.",
    },
  },
  judgment: {
    perfect: "Perfeito",
    good: "Bom",
    poor: "Ruim",
    miss: "Errou",
  },
  stars: {
    empty: "Ainda não escutei as batidas. Toca junto comigo.",
    0: "Quase! Vamos de novo, bem devagar. Você consegue.",
    1: "Bom começo! Uma estrela para a sua bateria.",
    2: "Mandou bem! Duas estrelas. Está soando como música.",
    3: "Três estrelas! Ficou lindíssimo.",
    platinum: "Platina! Você acertou tudinho sem errar nenhuma.",
  },
  tempo: {
    raise: (bpm: number) => `Mandou bem! Agora um pouquinho mais rápido: ${bpm}.`,
    lower: (bpm: number) => `Sem pressa. Voltamos para ${bpm}, bem confortável.`,
    hold: (bpm: number) => `Seguimos no ${bpm}. Você está indo bem.`,
    retry: (bpm: number) => `Quase! Vamos repetir no ${bpm}.`,
    arrive: (bpm: number) => `Você chegou no tempo da lição: ${bpm}!`,
    floor: (bpm: number) => `Este já é o tempo mais calmo (${bpm}). Vamos juntos.`,
  },
  call: {
    idle: "Pronta para começar?",
    listen: "Ouça!",
    yourTurn: "Sua vez!",
    result: "Olha só",
  },
  session: {
    suggest: (minutes: string) => `Sessão de ${minutes} minutos. Quando cansar, a gente para.`,
    wrapUp: "Está quase na hora de parar. Mais uma e depois um descansinho.",
    done: "Hora de descansar. Você praticou muito bem hoje!",
  },
  rewards: {
    lesson: (title: string) => `Lição pronta: ${title}.`,
    three: (title: string) => `Três estrelas em ${title}!`,
    unit: (title: string) => `Unidade nova: ${title}.`,
    streak3: "Três dias seguidos de bateria. Que legal!",
    streak7: "Uma semana inteira praticando. Você é demais!",
    mascot: {
      lesson: "O mascote bate palminhas.",
      three: "O mascote dá um pulo de alegria.",
      unit: "O mascote abre a cortina da próxima unidade.",
      streak: "O mascote marca o dia no calendário.",
    },
  },
  errors: {
    "empty-name": "Escreva um nome para o perfil.",
    "long-name": "O nome pode ter no máximo 24 letras.",
    "missing-player": "Não encontrei esse perfil.",
    "no-player": "Escolha quem vai tocar.",
    "unknown-lesson": "Não encontrei essa lição.",
  },
  pro: {
    accuracy: (accuracy: number) => `${accuracy}% de acerto`,
  },
  song: {
    learnThis: "Aprender esta música",
    empty: "Esse chart não tem notas de bateria.",
    locked: "Ainda fechada",
    practice: "Praticar",
  },
  trail: {
    entry: "Aprender",
    hello: (name: string) => (name ? `Oi, ${name}!` : "Oi!"),
    pick: "Escolhe uma conquista!",
    path: "Trilha",
    pegada: "Pegada de Música",
    allLessons: "Todas",
    pegadasOnly: "Pegadas",
    medals: "Medalhas",
    stickers: "Adesivos",
    play: "Tocar",
    again: "De novo",
    rest: "Descansar",
    back: "Voltar",
    party: "Eba!",
    close: "Fechar",
    locked: "Fechada",
    earned: "Conquistada",
    emptyAlbum: "Seus adesivos vão aparecer aqui.",
    days: (days: number) => (days === 1 ? "1 dia" : `${days} dias`),
  },
  debug: {
    title: "Modo Aprender",
    close: "Fechar",
    openLessons: (count: number) => (count === 1 ? "1 lição aberta" : `${count} lições abertas`),
    streak: (days: number) => (days === 1 ? "1 dia seguido" : `${days} dias seguidos`),
    stars: (stars: number) => {
      if (stars === 1) return "1 estrela";
      return `${stars} estrelas`;
    },
  },
} as const;
