/**
 * Every Modo Aprender string the child or the adult can read.
 * Code stays in English; tweak the Portuguese here.
 */

export const STICKERS = {
  bumbo: { id: "sticker-bumbo", name: "Bumbo dourado", line: "Você ganhou o adesivo do bumbo dourado!" },
  caixa: { id: "sticker-caixa", name: "Caixa sorridente", line: "A caixa sorriu para você. Novo adesivo!" },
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
} as const;

export type StickerDef = (typeof STICKERS)[keyof typeof STICKERS];

export const COPY = {
  artist: "Modo Aprender",
  players: {
    starter: ["Liz", "André"],
  },
  units: {
    u1: {
      title: "Conhecendo o bumbo",
      description: "O pulso da música começa no bumbo. Depois a caixa entra para conversar.",
    },
    u2: {
      title: "O chimbal entra",
      description: "O chimbal marca as colcheias e nasce o primeiro groove de rock.",
    },
    u3: {
      title: "Viradas e crash",
      description: "Uma virada curta nos toms e um crash bem no tempo 1.",
    },
  },
  lessons: {
    "u1-bumbo": {
      title: "Conhecendo o bumbo",
      description: "Semínimas no bumbo, bem devagar. Um toque em cada tempo.",
    },
    "u1-caixa": {
      title: "Olá caixa",
      description: "A caixa fala nos tempos 2 e 4. O metrônomo marca o pulso.",
    },
    "u1-juntos": {
      title: "Bumbo e caixa juntos",
      description: "Bumbo no 1 e no 3, caixa no 2 e no 4. Os dois juntos já parecem música.",
    },
    "u2-chimbal": {
      title: "O chimbal entra",
      description: "Colcheias no chimbal: mais forte no tempo e mais leve no meio.",
    },
    "u3-virada": {
      title: "Viradinha nos toms",
      description: "Dois compassos de base, uma virada nos toms e a base volta.",
    },
    "u2-rock": {
      title: "Meu primeiro groove de rock",
      description: "Chimbal em colcheias, bumbo no 1 e no 3, caixa no 2 e no 4.",
    },
    "u3-crash": {
      title: "Crash no tempo 1",
      description: "O crash junto com o bumbo no tempo 1. A caixa responde no 2 e no 4.",
    },
  },
  judgment: {
    perfect: "Perfeito",
    good: "Bom",
    miss: "Erro",
  },
  stars: {
    empty: "Ainda não escutei as batidas. Toca junto comigo.",
    0: "Quase! Vamos de novo, bem devagar. Você consegue.",
    1: "Bom começo! Uma estrela para a sua bateria.",
    2: "Mandou bem! Duas estrelas. Está soando como música.",
    3: "Três estrelas! Ficou lindíssimo.",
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
    listen: "Escuta comigo",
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
