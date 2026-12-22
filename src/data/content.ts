export type GameId = 'snowball' | 'sled' | 'whack' | 'draw' | 'quiz' | 'knowme' | 'connect' | 'memory';

export type GameIconKey = 'snowball' | 'sled' | 'whack' | 'draw' | 'quiz' | 'knowme' | 'connect' | 'memory';

export interface GameMeta {
  id: GameId;
  name: string;
  en: string;
  tag: string;
  desc: string;
  mode: string;
  gradient: string;
  glow: string;
  icon: GameIconKey;
  chip: string;
}

export const GAMES: GameMeta[] = [
  {
    id: 'snowball',
    name: '雪球大作战',
    en: 'SNOWBALL SHOWDOWN',
    tag: '实时对战',
    desc: '摇杆走位、瞄准丢雪球，打掉 TA 的 5 颗爱心！还会掉落爱心和巨型雪球。',
    mode: '1 v 1 · 约 1 分钟',
    gradient: 'linear-gradient(135deg, #2b6fd6 0%, #6fc3ff 55%, #c9ecff 100%)',
    glow: 'rgba(111, 195, 255, 0.55)',
    icon: 'snowball',
    chip: '❄',
  },
  {
    id: 'sled',
    name: '雪橇冲刺',
    en: 'SLED RUSH',
    tag: '实时竞速',
    desc: '三条雪道冲下山，左右换道躲开障碍、顺路收礼物，先冲线的人赢。',
    mode: '1 v 1 · 约 45 秒',
    gradient: 'linear-gradient(135deg, #c2333c 0%, #ff6b5e 55%, #ffc46b 100%)',
    glow: 'rgba(255, 107, 94, 0.55)',
    icon: 'sled',
    chip: '🛷',
  },
  {
    id: 'whack',
    name: '雪地打地鼠',
    en: 'SNOW WHACK',
    tag: '手速对决',
    desc: '雪洞里冒出小驯鹿，看准就敲！敲完全部 12 只，比 TA 更快就赢。',
    mode: '1 v 1 · 约 20 秒',
    gradient: 'linear-gradient(135deg, #b45309 0%, #ffb347 55%, #ffe08a 100%)',
    glow: 'rgba(255, 179, 71, 0.55)',
    icon: 'whack',
    chip: '🔨',
  },
  {
    id: 'draw',
    name: '你画我猜',
    en: 'DRAW & GUESS',
    tag: '你画我猜',
    desc: '轮流当小画家，从 3 个词里挑一个画出来，让 TA 打字猜，共 4 轮。',
    mode: '轮流作画 · 约 4 分钟',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #d946ef 55%, #ffd36b 100%)',
    glow: 'rgba(217, 70, 239, 0.55)',
    icon: 'draw',
    chip: '🎨',
  },
  {
    id: 'quiz',
    name: '心有灵犀',
    en: 'HOW WELL DO WE KNOW EACH OTHER',
    tag: '默契考验',
    desc: '10 道关于喜好和圣诞的小问题，同时作答，答案一样就加 1 分默契值。',
    mode: '同时作答 · 约 2 分钟',
    gradient: 'linear-gradient(135deg, #13976b 0%, #27d18b 55%, #ffe08a 100%)',
    glow: 'rgba(39, 209, 139, 0.55)',
    icon: 'quiz',
    chip: '💞',
  },
  {
    id: 'knowme',
    name: '你问我答',
    en: 'HOW WELL DO YOU KNOW ME',
    tag: '默契问答',
    desc: '轮流回答关于自己的问题，另一个人来猜 TA 会选哪个，看谁更懂谁。',
    mode: '轮流问答 · 约 2 分钟',
    gradient: 'linear-gradient(135deg, #4338ca 0%, #818cf8 55%, #c7d2fe 100%)',
    glow: 'rgba(129, 140, 248, 0.55)',
    icon: 'knowme',
    chip: '💬',
  },
  {
    id: 'connect',
    name: '雪夜四子棋',
    en: 'SNOW CONNECT',
    tag: '四子连珠',
    desc: '红绿礼盒轮流落进 7 列雪柜，横、竖、斜先连成 4 个同色礼盒的人赢。',
    mode: '1 v 1 · 约 3 分钟',
    gradient: 'linear-gradient(135deg, #b92b3b 0%, #ff6b5e 45%, #2bb383 100%)',
    glow: 'rgba(255, 107, 94, 0.55)',
    icon: 'connect',
    chip: '🎁',
  },
  {
    id: 'memory',
    name: '圣诞翻翻乐',
    en: 'SNOW MEMORY',
    tag: '记忆配对',
    desc: '16 张圣诞卡牌扣在雪桌上，轮流翻开两张找一样的，配得多的人赢。',
    mode: '1 v 1 · 约 3 分钟',
    gradient: 'linear-gradient(135deg, #0e7490 0%, #38bdf8 55%, #b6f3ff 100%)',
    glow: 'rgba(56, 189, 248, 0.55)',
    icon: 'memory',
    chip: '🃏',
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
  { q: '逛超市的时候，你更像？', options: ['列好清单直奔目标', '看到什么拿什么', '专门去试吃', '推着车跟着走'] },
  { q: '周末睡到自然醒之后，你最想？', options: ['继续赖床', '点个好吃的外卖', '出门晒太阳', '把房间收拾干净'] },
  { q: '收到一个丑萌丑萌的玩偶，你会？', options: ['超喜欢，摆床头', '拍照笑半天', '转手送给别人', '嘴上嫌弃其实留着'] },
  { q: '吵架之后，谁先忍不住找对方？', options: ['肯定是我', '大概率是 TA', '看情况', '谁都不肯先开口'] },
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
