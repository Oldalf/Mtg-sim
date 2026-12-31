# Goldfish guide: cards that need the opponents

How the simulator's goldfish opponents treat cards that depend on what the opponents do, and how to treat them in a manual playtester so that a hand-played goldfish game matches the simulator. Written for Sisay (cEDH), 2026-12-09. It will be updated once the friends' decks and their cards are fixed (PLAN.md, C6).

## The goldfish opponents in general

- They do nothing: they cast no spells, draw no extra cards, search nothing and keep nothing in their graveyards. They never block.
- **Busy opponents** (`busy_opponents`, Sisay uses 2): from your turn 3, two of the three opponents each cast two spells per round, one of them noncreature. This only feeds the cards that trigger on it (Lotho, The Queen of Dale, The Cabbage Merchant).
- **The interactive goldfish** (`goldfish_answers_start` and `goldfish_answers_per_cycle`, both off by default): the opponents hold answers from the playgroup's interaction and cast them only at your win attempt. The playgroup's rate is about 2 answers at the start and 0.3 per round (PLAN.md, C4c).

## The cards

"Round" means one full cycle of the three opponents' turns.

| Card | What the simulator does | How to treat it in your playtester |
|---|---|---|
| Smothering Tithe | One Treasure per opponent's draw step (3 per round). They never pay the {2}. Their other draws don't count. | Simulator: 3 Treasures per round. Real games: about the same; cEDH players rarely pay. |
| Lotho, Corrupt Shirriff | Your own second spell each turn: lose 1 life, make a Treasure. From your turn 3, two opponents trigger it once each per round. | Simulator: 2 extra Treasures (and 2 life) per round from your turn 3. |
| The Queen of Dale | From your turn 3, two opponents each cast a noncreature spell per round: you recruit twice per round. Discarding a nonland card makes a 1/1 Human Soldier. | Simulator: 2 recruits per round from your turn 3 (your own estimate was 2-3). |
| Rhystic Study | Nothing: goldfish opponents cast no spells. (In a pod you draw unless the caster has {1} spare.) | Simulator: 0 cards. Real games (a guess): about 1 card per round; players pay for the first triggers. |
| Esper Sentinel | Not modelled: a 1/1 body. | Simulator: 0 cards. Real games (a guess): about 1 card per round; players often pay. |
| Mystic Remora | Not modelled: it does nothing (and costs no upkeep). | Simulator: 0 cards. Real games (a guess): about 1 card per round; players rarely pay. |
| Orcish Bowmasters | Enters for 1 damage and an Orc Army counter. Not modelled: the ping when an opponent draws an extra card (cantrips, tutors), so draw-heavy opponents show nothing. | Simulator: the enter ping only (and Emiel blinking it for ever). Real games: about 1 damage per extra card an opponent draws. |
| Tataru Taru | You draw 1 as it enters. The opponent always declines their draw, so no Treasures. | Simulator: 1 card, no Treasures. |
| Wan Shi Tong, Librarian | Not modelled: a body. The opponents never search. | Simulator: a body. Real games: counters and cards from fetch lands and tutors. |
| The Cabbage Merchant | From your turn 3, two opponents each cast a noncreature spell per round: 2 Foods per round. Two untapped Foods tap for one mana of any colour. | Simulator: 2 Foods (1 mana) per round from your turn 3. |
| Teferi, Time Raveler | While he is out as your combo starts, no opposing spell can stop the win (abilities such as Boseiju still can), and the win counts as protected. His +1 and -3 are not modelled. | Simulator: protection for your combo turn, nothing else. |
| Lavinia, Azorius Renegade | Her limits on the opponents do nothing. | Simulator: a body. |
| Deathrite Shaman | Mana only from land cards in your own graveyard (the opponents' are empty). Its drain works. | Simulator: no mana until you have a land in your graveyard. |
| Exotic Orchard | Taps for any colour. | Any colour. |

## Notes

- The "real games" numbers for Rhystic Study, Esper Sentinel and Mystic Remora are guesses, not measured. The simulator undervalues these three cards for now; a setting like `busy_opponents` could count them if wanted.
- Change the busy opponents with `--set busy_opponents=N` (0 to 3).
