type Character = { colors: Partial<Record<string, string>>; pixels: string[]; lines: string[] };

const characters: Character[] = [
  {
    colors: { '#': '#254359', a: '#89b6d1', w: '#f0f7fa', b: '#4d79a4', r: '#c35964', o: '#e9a363', x: '#243446' },
    pixels: [
      '..................', '......#####.......', '.....#bbbbb#......', '.....#bbbbb#......', '...###rrrrr###....',
      '....#wwwwwww#.....', '...#wwxwwxwaa#....', '...#wwwwowwaa#....', '....#wwwwwaa#.....', '.....#rrrrr#......',
      '....#rrrbbr#......', '...#wwwwwaa##.....', '..#wwwwxwwaab#....', '..#wwwwwwwaab#....', '..#wwwwxwwaab#....',
      '...#wwwwwaab#.....', '....########......', '..................', '..................'
    ],
    lines: [
      '2027.exe почти загружен. Кто идёт на танцпол?',
      '2026 ещё не сказал последнее слово.',
      'Успей загадать желание между треками.'
    ]
  },
  {
    colors: { '#': '#23192c', p: '#765a9a', a: '#aa88d4', w: '#e3d8f6', b: '#55b6cf', x: '#251c35' },
    pixels: [
      '..................', '..................', '...##........##...', '..#pp#......#pp#..', '..#ap#######ppa#..',
      '..#appppppppppa#..', '.##appaaaaappaa##.', '#b#aaaaaaaapaa#b#.', '#b#aaxaaaaxpaa#b#.', '#b#aaaawwaapaa#b#.',
      '.##aawwwwappaa##..', '..#ppaaappppa#....', '...##ppapp###.....', '....#wppwp#....#..', '...#wwppwpp#..#p#.',
      '...#apppppa###pp#.', '....###########...', '..................', '..................'
    ],
    lines: [
      'Перед новым уровнем — ещё один танец.',
      'Добавь в сохранённое этот вечер.',
      'В полночь сменим год. Трек оставь.'
    ]
  },
  {
    colors: { '#': '#123d3d', g: '#468a72', a: '#9bd5b4', w: '#e0eddd', y: '#f5cb70', x: '#213b42', r: '#da8180' },
    pixels: [
      '..................', '........y.........', '.......yyy........', '........y.........', '.......#g#........',
      '......#gag#.......', '.....#gaagg#......', '....#gaaaggg#.....', '.....#agagg#......', '....#aaxgxa#......',
      '...#gaaaagag#.....', '..#gaagyyaggg#....', '...#aaaggaag#.....', '..#aaaagagggg#....', '.#agaaraaggaag#...',
      '..############....', '.....#w#.#w#......', '.....###.###......', '..................'
    ],
    lines: [
      'Новый уровень откроется в полночь. Собирай команду.',
      'В 2027 забираем лучшие кадры.',
      'Бонус к вечеру: случайно встретить друга.'
    ]
  },
  {
    colors: { '#': '#4a2d37', f: '#c3724c', a: '#e7a069', w: '#f4e3d1', r: '#a44a66', p: '#dc8d9d', x: '#382d35' },
    pixels: [
      '..................', '.......ww.........', '......wwww........', '......#pp#........', '.....#prrr#.......',
      '...###prrr###.....', '..#wwwwwwwwww#....', '..#aaffffffaa#....', '..#aaxaffxaf#.....', '...#wawffaww#.....',
      '....#wwxwww#......', '.....######..###..', '....#paaap#.#af#..', '...#pwaaaff#wa#...', '...#waafffaaa#....',
      '....#aaawwa##.....', '.....######.......', '..................', '..................'
    ],
    lines: [
      'Ты ещё молод. Успеешь сказать «давай по домам» в следующем году.',
      'Остался один квест: собрать всех до полуночи.',
      'Какой кадр заберёшь с собой из 2026?'
    ]
  }
];

export const replies = characters.flatMap(character => character.lines.map(line => ({ character, line })));

export function paintCharacter(canvas: HTMLCanvasElement, character: Character) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (const [y, row] of character.pixels.entries()) {
    for (const [x, pixel] of Array.from(row).entries()) {
      const color = character.colors[pixel];
      if (!color) continue;
      context.fillStyle = color;
      context.fillRect(x, y, 1, 1);
    }
  }
}
