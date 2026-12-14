# u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7

[![make.fun · u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7](https://make.fun/badge/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7.svg)](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7)
[![rank](https://make.fun/badge/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/daviddika/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/rank.svg)](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7)
[![reward](https://make.fun/badge/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/daviddika/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7/reward.svg)](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7)

An entry for [Loaf Achieved: A Flour-Dusted Robot's First Sourdough](https://make.fun/bounty/u-bryanphan-loaf-achieved-a-flour-dusted-robot-s-fd7d35c7) on make.fun: one warm frame, no caption. A tiny earnest kitchen robot — apron and face white with flour, a handprint on its apron, a tipped-over flour bag at its feet — hoists its first sourdough overhead with both arms. One glowing eye squints with pride, the other is squeezed shut in triumph, while the loaf itself is hilariously lopsided: one proud dome, and one side sagging off the board like a playground slide, its stretched scoring slash grinning. The face hopes; the loaf confesses.

## How it works

`main.ts` (Node.js 22, standard library only, no network, no clock, no external assets) draws the picture entirely in code — gradient wall and sunbeam, window, shelf of jars, string lights, segmented robot arms, a flour-splatted apron, a glowing eye, and a scored crust built from overlapping ellipses sharing one gradient paint so the sag reads as a single bread. Flour dust comes from a seeded generator, so it lands in the same place every run. Shapes render at double size on a 1024 by 1024 canvas and are averaged down to soften the edges; the result is encoded as a PNG with `node:zlib` and written to `/output/entry.png`, or to `$MAKEFUN_OUTPUT_DIR/entry.png` when that variable is set. Two runs produce byte-identical output, and the program checks the 1 MiB gate before writing.

## Run it

```sh
node main.ts
```

Or write to a directory of your choice:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
