> ARCHIVED 2026-12-23: not registered in decks/index.ts. After tuning it won 10.8% of pod games (vs bluefarm, etali,
> brigid; the Oracle and Doomsday Gale decks reached 15-17%), and Pontus judged Griselbrand plans wrong for Gale. The
> code and lists are kept; add the deck back to decks/index.ts to run it again.

# Gale Griselbrand / Polymorph (gale-griselbrand-polymorph): deck plan

cEDH, pod-only. Gale + Scion of Halaster. Primer: PRIMER.txt. Shared base: `../shared/` (Oracle win, Gale recasts, mulligan basics).

## Files

- `game.ts`: the choices (Polymorph target, top of library, what Entomb / Scion bin, tutor targets, Griselbrand's draws, Gale's recast of cheat spells).
- `lines.ts`: the candidates that put Griselbrand in and the draw.
- `cards.ts`, `config.ts` (opponents' end-step window on), `mulligan.ts`, `tests/`.

## Modelled

- Griselbrand in: Reanimate / Animate Dead / Necromancy on a binned Griselbrand (Entomb first when he is in the library), Polymorph and Proteus Staff when he is the next creature card (target: Faerie token, else the cheapest non-commander), Show and Tell with him in hand.
- Tutors fetch the missing part of a line (Griselbrand to the top with Polymorph, Entomb with a reanimation spell, the spell with Entomb); Sensei's Top puts Griselbrand first; Scion bins him (keeps him for Show and Tell).
- Griselbrand draws one seven at a time while Oracle or an exiler is missing, life stays at 5 or more, and no castable tutor in hand covers the gap. Then the shared Oracle + Consultation / Tainted Pact line wins.
- Wizards of Thay / Valley Floodcaller: the lines run in the opponents' end-step window (`opponents_end_step`).
- Gale recasts Polymorph / Show and Tell / a reanimation spell from the graveyard when it brings Griselbrand in; never Windfall or Timetwister while we hold cards.
- Lion's Eye Diamond is held (it would discard the counterspells).

## Results (pod, 300 games, eco, seed 1: this deck, bluefarm, etali, brigid)

Win 10.0% (avg win turn 5.5; bluefarm 24%, etali 22%, brigid 45%), 0.05 s per game (14 s for 300). The thin oracle-algorithm deck wins 15.7% in the same pod. Goldfish: about 39% won by turn 10.

## Open

- Saw in Half and Culling the Weak are not played as extra Polymorph targets / mana.
- Intuition and Gifts Ungiven do not build a Griselbrand pile (they go for Oracle pieces).
- Griselbrand is reached in about 19% of pod games; the deck is slow to find an enabler. The draw costs 14-21 life, and the AI can then be at 8 life with no mana to use the cards.
- The Polymorph reveal is not protected from a creature card above Griselbrand except by not casting.
- Mulligan rule not tuned with `--hands`.

## Tuning (pod, bluefarm/etali/brigid, --eco; pod --seed only changes --trace, so "seed 2" = n 3000 instead)

| Change | n=1000 | n=3000 | Kept |
| --- | --- | --- | --- |
| Baseline | 9.2% | 9.1% | |
| 24 lands: -Mental Misstep, Dispel, Spell Pierce, Deadly Rollick; +Sunken Hollow, Choked Estuary, Shipwreck Marsh, Underground River | 10.9% | 10.8% | yes |
| -Saw in Half, Culling the Weak; +Buried Alive, Careful Study | | 10.8% (avg turn 5.81 -> 5.60) | yes |
| -Spellseeker +Dark Petition | | 9.7% | no |

Start list: lists/start.txt; tuned list: lists/tuned.txt (= decklist.txt).
