# Witherbloom (Witherbloom, the Balancer): deck plan

Golgari midrange, cEDH (bracket 5), Pontus's own deck (list: Archidekt 28866589 "Witherboom", 2026-12-06; the primer behind it: Moxfield "Witherbloom Midrange; Deliverance", a Breach the Bay 2 winner). The full source notes are in `witherbloom-primer.md`. Run it with `npm run sim -- witherbloom`.

## Files

- `index.ts`, `config.ts`: registration (`regress` on `decklist.txt`), the settings (`max_turn` 10).
- `cards.ts`: card names, `VALUE`, `HOLD` (never cast in a goldfish game, and spells whose rules are not written yet).
- `game.ts`: `WitherbloomGame`: what a search looks for (the cards the best line still needs), what Entomb and Lively Dirge put into the graveyard, the pod's win attempt.
- `candidates.ts`: what the AI may do now (commander, hand cards, X searches with convoke and affinity, tutors, Entomb for Corpse Dance).
- `loops.ts`: the win: the Soultrader loops and the Broodlord loop, declared when their pieces are ready; `spell-lines.ts`: the lines of spells (Entomb, Lively Dirge, Demonic Tutor); `pieces.ts`: where a piece is, the win's shape.
- `saproling-line.ts`: the win with Witherbloom and Sprout Swarm alone.
- `tests/witherbloom.test.ts`: one check per rule.
- Engine rules written for it: affinity for creatures (`Facts.AFFINITY_FOR_CREATURES`, the commander's own and for our spells: `cost-and-mana.ts`), convoke (`GameCore.convokersFor`), buyback (`castInstantOrSorceryWithBuyback`), `engine/card-rules/graveyard-spells.ts` (Corpse Dance, Entomb, Lively Dirge) and `sacrifice-engines.ts` (Yawgmoth, Razaketh, Sephiroth, Sprout Swarm, Hoarding Broodlord, Beseech the Queen).

## How the deck wins (primer, 2026-12-19; Pontus has not corrected it yet)

Warren Soultrader turns each sacrifice into a Treasure; a drain (Sephiroth: neutral on life, or Marionette Apprentice: two per life) kills the table.
- **squirrels:** Chatterfang + Soultrader.
- **dance:** Witherbloom out, Corpse Dance in hand, a creature in the graveyard; with four creatures a round of Corpse Dance with buyback costs one mana (affinity), and the Treasure pays it.
- **swarm:** the same with Sprout Swarm (convoke, buyback) and a Saproling.
Razaketh is a tutor (2026-12-19): while the best line lacks a card still in the library, it sacrifices a creature that is no loop piece (`LOOP_CREATURES`) and finds it, keeping our life at 8 or more. Searches want Razaketh and Hoarding Broodlord while the line lacks two cards or a spell (so Chord of Calling finds them); Broodlord's find is the missing piece and is played from exile. No loop piece is sacrificed by any effect (Disciple of Freyalise, Culling the Weak). Declared too (2026-12-19): with Soultrader and a Treasure engine out (Chatterfang, or Witherbloom + Sprout Swarm), a drain in hand is cast with Treasures (1 life each), or Razaketh finds it (2 life); Razaketh + Witherbloom + Sprout Swarm find and cast Soultrader first (line `razaketh`). The Broodlord loop (2026-12-19, line `broodlord`, primer line 5): Witherbloom, Hoarding Broodlord and two more creatures out, Saw in Half exiled by Broodlord (its search finds it) or in hand and paid, and Corpse Dance, a ritual, Soultrader (or Entomb for it) and a drain still reachable: Saw in Half on Broodlord, the copies' searches, Corpse Dance returning Broodlord and Soultrader's Treasures find everything (convoke from exile pays every {B}). Searches want Broodlord most when it would win as it enters. The lines of spells (2026-12-19, `spell-lines.ts`, Witherbloom and four creatures out, Soultrader and a drain still in the library or out): `entomb` (Corpse Dance + Entomb in hand, Witness and a ritual in the library, five black mana), `dirge` (Lively Dirge + Corpse Dance, Witness in the library, three black), `tutor` (Demonic Tutor with six black, or Beseech the Queen with three lands, six creatures and three black; Dirge, Witness, Saw in Half and Cabal Ritual or Culling the Weak in the library; K'rrik pays {B} with 2 life). They win rarely (entomb 0.1, dirge 0.1, tutor 1.2% of games): the AI does not hold Entomb, Demonic Tutor or Beseech for them. Saw in Half is not used outside the Broodlord loop.

## Simulation rules (agreed 2026-12-19, confirmed by Pontus 2026-12-21)

- 3 goldfish opponents at 40 life; win when all are dead by turn 10. Second number: the first opponent dead.
- A line is declared when its pieces are out (no step-by-step play); damage goes through `damageOpponent`.
- Under Yawgmoth's Will (cards going to our graveyard are exiled) only the lines of tokens and buyback are declared: squirrels, swarm, Razaketh, Soultrader with a drain.
- **Not modelled:** Yawgmoth's -1/-1 counter and proliferate, Sephiroth's enter/attack sacrifice and flip, Lethal Scheme's connive, convoke paying coloured pips (generic only), Lively Dirge's mode choice (the deck must pass the mode and cost), Saw in Half outside the Broodlord loop (the engine's rule exists), Springheart Nantuko's bestow, Braids sacrificing anything but a creature token, Allosaurus Shepherd, the stax pieces (held), the one-card Demonic Tutor line, Shifting Woodland's delirium copy, Talon Gates' filter, phase-out and {4} from hand (it taps for {C}). Engine rules from task 8: Nurturing Peatland (1 life, cracked for a card with six other lands), Dryad Arbor (summoning sick), Elves of Deep Shadow ({B}, 1 damage). Beseech the Queen's {2/B} costs are read as {6}: the deck offers {B}{B}{B} when cheaper.

## First results (2026-12-19, 3,000 games, decklist.txt)

Win by turn 6 / 7 / 8 / 10: 6.1 / 12.2 / 17.9 / 26.7%. First opponent dead by turn 10: 73.1%. Wins by line (% of games, `--diag`): squirrels 22.5, swarm 3.6, dance 0.8, no loop 0.1. So nearly every win is a loop, and Chatterfang + Soultrader carries the deck; the first dead opponent is mostly creature damage.

Ten no-win logs (seeds 2-5, 8, 11, 15, 18-20), what went wrong:
- The last piece is missing, most often the drain (only Sephiroth and Marionette Apprentice): tutors take Soultrader first, Tainted Pact and Noxious Revival are not used to finish a line.
- Razaketh resolved with Witherbloom out and never used as a tutor (seed 18; fixed, it wins on turn 8 now).
- Rituals cast with nothing to spend on (seeds 2, 5, 20; fixed: the engine's helpful-ritual test only).
- Disciple of Freyalise sacrificed Warren Soultrader (seed 2; fixed); a lost piece is not brought back (Corpse Dance, Noxious Revival in hand).
- Chrome Mox imprints a tutor (Green Sun's Zenith) or Lethal Scheme (fixed: `discardValue` keeps searches and loop pieces, gives up held cards first).
- Hands stuck with black spells (seeds 11, 15): too few lands or black sources, not a choice the AI gets wrong.
- Tainted Pact exiled the whole library (the engine's rule was Kefka's Oracle line; fixed: it keeps the first missing piece, `keepsCardFromTaintedPact`, and is cast only while one is in the library).
- A line with every card found that cannot win (no creature in the graveyard, a round too dear) hid the other lines' missing pieces, so Chord of Calling never found Chatterfang (fixed).
- Opposition Agent and Collector Ouphe are dead cards in a goldfish game (held by design).

## Mulligan, 16,000 games and the pod (2026-12-20)

- Mulligan (`mulligan.ts`): first 7 needs three mana sources (lands, mana creatures, rocks) and a search or loop piece; the free mulligan's 7 three sources or 2-5 lands; then two sources. 8,000 games: win by T5/T6/T10 9.3/20.5/57.5% against 8.5/19.6/57.4% for "keep 2-5 lands" (within noise). `--hands`: a search or loop piece in the 7 wins 0.67 turns sooner; Chord of Calling and Hoarding Broodlord help most.
- 16,000 games: win by T5/T6/T7/T8/T10 9.4/20.4/31.5/41.6/57.3%, average 7.29; first opponent dead by T10 86.0%.
- Pod (2,000 games, eco): witherbloom/brigid/etali/bluefarm 21.9/28.9/23.0/26.1% (Witherbloom's average win turn 7.71, 0.17 win attempts a game, 10.1% stopped); Sisay in the same seat: sisay/brigid/etali/bluefarm 37.8/24.3/17.1/20.6%. The pod games end in round 6 on average, and Witherbloom wins by turn 6 in a fifth of its goldfish games: it is the slowest deck of that table.
- Protection (2026-12-20): the win attempt names Veil of Summer when it can be paid; the engine shields a piece from removal with Legolas's Quick Reflexes, Sylvan Safekeeper (a land sacrificed) and Imp's Mischief (2 life), and Allosaurus Shepherd makes green spells uncounterable. Pod: 21.9 -> 22.2%, attempts stopped 10.1 -> 8.9% (noise): few attempts are stopped at all.
- Interaction (2026-12-20): Abrupt Decay, Dismember (4 life), Krosan Grip and Lethal Scheme (paid with mana, no convoke) are in the engine's answer table now; Boseiju's channel stays a goldfish-only answer (a pod never holds a land as an answer). Pod: witherbloom/brigid/etali/bluefarm 22.2/28.6/22.7/26.3 -> 20.9/27.8/23.0/28.2% (noise); Witherbloom's answers used 0.01 -> 0.04, removal cast 0.09 -> 0.21 a game, Brigid's attempts stopped 7.4 -> 12.0%: it slows Brigid and Etali, and Blue Farm gains. Sisay's pod (Sisay plays Abrupt Decay, Dismember) within noise.

## Cards it held and never cast (2026-12-29)

In the seven cEDH pods (each deck in four, every pair twice) it won least, 9.9%. The bug fixes of that day took it to 8.4%. Cast now:

- Crop Rotation for Gaea's Cradle with three creatures out; any fetch of a land takes Cradle first.
- Stinging Study with at most five cards in hand, keeping 10 life.
- Last March of the Ents when our greatest toughness is 3 or more.
- Opposition Agent, in a pod only.
- A pod's removal now sees its loop pieces (`podComboPieces`).

| Its four pods, 1,000 games each | Bug fixes only | With the cards | Change |
|---|---|---|---|
| seeds 1-1000 | 8.4% | 11.1% | +2.7 +/- 0.3 |
| seeds 2001-3000 | 7.5% | 10.4% | +2.8 +/- 0.3 |

- Not adopted: Green Sun's Zenith for a mana creature early (-0.1 +/- 0.2).
- Still held: Culling Ritual (it destroys our own small permanents, and the AI does not count the opponents'), and removal and protection, kept as answers.
- Not modelled: K'rrik paying {B} with life outside a loop line.
- Still the weakest of the seven: it tries to win in 10% of its games (Gale 55%), and its wins come around round 7.5, the others' around 4.5 to 6.

## Played right (2026-12-30)

| Its four pods, 1,000 games each | Before | After |
|---|---|---|
| the usual seeds | 11.6% | 12.5% |
| fresh seeds | 11.5% | 13.6% |

Goldfish, 3,000 games, win by T5/T6/T8/T10: 12.0/26.1/49.1/65.5 -> 19.1/38.4/63.9/77.8%, average win turn 7.14 -> 6.79.

- **saprolings** (`saproling-line.ts`, primer line 4): Witherbloom and Sprout Swarm alone. In the end step before our turn the rounds pay for themselves, and the Saprolings attack on our turn. Not into an opponent's Rhystic Study or Mystic Remora. Two or more cards short of a loop, a tutor finds Sprout Swarm.
- Lands (`tries_each_land`, `engine/game/land-for-this-turn.ts`): a mana creature in hand on turn 1 stayed there in 46 of 110 games (tapped lands, shock lands not paid for), now in 22, most of them for good reasons. Since 2026-12-31 it is judged by the deck's own candidates, and the colours still needed count more (12.5 -> 12.8%, noise).
- Razaketh + Witherbloom + Sprout Swarm win with no spare mana (Lotus Petal and Culling the Weak pay for Soultrader), and Razaketh no longer sacrifices the creatures the line needs.
- Rules: Marionette Apprentice needs more than half of the biggest opponent's life (we lost first at exactly half); Dryad Arbor is summoning sick when played as a land (engine). Mox Diamond is not cast without a land to discard.
- Not adopted, no change: a search for a mana creature early, Necropotence valued higher.
- Why it still loses (200 traced games): the commander is never cast in 113, and with it out and Sprout Swarm in hand it won 9 and lost 22, mostly to a counterspell on the first Sprout Swarm or an opponent who won first.
- Not modelled: Yawgmoth + Sprout Swarm as a draw engine.

## Open

- 2026-12-21: engine rules and tests for Braids, Arisen Nightmare (end step: sacrifices a creature token; each opponent with no creature loses 2 and we draw, one with a creature sacrifices it), Sheoldred, the Apocalypse (we gain 2 a draw; each opponent's draw step drains 2), Arasta (a Spider for each opponent's instant or sorcery), Springheart Nantuko (an Insect on landfall, no bestow) and Noxious Revival (a lost loop piece back on top of the library; no longer held). Lurking Predators' rule tested. Goldfish 3,000 wins by T10 58.2 -> 59.4% (noise); pod witherbloom/brigid/etali/bluefarm 2,000: 21.3/27.8/23.0/27.9 -> 22.9/27.9/22.2/26.7%. Holding Demonic Tutor for the tutor line when only black mana is short was tried: 59.4 -> 58.8% (noise, slightly worse), dropped.
- After Razaketh as a tutor (3,000 games): win by T6/T7/T8/T10 6.1/13.0/19.7/30.5% (was 5.7/12.2/17.9/27.0); Razaketh searched in 5.8% of games, 4.2% won after it. With the drain-from-Treasures and Razaketh lines: 6.6/13.6/20.4/30.9% (the `razaketh` line wins 1.2% of games). After the misplay fixes (item 3): 9.0/17.6/26.6/40.4%; by line squirrels 29.6, swarm 6.4, razaketh 3.2, dance 1.2; first opponent dead by T10 84.2%. With the Broodlord loop: 19.3/31.6/42.6/57.4% (with the lines of spells 19.5/31.9/42.9/57.7%); by line broodlord 39.2, squirrels 12.4, swarm 3.1, razaketh 1.7, dance 1.0; first opponent dead by T10 86.5%.
- Remaining unwritten rules: the list under "Not modelled".
- 2026-12-20: Life // Death and Yawgmoth's Will (engine rules; `recursion.ts`). Life when its lands bring a card into reach (affinity, Cradle, Badgermole Cub); Death for a creature worth 50+ or a missing piece, keeping 12 life; Will with two searches or good creatures in the graveyard and 2 mana left. Goldfish 3,000: T6/T8/T10 21.3/42.6/58.4% -> 21.3/42.7/58.3% (no change); 1,000 logged games: Death cast in 17%, Life 5%, Will 1%.
- 2026-12-21: Yawgmoth's Will with rituals. Will exiles every card that would go to our graveyard, so the dance, the Broodlord loop and the Entomb, Dirge and Demonic Tutor lines cannot run under it (they need their cards back from the graveyard): they are no longer declared while Will lasts, and Entomb is not cast then. Only the token and buyback lines work (squirrels, swarm, Razaketh, Soultrader with a drain). Will's job is recasting pieces: searches, good creatures, and rituals (the engine now casts a ritual from the graveyard under Will when its mana pays for a play; a ritual there lowers the mana Will must leave to {B}). Goldfish 3,000: T6/T8/T10 21.3/42.7/58.3 -> 21.4/42.8/58.2% (no change); pod witherbloom/brigid/etali/bluefarm 2,000: 20.9 -> 21.3% (noise).
