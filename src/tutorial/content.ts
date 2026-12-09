/**
 * Lessons. To extend, append a chapter (or add blocks to one). Block syntax per line:
 *   "## text" heading · "- text" bullet · "> text" tip · "!! jianpu" playable example
 */
export interface Chapter {
  id: string;
  zh: { title: string; body: string };
  en: { title: string; body: string };
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'pitch',
    zh: {
      title: '1. 音高与简谱',
      body: `声音有高有低，这叫音高。右侧视图里越往上声音越高。
## 七个唱名
简谱用 1 2 3 4 5 6 7 记音，唱作 do re mi fa sol la si。
!! 1 2 3 4 5 6 7 1'
- 数字上面加点：高八度（本软件文本里写作 1'）
- 数字下面加点：低八度（写作 1,）
- 0 表示休止，也就是不出声
## 八度
1 和高音 1 听起来是“同一个音，只是更高”，它们相差一个八度。
## 半音和变化音
相邻琴键之间是半音。3 和 4、7 和高音 1 天生只差半音，其他相邻唱名差两个半音（全音）。♯ 升高半音，♭ 降低半音。
> 刚开始不用管升降号。打开底部“显示半音”才会看到它们。`,
    },
    en: {
      title: '1. Pitch and numbered notation',
      body: `Sounds can be high or low: that is pitch. Higher in the view means higher in sound.
## Seven names
Numbered notation writes notes as 1 2 3 4 5 6 7, sung do re mi fa sol la si.
!! 1 2 3 4 5 6 7 1'
- A dot above means an octave higher (typed 1')
- A dot below means an octave lower (typed 1,)
- 0 is a rest: silence
## Octaves
1 and high 1 sound like “the same note, higher”. They are an octave apart.
## Semitones and accidentals
Neighbouring piano keys are a semitone apart. 3–4 and 7–1 are naturally a semitone; other neighbours are a whole tone. ♯ raises by a semitone, ♭ lowers.
> Ignore accidentals at first. Tick “Chromatic” at the bottom to see them.`,
    },
  },
  {
    id: 'rhythm',
    zh: {
      title: '2. 时值：音有多长',
      body: `音持续多久叫时值。以四分音符为一拍时：
- 全音符：4 拍，写作 1 - - -
- 二分音符：2 拍，写作 1 -
- 四分音符：1 拍，写作 1
- 八分音符：半拍，数字下一条线（文本写 1_）
- 十六分音符：四分之一拍，两条线（1__）
- 附点：时值变成原来的 1.5 倍（1.）
!! 1 - - - | 1 - 1 - | 1 1 1 1 | 1_ 1_ 1_ 1_ 1_ 1_ 1_ 1_
> 在视图里：放大时间轴，格子变细，就能放半拍、四分之一拍；左右拖动音符改变长度。`,
    },
    en: {
      title: '2. Note lengths',
      body: `How long a note lasts is its value. With a quarter note per beat:
- Whole: 4 beats, written 1 - - -
- Half: 2 beats, written 1 -
- Quarter: 1 beat, written 1
- Eighth: half a beat, one underline (typed 1_)
- Sixteenth: a quarter beat, two underlines (1__)
- Dotted: 1.5 times as long (1.)
!! 1 - - - | 1 - 1 - | 1 1 1 1 | 1_ 1_ 1_ 1_ 1_ 1_ 1_ 1_
> In the view: zoom time in for finer cells; drag a note sideways to change its length.`,
    },
  },
  {
    id: 'meter',
    zh: {
      title: '3. 节拍与小节',
      body: `音乐像心跳一样有规律的强弱，一个循环叫一小节。
拍号写作两个数字，比如 3/4：下面的 4 表示“以四分音符为一拍”，上面的 3 表示“一小节三拍”。
## 常见拍号
- 2/4：强 弱。走路、进行曲
- 3/4：强 弱 弱。圆舞曲
- 4/4：强 弱 次强 弱。流行歌的默认选择
- 6/8：强 弱 弱 次强 弱 弱。摇晃、抒情
## 速度
♩=100 表示每分钟 100 个四分音符。抒情歌约 60–80，流行约 90–120，舞曲约 120–130。
> 重要的字和长音放在强拍上，听起来会很自然。`,
    },
    en: {
      title: '3. Metre and bars',
      body: `Music pulses with a repeating strong–weak pattern; one cycle is a bar.
A time signature like 3/4 means: the quarter note is one beat (4), three beats per bar (3).
## Common ones
- 2/4: strong weak. Marches
- 3/4: strong weak weak. Waltzes
- 4/4: strong weak medium weak. The pop default
- 6/8: strong weak weak medium weak weak. Swaying
## Tempo
♩=100 is 100 quarter notes per minute. Ballads 60–80, pop 90–120, dance 120–130.
> Put important words and long notes on strong beats.`,
    },
  },
  {
    id: 'figures',
    zh: {
      title: '4. 常见节奏型',
      body: `节奏型是长短音的固定组合，像“词汇”一样反复使用。“和弦鼓点 → 节奏型”里可以一键套用。
## 一拍之内
- 二八：两个八分
!! 1_ 1_ 2_ 2_ 3_ 3_ 5
- 前八后十六、前十六后八
!! 1_ 1__ 1__ 1_ 1__ 1__ 5__ 5__ 5_ 5__ 5__ 5_
- 附点：长—短，有弹跳感
!! 1_. 2__ 3_. 4__ 5 -
- 三连音：一拍平均分三份
!! {1_ 2_ 3_} {4_ 5_ 6_} 5 -
## 切分
把重音放到原本弱的位置，律动感就出来了。
!! 1_ 2 3_ 5 -
> 写旋律时，一首歌只用两三种节奏型反复变化，反而更好记。`,
    },
    en: {
      title: '4. Rhythm figures',
      body: `A rhythm figure is a fixed long–short combination, reused like vocabulary. Apply them from Library → Rhythm.
## Within one beat
- Eighth pairs
!! 1_ 1_ 2_ 2_ 3_ 3_ 5
- Gallops
!! 1_ 1__ 1__ 1_ 1__ 1__ 5__ 5__ 5_ 5__ 5__ 5_
- Dotted: long–short bounce
!! 1_. 2__ 3_. 4__ 5 -
- Triplets: a beat in three
!! {1_ 2_ 3_} {4_ 5_ 6_} 5 -
## Syncopation
Accent a normally weak spot and the music grooves.
!! 1_ 2 3_ 5 -
> Two or three figures repeated with variation make a tune memorable.`,
    },
  },
  {
    id: 'scale',
    zh: {
      title: '5. 调与调式',
      body: `## 调
“1=C”表示把 C 这个音唱作 do。换成 1=G，整首歌一起升高，旋律形状不变。唱不上去就换个低一点的调。
## 调式
调式决定用哪些音、哪个音像“家”。
- 大调：以 1 为家，明亮
!! 1 3 5 1' | 5 3 1 -
- 小调：忧伤
!! 6, 1 3 6 | 3 1 6, -
- 五声调式：只用 1 2 3 5 6，中国风
!! 5 6 1' 6 | 5 3 5 -
> 想要旋律“结束感”，最后一个音停在 1（大调）上。`,
    },
    en: {
      title: '5. Keys and scales',
      body: `## Key
“1=C” means C is sung as do. Switch to 1=G and the whole song moves up with the same shape. Too high to sing? Pick a lower key.
## Scale (mode)
It decides which notes are used and which one feels like home.
- Major: bright
!! 1 3 5 1' | 5 3 1 -
- Minor: sad
!! 6, 1 3 6 | 3 1 6, -
- Pentatonic: only 1 2 3 5 6
!! 5 6 1' 6 | 5 3 5 -
> For a sense of ending, finish on 1.`,
    },
  },
  {
    id: 'interval',
    zh: {
      title: '6. 音程：两个音的距离',
      body: `两个音相距几个唱名就叫几度（两头都算）。1 到 3 是三度，1 到 5 是五度。
- 一度、八度、五度：稳定、空旷
!! [15] - [11'] -
- 三度、六度：温暖好听，和声常用
!! [13] [24] [35] -
- 二度、七度：紧张，有摩擦感
!! [12] - [17] -
## 旋律里的走法
级进（相邻音）平稳好唱；跳进（跨三度以上）有冲击力。大跳之后往反方向级进，会很顺。`,
    },
    en: {
      title: '6. Intervals',
      body: `Count the names from one note to another, both ends included: 1 to 3 is a third, 1 to 5 a fifth.
- Unison, octave, fifth: stable, open
!! [15] - [11'] -
- Thirds and sixths: warm, great for harmony
!! [13] [24] [35] -
- Seconds and sevenths: tense
!! [12] - [17] -
## In melodies
Steps are smooth and singable; leaps have impact. After a big leap, step back the other way.`,
    },
  },
  {
    id: 'chord',
    zh: {
      title: '7. 和弦',
      body: `三个及以上的音一起响叫和弦。最基本的三和弦是“隔一个取一个”：从 1 取 1 3 5，从 4 取 4 6 1。
!! [135] - [461'] - | [572'] - [135] -
## 大调里的七个和弦
- 大三和弦（明亮）：1 级、4 级、5 级
- 小三和弦（柔和）：2 级、3 级、6 级
- 减三和弦（不安）：7 级
## 功能
- 1 级是“家”
- 4 级是“出门”
- 5 级是“想回家”，接 1 级最满足
> “和弦鼓点”页签会按当前调式自动列出这些和弦。`,
    },
    en: {
      title: '7. Chords',
      body: `Three or more notes together make a chord. The basic triad takes every other note: 1 3 5, or 4 6 1.
!! [135] - [461'] - | [572'] - [135] -
## The seven chords of a major key
- Major (bright): I, IV, V
- Minor (soft): ii, iii, vi
- Diminished (uneasy): vii°
## Jobs
- I is home
- IV is leaving
- V wants to go home; V → I satisfies
> The Library tab lists these for your current key.`,
    },
  },
  {
    id: 'progression',
    zh: {
      title: '8. 和弦进行与配和声',
      body: `和弦按顺序连起来叫和弦进行，它是歌曲的地基。
## 好用的几条
- 1 – 5 – 6 – 4：流行万能
!! [135] - [572'] - | [61'3'] - [461'] -
- 4 – 5 – 3 – 6：日系常用
- 卡农：1 – 5 – 6 – 3 – 4 – 1 – 4 – 5
## 旋律怎么配
强拍上的旋律音尽量是当前和弦里的音；弱拍可以经过别的音。
> 做法：先插入一条和弦进行，打开循环播放，边听边在“主旋律”分组里写。`,
    },
    en: {
      title: '8. Progressions',
      body: `Chords in order form a progression: the foundation of a song.
## Reliable ones
- I – V – vi – IV
!! [135] - [572'] - | [61'3'] - [461'] -
- IV – V – iii – vi
- Canon: I – V – vi – iii – IV – I – IV – V
## Fitting a melody
On strong beats use notes from the current chord; pass through others on weak beats.
> Insert a progression, loop it, and write in the Melody group while listening.`,
    },
  },
  {
    id: 'melody',
    zh: {
      title: '9. 写旋律',
      body: `## 动机
先想一个 1–2 小节的小点子（动机），然后：
- 原样重复
- 整体移高或移低（模进）
!! 1 2 3 1 | 2 3 4 2 | 3 4 5 3 | 1 - - -
- 保留节奏换音
## 问与答
前半句停在 5 或 2（像提问），后半句停在 1（像回答）。
!! 3 3 4 5 | 3 - 2 - | 3 3 4 5 | 2 - 1 -
## 起伏
整首歌安排一个最高点，通常在副歌。主歌低一些、密一些，副歌高一些、长音多一些。`,
    },
    en: {
      title: '9. Writing melodies',
      body: `## Motif
Start with a 1–2 bar idea, then:
- repeat it
- move it up or down (sequence)
!! 1 2 3 1 | 2 3 4 2 | 3 4 5 3 | 1 - - -
- keep the rhythm, change the notes
## Question and answer
End the first half on 5 or 2, the second on 1.
!! 3 3 4 5 | 3 - 2 - | 3 3 4 5 | 2 - 1 -
## Contour
Give the song one high point, usually in the chorus.`,
    },
  },
  {
    id: 'drums',
    zh: {
      title: '10. 鼓点与低音',
      body: `## 三大件
- 底鼓：咚，落在第 1、3 拍
- 军鼓：哒，落在第 2、4 拍
- 踩镲：嚓，均匀地打八分音符，负责推进
这就是最基础的摇滚节奏。
## 变化
段落结尾用“过门”提醒听众要换段了；副歌可以换开镲或加吊镲，让它更响亮。
## 低音
贝斯通常弹当前和弦的根音（1 级和弦弹 1，5 级弹 5），节奏跟着底鼓走。
> 选中“鼓”分组后，右侧会变成鼓机格子，直接点就行。`,
    },
    en: {
      title: '10. Drums and bass',
      body: `## The core kit
- Kick on beats 1 and 3
- Snare on beats 2 and 4
- Hi-hat in steady eighths
That is the basic rock beat.
## Variation
Use a fill to announce a new section; open hats or a crash lift the chorus.
## Bass
Usually plays each chord’s root, following the kick.
> Select a drum group and the view becomes a drum grid.`,
    },
  },
  {
    id: 'form',
    zh: {
      title: '11. 曲式结构',
      body: `一首流行歌常见的骨架：
- 前奏：定气氛（4–8 小节）
- 主歌：讲故事（8–16 小节）
- 预副歌：蓄力（4–8 小节）
- 副歌：最抓耳的部分（8 小节左右）
- 间奏 → 主歌 → 副歌
- 桥段：换个新鲜感
- 副歌（可以升调）→ 尾奏
> 写好一段主歌和副歌后，框选整段，用 Ctrl+D 向后复制，歌的长度就出来了。`,
    },
    en: {
      title: '11. Song form',
      body: `A common pop skeleton:
- Intro (4–8 bars)
- Verse: tell the story (8–16)
- Pre-chorus: build up (4–8)
- Chorus: the hook (about 8)
- Interlude → verse → chorus
- Bridge: something new
- Chorus (maybe a key up) → outro
> Box-select a finished section and press Ctrl+D to copy it onward.`,
    },
  },
  {
    id: 'first',
    zh: {
      title: '12. 做出第一首歌',
      body: `- 新建工程，保持 1=C 大调、4/4、速度 90
- 打开“和弦鼓点 → 进行”，点“流行万能”插入 4 小节
- 时间尺上点开头，到“鼓点”里插入 4 小节基础摇滚
- 选“主旋律”分组，开循环播放，在视图里点音符（或用键盘 ASDFGHJ 输入）
- 先只用和弦里的音，写在每拍开头；再加经过音
- 最后一个音停在 1
- 导出简谱 PDF 自己看，或导出 MIDI 到 Cakewalk 继续加工
> 难听很正常，改比写重要。撤销是 Ctrl+Z，放心试。`,
    },
    en: {
      title: '12. Your first song',
      body: `- New project: 1=C major, 4/4, tempo 90
- Library → Progressions: insert the pop loop (4 bars)
- Click the start of the ruler, insert 4 bars of basic rock drums
- Select Melody, enable Loop, click notes in (or type with ASDFGHJ)
- Begin with chord tones on each beat, then add passing notes
- End on 1
- Export a PDF score, or MIDI for Cakewalk
> Sounding rough is normal. Ctrl+Z is your friend.`,
    },
  },
];
