# Ardyn, the Usurper (Friend 3's deck): deck plan

Mono-black Demons, bracket 3 (Friend 3 mostly plays bracket 2; this deck is his exception). A friend's deck, **pod-only** (Pontus, 2026-11-15). Run it with `npm run pod -- ardyn ...`.

## Files

- `cards.ts`: names, `VALUE`, `HOLD`, the Demon check (`isDemon`, on the engine's `hasCreatureType`). `game.ts`: `ArdynGame` (extends `CreatureDeckGame`): its choices (Demon for Roaming Throne, Urza's Incubator and Herald's Horn) and the order of its upkeep and end step triggers (Unholy Annex after the others). Ardyn himself (`token-copies.ts`) and Unholy Annex (`life-loss.ts`) are engine card rules (U1b step 5a, 2026-11-29: token copies). Gray Merchant, Rune-Scarred Demon, Disciple of Bolas, Indulgent Tormentor, Sheoldred, Bontu's Monument and Herald's Horn are engine card rules (U1b step 3, 2026-11-26). Every other card's rules are in `engine/card-rules/` (`cost-and-mana`, `life-loss`, `aristocrats`, `permanents`, `self-mill`). `candidates.ts`. `tests/ardyn.test.ts`.

## How the deck wins (Pontus, 2026-11-15)

Demon tribal: extra enter triggers (Roaming Throne), copied abilities and many value effects.

## Simulation rules

- Win: every opponent at 0 life. Second measure: first opponent dead. Combat: the engine's.
- **Ardyn:** Demons have menace, lifelink and haste (the engine's `keywordsItGivesTo`; since step 5a the pod reads the menace, and lifelink is gained with the combat damage). Starscourge at each of our combats: the best creature card in our graveyard is exiled and becomes a 5/5 black Demon token copy (`makeTokenCopy`: its own rules and cost, so Gray Merchant's copy counts its own devotion, and Roaming Throne doubles its triggers).
- **Roaming Throne** names Demon: each triggered ability of another Demon triggers twice (the engine's `triggerCount`, which every card-rules trigger runs through).
- **Mana:** Crypt Ghast and Nirkana Revenant (+{B} per Swamp), Gauntlet of Power (+{B} per basic Swamp, +1/+1), Caged Sun (+{B} per Swamp, +1/+1), Throne of Eldraine (four colourless). Cost reducers: Jet Medallion, Bontu's Monument, Heartless Summoning (and its -1/-1), Urza's Incubator and Herald's Horn (Demon), Ancient Cellarspawn.
- **Drains and life:** Gray Merchant, Bontu's Monument, Ancient Cellarspawn (also on an instant or sorcery cast for less, Flare of Malice: U1b step 5a, 2026-11-30), Indulgent Tormentor (the opponent pays 3 life), Archfiend of Despair (each end step, each opponent loses again what it lost this turn), Unholy Annex (a card, then with a Demon each opponent loses 2 and we gain 2, as the card says; before step 5a we gained what they lost), Bloodletter of Aclazotz (opponents lose twice as much), Exquisite Blood and Bloodthirsty Conqueror (we gain it), Vilis (we draw what we lose).
- **Cards:** Rune-Scarred and Burning-Rune Demon tutor, Demonlord Belzenlok, Bloodgift Demon, Harvester of Souls, Disciple of Bolas, Phyrexian Arena, Herald's Horn, Demonic Counsel, Solemn.
- **Reanimation:** the engine's spells (Reanimate, Animate Dead, Necromancy, Rise of the Dark Realms), Will of the Abzan (both modes with Ardyn out), Sheoldred, Whispering One at upkeep. Our graveyard only.
- Removal is held in a goldfish game; the pod uses it as answers.

## Not modelled

Cabal Coffers, Cabal Stronghold, Nykthos and Magus of the Coffers's extra mana (played as plain sources); The Soul Stone's ability; K'rrik paying life for {B}; Lord of the Void, Rakshasa Debaser, Reaper from the Abyss, Archfiend of Depravity, Sheoldred's edict, Sower of Discord, Valgavoth's exile, Varragoth, Blood Speaker, Liliana, Burnished Hart, Expedition Map (an engine rule since U1b step 5a, but Ardyn's AI never activates it), Taborax's card draw; Ritual Chamber; another player's graveyard (Reanimate, Rise of the Dark Realms and Starscourge only look at ours).

## First numbers (2026-11-15)

Goldfish, 2,000 games: win by turn 10 / 12 / 14: 31.1 / 71.0 / 90.4%, average turn 11.18. First opponent dead by turn 10: 85.7%.
