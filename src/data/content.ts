export type GameId = 'snowball' | 'sled' | 'quiz';

export interface GameMeta {
  id: GameId;
  name: string;
  en: string;
  tag: string;
  desc: string;
  mode: string;
  gradient: string;
  glow: string;
  icon: 'snowball' | 'sled' | 'quiz';
}

export const GAMES: GameMeta[] = [
  {
    id: 'snowball',
    name: '雪球大作战',
    en: 'SNOWBALL SHOWDOWN',
    tag: '实时对战',
    desc: '摇杆走位、瞄准丢雪球，把 TA 的 5 颗爱心全部打掉！还会掉落爱心和巨型雪球。',
    mode: '1 v 1 · 约 1 分钟',
    gradient: 'linear-gradient(135deg, #2b6fd6 0%, #6fc3ff 55%, #c9ecff 100%)',
    glow: 'rgba(111, 195, 255, 0.55)',
    icon: 'snowball',
  },
  {
    id: 'sled',
    name: '雪橇冲刺',
    en: 'SLED RUSH',
    tag: '实时竞速',
    desc: '三条雪道一路冲下山：左右换道躲开松树和雪人，顺路收礼物，先冲过终点线的人赢。',
    mode: '1 v 1 · 约 45 秒',
    gradient: 'linear-gradient(135deg, #c2333c 0%, #ff6b5e 55%, #ffc46b 100%)',
    glow: 'rgba(255, 107, 94, 0.55)',
    icon: 'sled',
  },
  {
    id: 'quiz',
    name: '心有灵犀',
    en: 'HOW WELL DO WE KNOW EACH OTHER',
    tag: '默契考验',
    desc: '10 道关于喜好和圣诞的小问题，同时作答、同时揭晓——答案一样就加 1 分默契值。',
    mode: '同时作答 · 约 2 分钟',
    gradient: 'linear-gradient(135deg, #13976b 0%, #27d18b 55%, #ffe08a 100%)',
    glow: 'rgba(39, 209, 139, 0.55)',
    icon: 'quiz',
  },
];

export const GAME_MAP: Record<GameId, GameMeta> = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<GameId, GameMeta>;

export const AVATARS = ['🦌', '🎅', '⛄', '🍬', '🔔', '🧦', '🎁', '⭐'];

export const FUN_NAMES = ['姜饼人', '热可可', '小驯鹿', '棉花糖', '雪媚娘', '松果儿', '糖霜饼', '小铃铛', '肉桂卷', '雪顶乐'];

export interface QuizQuestion {
  q: string;
  options: [string, string, string, string];
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  { q: '平安夜最想怎么过？', options: ['窝在沙发看电影', '逛圣诞集市', '去吃顿好的', '在家煮火锅'] },
  { q: '如果只能选一样圣诞礼物，你更想要？', options: ['实用的', '有心意的', '亲手做的', '惊喜盲盒'] },
  { q: '下雪天最想做的事？', options: ['打雪仗', '堆雪人', '牵手散步', '躲被窝里'] },
  { q: '闹别扭之后，你希望怎么和好？', options: ['马上说开', '先冷静再聊', '抱一下就好', '拿好吃的哄我'] },
  { q: '圣诞大餐里你最不能少的是？', options: ['烤鸡', '火锅', '饺子', '甜品蛋糕'] },
  { q: '约会迟到十分钟，你更可能是？', options: ['早就到了在等', '踩点到', '小迟到一下', '迟到还嘴硬'] },
  { q: '如果圣诞老人送你一个超能力？', options: ['瞬间移动', '读心术', '时间暂停', '狂吃不胖'] },
  { q: '两个人窝在家里，你最想一起做什么？', options: ['打游戏', '看剧吐槽', '一起做饭', '什么都不做靠在一起'] },
  { q: '你更喜欢哪种拍照方式？', options: ['他拍我', '自拍合照', '互拍丑照', '不拍，记在心里'] },
  { q: '收到手写的卡片，你会？', options: ['反复看好几遍', '拍照发朋友圈', '小心收起来', '嘴上嫌肉麻心里美滋滋'] },
  { q: '一起旅行，你更像是？', options: ['做攻略的那个', '跟着走就好的那个', '负责拍照的那个', '负责找吃的那个'] },
  { q: '冬天睡觉前最想做的事？', options: ['泡脚', '喝热牛奶', '刷手机', '抱着你聊天'] },
  { q: '心情不好的时候，最有效的安慰是？', options: ['静静听我说', '带我去吃好吃的', '抱抱我', '逗我笑'] },
  { q: '你觉得圣诞树顶上应该放？', options: ['星星', '雪花', '小天使', '我们俩的合照'] },
  { q: '最想收到的礼物类型？', options: ['亲手做的东西', '一直想要的', '一起去做一件事', '惊喜安排'] },
  { q: '跨年夜最想和谁一起倒数？', options: ['当然是你', '朋友一起热闹', '家人在身边', '谁都不见就我们俩'] },
];

export interface QuizVerdict {
  min: number;
  title: string;
  en: string;
  desc: string;
}

export const QUIZ_VERDICTS: QuizVerdict[] = [
  { min: 10, title: '天生一对', en: 'SOULMATES', desc: '十题全中！你们上辈子大概是同一根圣诞拐杖糖。' },
  { min: 8, title: '心有灵犀', en: 'MIND READERS', desc: '不用开口就知道对方在想什么，这份默契请继续保持。' },
  { min: 6, title: '默契升温', en: 'WARMING UP', desc: '大方向完全一致，剩下的就靠这一顿圣诞大餐慢慢聊。' },
  { min: 4, title: '互补型情侣', en: 'PERFECTLY DIFFERENT', desc: '你有你的口味，我有我的偏爱，凑在一起才热闹。' },
  { min: 0, title: '反差萌组合', en: 'OPPOSITES ATTRACT', desc: '几乎没有一题一样——但越不一样，越有聊不完的话题。' },
];
