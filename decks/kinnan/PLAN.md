# Kinnan, Bonder Prodigy (a friend's cEDH deck): deck plan

Simic dorks, Kinnan and a creature combo, bracket 5 (cEDH). A friend's deck (a top-ranked player's list), **pod-only**: no swap proposals, no mulligan study, no regress baseline. Run it with `npm run pod -- kinnan ...` (`npm run sim -- kinnan` is the goldfish check). The list is `decklist.txt` as exported from Archidekt; its Sideboard section is not part of the deck (the engine's decklist reader skips a `Sideboard` / `Maybeboard` section: 99 cards and the commander).

## Files

- `cards.ts`: names, `VALUE`, `HOLD`, the counterspells. `game.ts`: `KinnanGame` (extends `CreatureDeckGame`): what a search finds, the win attempt, `podClose`. `candidates.ts`: what the AI may do now. `loops.ts`: the win. `tests/kinnan.test.ts`.
- Engine rules written for this deck: Kinnan's flip (`engine/card-rules/mana-sources.ts`), the mana creatures, Gene Pollinator and Pili-Pala (`engine/card-rules/mana-creatures.ts`). Biomancer's Familiar, Shang-Chi and Badgermole Cub were already the engine's.

## How the deck wins (Pontus's friend's primer, 2026-12-09)

Kinnan (two mana) makes every nonland mana source produce one more mana, so the dorks and rocks ramp hard. The deck holds free counterspells for one key turn and turns infinite mana into a win:

- **Kinnan + Pili-Pala + Biomancer's Familiar**: "Familiar cuts Pili-Pala's cost to {1}, Kinnan makes it produce two: infinite mana"; Gene Pollinator or Shang-Chi get around summoning sickness.
- **Deadeye Navigator + Great Oak Guardian + two dorks (with Kinnan)**: each blink untaps the creatures, two Kinnan dorks make more than the {1}{U} it costs.
- Backups: Clever Impersonator, Phantasmal Image, Flesh Duplicate and Gigantoplasm copy a missing piece; Seedborn Muse and Nyxbloom Ancient turn big turns into lethal ones.
- With infinite mana: flip Kinnan through the whole deck, then Finale of Devastation X >= 10 (+X/+X and haste), or Great Oak's loop for huge creatures with Ulvenwald Behemoth's trample and haste; Shai-Hulud or Void Winnower strip the answers first.
- Interaction: Force of Will, Force of Negation, Pact of Negation, Fierce Guardianship, Mindbreak Trap, Mental Misstep, Flusterstorm, Swan Song (held up on the combo turn). Stax: Collector Ouphe, Damping Sphere, Root Maze, Soulless Jailer, Vexing Bauble, Void Winnower.

## Simulation rules (scope agreed with Pontus: "commander + main combo", 2026-12-09; the win rule below is this pass's proposal, waiting for Pontus)

- Win: every opponent at 0 life (a pod: every other player dead). Second measure: first opponent dead. Combat: the engine's. `max_turn` 10.
- **The primer's Pili-Pala combo does not work by the cards' text, so it is not the win** (the cards' own text wins). Pili-Pala is "{2}, {Q}: add one mana of any colour": it is *untapped* for mana, not tapped, so Kinnan's "whenever you tap a nonland permanent for mana" does not trigger (Scryfall ruling: "Using this creature's ability means you're untapping it for mana, not tapping it for mana"). With Biomancer's Familiar it costs {1} and makes one mana: no gain. Gene Pollinator makes 2 with Kinnan and taps Pili-Pala, but stays tapped itself; its tap cost does not let Pili-Pala ignore summoning sickness (Pili-Pala needs to have been under our control since the turn began, or Shang-Chi). The engine has these rules as the text says them (Pili-Pala's ability is there; the planner does not use it).
- **The win is the Deadeye Navigator + Great Oak Guardian loop** (`loops.ts`). Deadeye pairs with Great Oak Guardian (assumed whenever both are out); each has "{1}{U}: exile this creature, then return it" ({U} with Biomancer's Familiar). Great Oak's enter trigger untaps every creature we control and gives them +2/+2. The check asks the engine's payment code, on a copy of the game, whether the creature mana sources alone (everything else tapped, all creatures untapped by a blink, Great Oak itself summoning sick again) pay for one blink and one mana more; and whether the first blink can be paid now. If so the mana and the pump are endless.
- **Then the win is declared** (the opponents lose their life, as Sisay's Mount Doom does): with endless mana Kinnan flips through the whole library (or Ulvenwald Oddity is cast from hand), Oddity becomes Behemoth ({5}{G}{G}) for trample and haste, and the +2/+2 a round is as big as it needs to be. So the declared win needs the two creatures, the check above, and Ulvenwald Oddity on the battlefield or in hand, or in the library with Kinnan out to flip for it. If Oddity is exiled or in the graveyard there is no declared win (Finale of Devastation, the other finisher in the primer, is held until its rule is written).
- The pod answers the win (`winAttempt`): Deadeye Navigator and Great Oak Guardian are what removal hits (Kinnan too, last, only when Ulvenwald Oddity must still be flipped for: the loop does not need him), those cast this turn what a counterspell meets, their abilities what an ability counter meets; our backup is the counterspells in hand we can pay for.
- **Kinnan's flip** ({5}{G}{U}, {3}{G}{U} with Biomancer's Familiar): the top five, a non-Human creature card (the missing loop piece first, else the creature worth most) onto the battlefield, the rest to the bottom in a random order. The AI uses it whenever it can pay and nothing better is castable (score 28), never as a way to hold mana.
- **Mana:** the engine's dorks plus the new rules: Priest of Titania (Elves we control), Circle of Dreams Druid, Fanatic of Rhonas (four with a power 4 creature), Incubation Druid, Armored Scrapgorger, Sanctum Weaver, Devoted Druid (once, no untap), Rok-Tahk (every creature taps for {G}{G}), Jaspera Sentinel, Saruli Caretaker and Gene Pollinator (their cost taps another untapped creature or permanent: only one that makes no mana now, so a summoning-sick dork, never a mana we would have had).
- **Searches:** Green Sun's Zenith and Nature's Rhythm (X = the creature wanted), Worldly Tutor (to the top), Summoner's Pact, Formidable Speaker and Woodland Bellower, Crop Rotation (only for Gaea's Cradle with three creatures out): they aim at the missing loop piece (Deadeye Navigator, Great Oak Guardian), then Biomancer's Familiar, then the creature worth most. Cast Kinnan first: the commander is the first spell (score 95).
- Counterspells, Force of Vigor, Into the Flood Maw, Sink into Stupor and Legolas's Quick Reflexes are held in a goldfish game (the pod uses them as answers).

## How the AI plays

The engine's turn loop and combat. `candidates.ts`: Kinnan first, then the hand by `VALUE` (mana first, then the loop pieces), the win (top score, tried before the planner compares plays), Kinnan's flip last. The default mulligan rule (keep 2 to 5 lands). `podClose`: the board's power, plus 0.4 with both loop creatures out (0.15 each alone) and 0.1 for Kinnan.

## Not modelled

Cards played generically (a body with its power and toughness, or a plain spell): Apex Altisaur, Manglehorn, Spellskite, Knacksaw Clique, Riptide Shapeshifter's ability, Terastodon's ETB, Sphinx of the Second Sun, Wandering Archaic, Disciple of Freyalise, Shai-Hulud and Elvish Spirit Guide (a body for {2}{G} here; its exile-for-{G} is not used), Seedborn Muse and Nyxbloom Ancient (no untap and no tripling), Cryptolith Rite and Enduring Vitality's mana (the engine's), the lands (Boseiju's channel, Otawara's channel, Forbidden Orchard's Spirit token, Gemstone Caverns' free start), Mox Diamond and Chrome Mox (the engine's).

Left for the fixing-up pass: the Clever Impersonator, Phantasmal Image, Flesh Duplicate and Gigantoplasm backups (they copy a missing combo piece); the Pili-Pala line with a real untapper; the primer's Finale of Devastation win (its engine rule comes with Brigid's deck; held until then); Ulvenwald Oddity's transform; Shai-Hulud's sweep; Rok-Tahk's Murf; Devoted Druid's untap; Seedborn Muse.

**Stax is not modelled yet** and is never cast here: Collector Ouphe, Damping Sphere, Root Maze, Soulless Jailer, Vexing Bauble, Void Winnower. The deck's counters and removal work as the engine's pod answers. The owner's misplays are not modelled (the AI plays the list as built, so the numbers likely overrate it).

## First numbers (2026-12-09)

Goldfish (`npm run sim -- kinnan -n 1000`, three goldfish opponents at 40 life): win by turn 6 / 7 / 8 / 10: 11.5 / 27.6 / 48.7 / 79.0%, average turn 7.99; no win by turn 10: 21.0%. Every win in the 300 games of `--diag` came from the Deadeye Navigator and Great Oak Guardian loop (the deck's combat alone does not kill three opponents by turn 10).

Pod, `npm run pod -- kinnan goldfish goldfish goldfish --set pod_race=true -n 300`: Kinnan wins 100% (the goldfish decks do nothing), average round 8.87, 10%-90% rounds 7-12 (the goldfish pod is slower than the goldfish run: every opponent must be dead).

Pod, `npm run pod -- kinnan sisay gale meren -n 100` (noise +/-10 points): kinnan 10.0%, sisay 56.0%, gale 11.0%, meren 23.0%. Kinnan was out first in 69% of the games (Sisay is faster, average round 6.1 against Kinnan's 6.8 when it wins). 0.12 win attempts a game, 25% of them stopped.

First pass only: the numbers likely overrate the loop (the check is cheap: no Pili-Pala, no Deadeye pairing choice) and underrate the deck (no Finale win, no copy backups, no stax).
