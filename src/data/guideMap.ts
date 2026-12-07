export const EXITS = ['北口', '南口'] as const
export type Exit = (typeof EXITS)[number]

export type GuidePlace = { id: string; name: string; exit: Exit; hint: string }
export type GuideAnswer = { id: string; text: string }
export type GuideQuestion = {
  id: string
  text: string
  answers: readonly GuideAnswer[]
  correctId: string
  /** 乗り換えの質問が指す場所（GUIDE_PLACES の id）。 */
  placeId?: string
}

export const GUIDE_PLACES: readonly GuidePlace[] = [
  { id: 'city-hall', name: '市役所', exit: '北口', hint: '大通りを渡ってすぐ' },
  { id: 'library', name: '図書館', exit: '北口', hint: '緑の屋根の建物' },
  { id: 'shopping', name: '商店街', exit: '北口', hint: 'アーケードが目印' },
  { id: 'university', name: '大学', exit: '北口', hint: '坂道を上った先' },
  { id: 'taxi', name: 'タクシー乗り場', exit: '北口', hint: 'ロータリーの左側' },
  { id: 'hospital', name: '市民病院', exit: '南口', hint: '白い大きな建物' },
  { id: 'park', name: '市民公園', exit: '南口', hint: '噴水のある広場の奥' },
  { id: 'post', name: '郵便局', exit: '南口', hint: '赤いポストが目印' },
  { id: 'gym', name: '総合体育館', exit: '南口', hint: '川沿いの丸い屋根' },
  { id: 'bus', name: 'バスターミナル', exit: '南口', hint: '出口を出て右' },
]

const exitQuestion = (p: GuidePlace): GuideQuestion => ({
  id: `exit-${p.id}`,
  text: `${p.name}はどっちの出口？`,
  answers: [
    { id: 'north', text: '北口' },
    { id: 'south', text: '南口' },
  ],
  correctId: p.exit === '北口' ? 'north' : 'south',
  placeId: p.id,
})

const TRANSFER_QUESTIONS: readonly GuideQuestion[] = [
  {
    id: 'transfer-bus',
    text: 'バスターミナルはどこ？',
    answers: [
      { id: 'a', text: '北口を出て左' },
      { id: 'b', text: '南口を出て右' },
      { id: 'c', text: '南口を出て左' },
    ],
    correctId: 'b',
    placeId: 'bus',
  },
  {
    id: 'transfer-taxi',
    text: 'タクシーに乗りたいんですが',
    answers: [
      { id: 'a', text: '南口の階段を下りて右' },
      { id: 'b', text: '北口を出てロータリーへ' },
      { id: 'c', text: 'ホームの端にあります' },
    ],
    correctId: 'b',
    placeId: 'taxi',
  },
  {
    id: 'transfer-hospital',
    text: '市民病院へ行くバスは？',
    answers: [
      { id: 'a', text: '北口のタクシー乗り場から' },
      { id: 'b', text: '北口を出て大通りを渡る' },
      { id: 'c', text: '南口のバスターミナルから' },
    ],
    correctId: 'c',
    placeId: 'hospital',
  },
]

/** 毎日同じ内容。 */
export const GUIDE_QUESTIONS: readonly GuideQuestion[] = [...GUIDE_PLACES.map(exitQuestion), ...TRANSFER_QUESTIONS]
