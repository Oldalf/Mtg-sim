# Roadmap

Decided 2026-11-12 (Pontus). Deck work (new decks, cuts, logs, refinements, pod steps) is ongoing and is not part of the roadmap. It lives in each deck's `PLAN.md` and in `POD_PLAN.md`. The goal of the roadmap is to make that ongoing work easier.

## Where the project is going (Pontus, 2026-11-15)

A heavy engine and light decks. The engine runs the turns and owns the rules of the cards (what a card does, in any deck), split by topic into files that are easy to read. A deck makes the decisions: what to cast, attack, keep or fetch, using what the engine tells it it can do, and it handles only the few things that are its own (its win, its combo). Each step moves a little more into the engine: step 8 moves what the friends' decks need.

## Done

Steps 1 to 14 are done (2026-11-12 to 2026-12-22): the coding standards, Scryfall data, game logs, the app and its viewer, mana as it really is, the friends' decks, Gale's kill search, the engine split, the heavier engine with every card's rules in `engine/card-rules/`, the cEDH decks and their pods, and the combo lines in the engine (`COMBO_LINES.md`). Their text is in git: `ROADMAP.md` at commit `547a586`.

## Next

What is left, from the roadmap and from step 13, is in `PLAN.md`: watching Witherbloom with Pontus, Pontus's own cEDH decks, Sisay's board search into the engine (when another deck needs it), and the app's last command-line-only commands. New big steps are added here when Pontus picks them.

**Three power modes: regular, eco, super eco** (Pontus, 2026-12-27). His grid fee follows the hour with the highest use, so what counts is low, even power, not the total energy: a run that takes longer at a lower load is better.

- Super eco: `--super-eco` on `sim`, `pod` and `verify`: one worker, one check at a time, lowest priority. Same results as the other modes, only slower.
- After that: the third choice in the app (`powerSave` is on or off today).
- Tested 2026-12-27: Windows' efficiency mode on the process does nothing on this machine (same speed with and without). The processor's energy counters can't be read here.

## Ideas not decided (Pontus picks)

1. **Azula plays its combos like a pilot** (Opus): task B7 in `decks/azula/PLAN.md`, parked until Pontus wants Azula in the pod.
