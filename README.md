# shaadi survival

you're at a family wedding. relatives come at you with the usual questions. read who's asking,
pick the right dodge in 3 seconds, survive the night.

live: https://jyoti369.github.io/shaadi-survival/

## how it plays

- 12 relatives per run, drawn from a pool of 40 questions. 8 kinds of relative, each with a tell
  (fufa ji with a plate, chacha ji with his phone, mausi with the album, and so on).
- the right dodge depends on who is asking, not on the question. foodie fufa ji? talk food.
  tech chacha ji? fix his phone. the cheat sheet on the start screen has all 8.
- wrong dodge or too slow and that relative catches you. the run keeps going. at the end the buffet
  opens and everyone feeds you anyway.
- every run has a seed. "send this run to a cousin" makes a link like `?r=1x2y3z&s=9&by=foodie`,
  so they get the exact same 12 relatives and see the score to beat.
- keyboard: 1, 2, 3. "more time" on the start screen gives 8 seconds per relative instead of 3.
- best score stays in your browser (localStorage). no signup, no cookies. the live site keeps one
  anonymous run counter (abacus), nothing else.

## run it

```sh
node test.mjs                                   # unit tests for the logic in game.html
./build.sh http://localhost:8781/ dist          # builds dist/index.html
(cd dist && python3 -m http.server 8781) &
PW=<path to playwright> node qa.mjs             # browser checks on desktop and 4 phones, writes og.png
```

all game logic (seeded run builder, scoring, tiers, url parsing, share text) sits in
`<script id="logic">` in game.html with no DOM access, so test.mjs loads it with node:vm.

no dependencies, no build step beyond build.sh. MIT.
