/**
 * The Edgar Markov deck's AI (Mardu vampire tribal / aristocrats): the rules of its cards, what it
 * wants to do each turn, and the goldfish rules agreed for this deck (see PLAN.md).
 *
 * Files:
 *   cards.ts       the card names and the facts about them (values, tokens, the Vampire check)
 *   game.ts        this file: EdgarGame, its state, anthems, mana, turn steps, tutors
 *   actions.ts     sacrifice outlets, the all-in sacrifice turn, activated abilities
 *   candidates.ts  everything the AI may do now, with a score each
 *
 * Win: all three opponents at 0 life (40 each). Second measure: first opponent dead.
 * Single-target drains ("target opponent loses ...") go to the opponent closest to dead.
 * Combat is the engine's goldfish combat for creature decks (flyers connect, half the ground attackers are blocked).
 * The win check, the two numbers, card values and the planner's base score are the engine's CreatureDeckGame
 * (engine/game/creature-deck.ts).
 * The game itself (mana, zones, casting, turns) is the shared engine in engine/game/game-core.ts.
 */
import { TREASURE } from '../../engine/cards/tokens';
import {
  BLOODLINE_KEEPER,
  EDGAR,
  ELDRAZI_MONUMENT,
  EVERETH,
  HERALDS_HORN,
  OKETRAS_MONUMENT,
  SORIN,
  TWILIGHT_PROPHET,
  PITILESS_PONTIFF,
  TOKENS,
  VALUE,
  VANQUISHERS_BANNER,
  YAHENNI,
  isVampire,
  MASTER_OF_DARK_RITES,
} from './cards';
import { buildCandidates } from './candidates';
import { findOutlets, sacrificeCost, spareFodder } from './actions';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import { Answer } from '../../engine/game/answers';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import {
  upkeepOfCommonCards,
  upkeepTriggerOf,
} from '../../engine/card-rules/card-rules';
import { MulliganRule } from '../../engine/game/mulligan';
import { firstMax } from '../../engine/util/lists';
import { MULLIGAN } from './mulligan';

/** Where damage to an opponent comes from: attacking, drain triggers (and pings), or Evereth's explosion. */
export type DamageSource = 'combat' | 'drain' | 'explosion';

/** The permanents that can make themselves indestructible by sacrificing another creature, and that ability's name. */
const INDESTRUCTIBLE_ABILITIES: Record<string, string> = {
  [YAHENNI]: 'indestructible',
  [PITILESS_PONTIFF]: 'deathtouch and indestructible',
};

const ALTARS = ["Ashnod's Altar", 'Phyrexian Altar'];
/** The sacrificeCost of the dearest creature an Altar takes for mana: a token of power 1 at most (actions.ts). */
const MOST_WE_SACRIFICE_FOR_ALTAR_MANA = 16;

export class EdgarGame extends CreatureDeckGame {
  readonly values = VALUE;
  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? MULLIGAN : null;
  }
  override colors = ['W', 'B', 'R'];
  /** Phyrexian Altar's mana: black, the colour most of the deck's costs need. */
  override colourOfAnyColourMana(): 'B' {
    return 'B';
  }

  /** A pod: Evereth stays on the battlefield while the others may answer her last pump (see winAttempt). */
  explosionPending: Permanent | null = null;
  // ---- where the damage to the opponents came from (for --diag: how the deck wins)
  damageSource: DamageSource = 'drain';
  damageFromCombat = 0;
  damageFromDrains = 0;
  damageFromExplosion = 0;
  /** What dealt the damage that killed the last opponent. */
  winSource: DamageSource | null = null;
  // ---- measures for --diag (they change nothing in the game)
  permanentsAtTurnEnd: number[] = []; // nonland permanents (tokens too) at the end of turns 4-6
  override diag(): Record<string, number | null> {
    return {
      spent5: this.spentEnd[5] ?? null,
      spent6: this.spentEnd[6] ?? null,
      perms5: this.permanentsAtTurnEnd[5] ?? null,
      perms6: this.permanentsAtTurnEnd[6] ?? null,
      winSource:
        this.winSource === null
          ? null
          : { combat: 1, drain: 2, explosion: 3 }[this.winSource],
      damageFromCombat: this.damageFromCombat,
      damageFromDrains: this.damageFromDrains,
      damageFromExplosion: this.damageFromExplosion,
    };
  }

  // ================================================================ drains and life
  override damageOpponent(i: number, amount: number): number {
    const lost = super.damageOpponent(i, amount);
    // Evereth's death trigger (an engine card rule) is the explosion too
    const source =
      this.cardDealingDamage === EVERETH ? 'explosion' : this.damageSource;
    if (source === 'combat') this.damageFromCombat += lost;
    else if (source === 'explosion') this.damageFromExplosion += lost;
    else this.damageFromDrains += lost;
    if (this.winSource === null && this.hasWon()) this.winSource = source;
    return lost;
  }

  /** Runs something that deals damage with its source noted (for the win statistics). */
  withDamageSource(source: DamageSource, deal: () => void): void {
    const before = this.damageSource;
    this.damageSource = source;
    deal();
    this.damageSource = before;
  }

  override gainLife(amount: number): void {
    if (amount <= 0) return;
    super.gainLife(amount); // (counts lifeGainedThisTurn)
  }

  /** How many life points the opponents lose each time one of our creatures dies (a rough count of the drain engines). */
  drainPerDeath(): number {
    const alive = this.countOpponentsAlive();
    let drain = 0;
    for (const permanent of this.battlefield) {
      switch (permanent.card.name) {
        case 'Blood Artist':
        case 'Vengeful Bloodwitch':
        case 'Susurian Voidborn':
          drain += 1;
          break;
        case 'Cruel Celebrant':
          drain += alive;
          break;
        case 'Mayhem Devil':
          drain += 0.5; // only sacrifices
          break;
      }
    }
    return drain;
  }

  // ================================================================ Vampires
  vampires(): Permanent[] {
    return this.creatures().filter((permanent) => isVampire(permanent.card));
  }

  isEdgarAvailable(): boolean {
    return (
      this.isOnBattlefield(EDGAR) ||
      this.command.some((card) => card.name === EDGAR)
    );
  }

  // ================================================================ indestructible by sacrifice
  /** Yahenni ("sacrifice another creature") and Pitiless Pontiff ({1}, sacrifice another creature) become indestructible
   *  until end of turn: a destroy or damage effect misses them (exile and bounce do not). Only once a turn costs a
   *  sacrifice. Returns what saved the creature, or null. */
  override podShield(
    permanent: Permanent,
    answer: Answer | null = null,
  ): string | null {
    const shield = super.podShield(permanent, answer);
    if (shield) return shield;
    const isDestroyed =
      answer !== null && (answer.how ?? 'destroy') === 'destroy';
    return isDestroyed ? this.makeIndestructible(permanent) : null;
  }

  /** A wipe that destroys: the same, for Yahenni and Pontiff. A creature that dies anyway is the one sacrificed. */
  override podAnswerWipe(dying: Permanent[], destroys: boolean): Permanent[] {
    if (!destroys) return [];
    return dying.filter((creature) => this.makeIndestructible(creature));
  }

  private makeIndestructible(permanent: Permanent): string | null {
    const name = permanent.card.name;
    const abilityName = INDESTRUCTIBLE_ABILITIES[name];
    if (abilityName === undefined) return null;
    if (!this.battlefield.includes(permanent)) return null;
    if (this.podShielded.has(permanent)) return name; // already indestructible this turn
    const creatureToSacrifice = spareFodder(this, [permanent], true).find(
      (spare) => spare.card.isCreature,
    );
    if (
      !creatureToSacrifice ||
      !this.activateAbility(permanent, abilityName, [creatureToSacrifice])
    )
      return null;
    this.podShielded.add(permanent);
    this.say(
      `  ${name}: sacrifice ${creatureToSacrifice.card.name}, indestructible`,
    );
    return name;
  }

  // ================================================================ casting
  /** Herald's Horn and Vanquisher's Banner name Vampire. */
  override chosenCreatureType(_card: CardDef): string | null {
    return 'Vampire';
  }
  /** Eldrazi Monument and Master of Dark Rites eat the creature we can spare most (never Master itself; for the
   *  Master's mana, no mana source: the rest of the spell may need it). The Altars' mana (the planner's, to pay for a
   *  better play) takes only a cheap token, never a creature card. */
  override creatureToSacrificeFor(source: Permanent): Permanent | null {
    if (ALTARS.includes(source.card.name))
      return (
        spareFodder(this, [source], true).find(
          (spare) =>
            spare.card.isCreature &&
            sacrificeCost(this, spare) <= MOST_WE_SACRIFICE_FOR_ALTAR_MANA,
        ) ?? null
      );
    if (
      source.card.name !== ELDRAZI_MONUMENT &&
      source.card.name !== MASTER_OF_DARK_RITES
    )
      return super.creatureToSacrificeFor(source);
    const isForMastersMana = source.card.name === MASTER_OF_DARK_RITES;
    return (
      spareFodder(this, [source], true).find(
        (spare) =>
          spare.card.isCreature &&
          !(isForMastersMana && this.manaSourceKind(spare, true) !== null),
      ) ?? null
    );
  }

  // ================================================================ sacrifice, death and triggers
  override sacrifice(permanent: Permanent): void {
    if (!this.battlefield.includes(permanent)) return;
    super.sacrifice(permanent);
  }

  // ================================================================ turn steps
  override startTurn(): void {
    if (this.turn >= 4 && this.turn <= 6)
      this.permanentsAtTurnEnd[this.turn] = this.battlefield.filter(
        (permanent) => permanent.land === null,
      ).length;
    super.startTurn();
    this.explosionPending = null;
  }

  override upkeep(): void {
    if (this.pendingCrackback > 0) {
      this.loseLife(this.pendingCrackback);
      this.say(
        `crackback: we take ${this.pendingCrackback}, life ${this.myLife}`,
      );
    }
    this.pendingCrackback = 0;
    this.fogUsed = false;
    // the engine's upkeep cards (Twilight Prophet, Sorin, Eldrazi Monument...), Herald's Horn last
    upkeepOfCommonCards(
      this,
      (permanent) => permanent.card.name === HERALDS_HORN,
    );
    const heraldsHorn = this.findPermanent(HERALDS_HORN);
    if (heraldsHorn) upkeepTriggerOf(this, heraldsHorn);
  }

  /** The engine's end step triggers (Emeritus of Woe prepares again), then the kill check. */
  override endStep(): void {
    super.endStep();
    this.checkKill();
  }

  // ================================================================ combat
  override combat(): void {
    this.withDamageSource('combat', () => this.creatureCombat());
  }

  // ================================================================ tutors
  /** What we want most from the library: a missing drain engine or outlet first, lands while short of them. */
  tutorValue(card: CardDef): number {
    let value = this.battlefieldValue(card);
    if (card.land !== null) return this.manaSources() < 5 ? 70 : 10;
    const onBoardOrHand = (name: string) =>
      this.isOnBattlefield(name) ||
      this.hand.some((inHand) => inHand.name === name);
    if (onBoardOrHand(card.name)) value -= 60;
    const isDrainEngine = [
      'Blood Artist',
      'Cruel Celebrant',
      'Vengeful Bloodwitch',
      'Susurian Voidborn',
    ].includes(card.name);
    if (isDrainEngine && this.drainPerDeath() === 0) value += 20;
    if (card.name === EVERETH && findOutlets(this).length > 0) value += 10;
    return value;
  }

  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    _toTop: boolean,
    _spent: string | null = null,
  ): CardDef | null {
    const options = this.library.filter(allowed);
    return options.length
      ? firstMax(options, (card) => this.tutorValue(card))
      : null;
  }

  // ================================================================ the planner's score
  /** The planner's score: the engine's (damage, board, mana, cards, life) plus the drain engines, the Vampires,
   *  Edgar and the sacrifice outlets. */
  override positionValue(): number {
    if (this.died) return -5000;
    return (
      super.positionValue() +
      30 * this.drainPerDeath() +
      3 * this.vampires().length +
      (this.isOnBattlefield(EDGAR) ? 60 : 0) +
      8 * findOutlets(this).length
    );
  }

  /** A pod: the explosion is declared after Evereth was pumped (her ability uses the stack), with her still on the
   *  battlefield: an exile or bounce effect on her in response to the pump stops the win. Sacrificing her to an outlet
   *  is a cost and cannot be answered, and a destroy effect does not stop it (her dying is what makes her explode),
   *  so those are not used. A line that did not pump her has nothing to answer. */
  override winAttempt(): WinAttempt | null {
    const evereth = this.explosionPending;
    if (!evereth || !this.battlefield.includes(evereth)) return null;
    return { spells: [], perms: [EVERETH], backup: 0 };
  }

  override podCanTarget(permanent: Permanent, answer: Answer): boolean {
    if (permanent === this.explosionPending && answer.how === 'destroy')
      return false;
    return super.podCanTarget(permanent, answer);
  }

  /** The win was stopped: the explosion did not happen (the engine puts the life totals back). */
  override podWinStopped(): void {
    super.podWinStopped();
    this.explosionPending = null;
  }

  /** A pod: how close to winning the others think we are: Edgar out, a big Vampire board, drain engines and an outlet
   *  (Evereth's explosion). */
  override podClose(): number {
    let closeness = 0;
    if (this.isOnBattlefield(EDGAR)) closeness += 0.2;
    if (this.vampires().length >= 6) closeness += 0.2;
    closeness += Math.min(0.3, 0.1 * this.drainPerDeath());
    if (this.isOnBattlefield(EVERETH) && findOutlets(this).length > 1)
      closeness += 0.3;
    return Math.min(1, closeness);
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
