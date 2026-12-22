# gale-scion-reanimator (cEDH, pod-only)

Primer: `PRIMER.txt`. List: `decklist.txt` (= `../lists/scion-reanimator.txt`, same order). Base game: `../shared/game.ts`.

## Modelled
- Targets: Griselbrand (then Archon of Cruelty, the Persist target: Griselbrand is legendary). `reanimationValue`, `discardValue`, Entomb / Buried Alive (`cardToPutInGraveyard`) and Scion (`cardToPutInGraveyardWithScion`) all go for them.
- `candidates.ts`: Entomb / Buried Alive / Careful Study while Griselbrand is not binned or out; the reanimation spells (Reanimate, Animate Dead, Necromancy, Dread Return, Dance of the Dead, Persist, Shallow Grave; Exhume last, and below the rest in a pod); Griselbrand's draw one activation at a time (`timesToPayLifeForGriselbrand`) while the Oracle line lacks a piece, or in a pod protection, always leaving 8 life.
- The same candidates at the opponents' end step (`opponents_end_step`): instants, and sorceries / Auras when Wizards of Thay or Valley Floodcaller give flash.
- `tutorTarget`: the missing reanimation piece first (a filler, then Reanimate / Animate Dead / Necromancy), then the shared Oracle-line choice.
- Mulligan (`mulligan.ts`): a plan card (tutor, filler, reanimation spell, Griselbrand) and 2 sources, or 3 sources with a plan card.
- The win: the shared Thassa's Oracle line (Consultation / Pact, Laboratory Maniac).

## Not modelled / open
- Gale value lines beyond the shared recast choice (Probe then Dark Ritual back, Reanimate recast with an instant): the shared `galeRecastValue` decides; no sequencing for them here.
- Yawgmoth's Will, Life // Death, Final Parting, Thought Scour, Culling the Weak and Snapcaster as reanimation parts: played generically.
- Opposition Agent, Archon of Cruelty's triggers beyond the engine's rule; no graveyard-hate answer (Rest in Peace) logic.
- Necropotence stops paying life early in some games (engine's choice); the Pact line without Griselbrand is therefore weak.
- Draw policy is "until the pieces are in hand": about 40% of the games never see Thassa's Oracle in five draws.

## Results (eco, small runs)
Goldfish, 300 games: 45% won by turn 10, average win turn 6.8. Pod (gale-scion-reanimator bluefarm etali brigid, 300 games, seed 1): 12.7% wins, average win turn 7.9, 66% of its wins declared.
