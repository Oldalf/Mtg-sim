/**
 * A game as the decks and the pod use it: GameCore (game-core.ts, the rules of one goldfish game) plus the pod parts:
 * combat against real opponents (blocks, attackers, fog), and interaction (removal, counterspells, answering a win,
 * the threat score). In a goldfish game none of this is used. See engine/pod/pod.ts for how the pod drives it.
 *
 * A deck subclasses Game. It may override the pod hooks too: evasion(), blockValue(), fogPrevent(), podClose(),
 * podShield(), winAttempt(), podWinStopped(), combatHit().
 */
import {
  Cost,
  CardDef,
  get as getCard,
  isBasicLand,
  isBlackCard,
} from '../cards/cards';
import {
  ANSWERS,
  Answer,
  KEY_SPELLS,
  PROTECTIONS,
  canAnswerAWin,
} from './answers';
import {
  annihilatorOf,
  attackDefenderTrigger,
  rulesOf,
  isOurSpellUncounterable,
  hasSplitSecond,
  type PermanentOfAnotherPlayer,
} from '../card-rules/card-rules';
import { GameCore } from './game-core';
import {
  answerWinWithGoldfishAnswers,
  drawGoldfishAnswersForCycle,
  hasGoldfishAnswers,
} from './goldfish-answers';
import { isTutor, protectionWeCouldCast } from './cedh-measures';
import {
  AnswerUsed,
  answerHitsPermanentTypes,
  answerHitsSpell,
  answerWinAttempt,
  castAnswerFromHand,
  dareWeCastAnswer,
  costOfAnswer,
  counterAbilitiesAgainst,
  getWhatRemovalGives,
  loseCardOurWinStoppedAt,
  removalTargets,
  removeOurPermanent,
  shieldFromRemoval,
  turnCounterspellAimedAtOurWin,
  canTurnEveryCounterspell,
  shieldPlayerFromTargeting,
  spendCountersAgainst,
  useCounterAbility,
} from './pod-answers';
import {
  attackInPod,
  attackOpponentForReal,
  attackWithCreaturesThatMustAttack,
  bestOpponentToAttack,
  castCreaturesAsBlockers,
  creaturesToKeepHome,
  damageOfBiggestAttackNextTurn,
  describeFighter,
  mayAttackOpponentInSlot,
  planAttackOn,
} from './pod-attacks';
import { markManaSourceUsed } from './mana-payment';
import {
  Arena,
  Evasion,
  Fighter,
  KillSearcher,
  OpponentLibrary,
  Permanent,
  Target,
  DeclaredWin,
  WinAttempt,
  Zone,
} from './game-types';

/** The counter weight a combo piece adds (podComboPieces): with 10 a mana value, a piece of 4 reaches the weight the
 *  others always counter at (counter_any, 85); a cheaper one is countered by a player who holds two counterspells
 *  and sees the caster as the biggest threat. */
const COMBO_PIECE_WEIGHT = 50;
/** The spell that starts our win (Underworld Breach cast for its loop): above counter_any (85), so the others counter it
 *  whenever they can, as they would the win itself. */
const WIN_START_WEIGHT = 100;

export abstract class Game<S = unknown> extends GameCore<S> {
  /** Set in a pod game: real opponents with real blockers. */
  arena: Arena | null = null;
  /** Set in a pod game: the name of each opponent, for the log. */
  opponentNames: string[] | null = null;

  override opponentName(slot: number): string {
    return this.opponentNames?.[slot] ?? super.opponentName(slot);
  }

  // ================================================================ the cEDH measures (cedh-measures.ts)
  /** Set by the runner for a --diag run of a deck with `cedhMeasures`; off, nothing below is recorded. */
  recordsCedhMeasures = false;
  /** How many protection cards we could cast together at the first win (0, 1 or 2), or null before it. */
  protectionAtWin: number | null = null;
  /** Per turn: 1 if we held protection we could cast at the end of our turn (before the opponents' end step), else
   *  0; no entry for a turn the game didn't reach the end of. An array, so the planner's copies don't share it. */
  interactionHeldUp: number[] = [];
  tutorsCast = 0;
  tutorsCastBeforeWin: number | null = null;

  override onFirstWin(): void {
    if (!this.recordsCedhMeasures) return;
    this.protectionAtWin = protectionWeCouldCast(this).length;
    this.tutorsCastBeforeWin = this.tutorsCast;
  }
  override onOurTurnEnds(): void {
    if (!this.recordsCedhMeasures) return;
    this.interactionHeldUp[this.turn] = protectionWeCouldCast(this, 1).length;
  }
  override onSpellCast(card: CardDef): void {
    if (this.recordsCedhMeasures && isTutor(card)) this.tutorsCast += 1;
  }
  /** The --diag rows of the cEDH measures (none unless recorded). */
  cedhDiag(): Record<string, number | null> {
    if (!this.recordsCedhMeasures) return {};
    const rows: Record<string, number | null> = {
      protectionAtWin: this.protectionAtWin,
      tutorsBeforeWin: this.tutorsCastBeforeWin,
      winsStopped: this.goldfishWinsStopped,
    };
    this.interactionHeldUp.forEach((held, turn) => {
      if (held !== undefined) rows[`heldUpOnTurn${turn}`] = held;
    });
    return rows;
  }
  override describeOpponentLife(): string {
    if (this.opponentNames === null) return super.describeOpponentLife();
    return this.opponentNames
      .map((name, slot) => `${name} ${this.life[slot]}`)
      .join(', ');
  }

  override podAllowsKill(): boolean {
    return !this.inArena() || this.arena!.go(this);
  }
  override podCounters(card: CardDef): boolean {
    if (isOurSpellUncounterable(this, card)) return false;
    if (hasSplitSecond(this, card)) return false;
    // Silence or Grand Abolisher: no one casts a counterspell; Veil of Summer: our spells can't be countered
    if (
      this.areOpponentsLockedOutOfSpells() ||
      this.turnOurSpellsCantBeCountered === this.turn
    )
      return false;
    return this.inArena() && this.arena!.counter(this, card);
  }
  override podBounceEveryPermanentOfColour(
    colour: 'W' | 'U' | 'B' | 'R' | 'G',
    sourceName: string,
  ): boolean {
    if (!this.inArena()) return false;
    this.arena!.bounceColour(this, colour, sourceName);
    return true;
  }
  override podTakeInitiative(): void {
    if (this.inArena()) this.arena!.takeInitiative(this);
  }
  /** In a pod: is the table in our turn (a planner copy's too)? */
  override isOurTurn(): boolean {
    if (!this.isPodGame()) return super.isOurTurn();
    return this.arena!.isTurnOf(this);
  }
  /** In a pod: the spells the player whose turn it is has cast this turn. */
  spellsCastInThisTurn(): number {
    return this.isPodGame() ? this.arena!.spellsCastInThisTurn() : 0;
  }
  override coloursOfOpponentsLands(): Set<string> | null {
    return this.isPodGame() ? this.arena!.coloursOfOpponentsLands(this) : null;
  }
  override podBecomeMonarch(): void {
    if (this.inArena()) this.arena!.becomeMonarch(this);
  }
  override podGoadBestCreature(): void {
    if (this.inArena()) this.arena!.goadBestCreature(this);
  }
  override podWeakenBestCreature(powerLoss: number): void {
    if (this.inArena()) this.arena!.weakenBestCreature(this, powerLoss);
  }
  override podShrinkCreatures(
    amount: number,
    includeOwn: boolean,
    except: Permanent | null,
    sourceName: string,
  ): void {
    if (this.inArena())
      this.arena!.shrinkCreatures(this, amount, includeOwn, except, sourceName);
  }
  override podSnipeUpTo(
    answer: Answer,
    sourceName: string,
    count: number,
    minimumValue: number,
  ): number {
    if (!this.inArena()) return 0;
    for (let i = 0; i < count; i++)
      if (!this.arena!.snipe(this, answer, sourceName, minimumValue)) return i;
    return count;
  }
  override podGoadEachOpponentsCreatures(): void {
    if (!this.inArena()) return;
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot)) this.arena!.goadCreatures(this, slot);
  }
  override podGoadStrongestOpponentsCreatures(): void {
    if (!this.inArena()) return;
    let target: number | null = null;
    let mostPower = 0;
    for (let slot = 0; slot < this.life.length; slot++) {
      if (!this.isOpponentAlive(slot)) continue;
      const power = this.arena!.board(this, slot).reduce(
        (total, creaturePower) => total + creaturePower,
        0,
      );
      if (target === null || power > mostPower) {
        target = slot;
        mostPower = power;
      }
    }
    if (target !== null) this.arena!.goadCreatures(this, target);
  }
  override cardsAndPermanentsOfOpponent(slot: number): number {
    if (!this.inArena()) return super.cardsAndPermanentsOfOpponent(slot);
    return (
      this.arena!.handSize(this, slot) + this.arena!.board(this, slot).length
    );
  }
  override podBounceEveryOpponentsCreatures(sourceName: string): void {
    if (this.inArena()) this.arena!.bounceAllCreatures(this, sourceName);
  }
  override creatureCardsOfOpponentGraveyard(slot: number): CardDef[] {
    return this.inArena()
      ? this.arena!.creatureCardsOfGraveyard(this, slot)
      : [];
  }
  override opponentCreaturePower(slot: number): number {
    if (!this.inArena()) return 0;
    return this.arena!.board(this, slot).reduce(
      (total, power) => total + power,
      0,
    );
  }
  override opponentCreatureCount(slot: number): number {
    return this.inArena() ? this.arena!.board(this, slot).length : 0;
  }
  override cardsInOpponentHand(slot: number): number {
    return this.inArena() ? this.arena!.handSize(this, slot) : 0;
  }
  override opponentSacrificesCreature(slot: number, sourceName: string): void {
    if (this.inArena())
      this.arena!.sacrificeOneOpponentsCreature(this, slot, sourceName);
  }
  override opponentDiscards(
    slot: number,
    count: number,
    sourceName: string,
  ): CardDef[] {
    return this.inArena()
      ? this.arena!.discardOneOpponentsCards(this, slot, count, sourceName)
      : [];
  }
  /** A pod: the real hand. */
  override opponentDiscardsCardWeChoose(
    slot: number,
    isAllowed: (card: CardDef) => boolean,
    sourceName: string,
  ): CardDef | null {
    if (this.inArena())
      return this.arena!.discardOneOpponentsCardWeChoose(
        this,
        slot,
        isAllowed,
        sourceName,
      );
    // the interactive goldfish: its hand is the answers it holds (the first counterspell, else the first answer)
    const held = this.goldfishAnswers.filter((name) =>
      isAllowed(getCard(name)),
    );
    const name =
      held.find((answerName) => ANSWERS[answerName]?.kind === 'counter') ??
      held[0];
    if (name === undefined) return null;
    this.goldfishAnswers.splice(this.goldfishAnswers.indexOf(name), 1);
    return getCard(name);
  }
  /** Prefers a card that could answer our win (a counterspell, instant removal), then the most expensive. */
  override cardToTakeFromOpponentHand(candidates: CardDef[]): CardDef {
    const answers = candidates.filter((card) => {
      const answer = this.answer(card);
      return !!answer && canAnswerAWin(answer);
    });
    return super.cardToTakeFromOpponentHand(
      answers.length ? answers : candidates,
    );
  }
  override opponentsShuffleHandsAndGraveyardsAndDraw(count: number): void {
    if (this.inArena())
      this.arena!.shuffleOpponentsHandsAndGraveyardsAndDraw(this, count);
    else super.opponentsShuffleHandsAndGraveyardsAndDraw(count);
  }
  override podEdict(nontoken: boolean, greatestPower = false): void {
    if (this.inArena()) this.arena!.edict(this, nontoken, greatestPower);
  }
  /** (a planner copy asks too: its candidates must match the real game's) */
  override podHasRemovalTarget(answer: Answer, minimumValue = 0): boolean {
    return (
      this.isPodGame() &&
      this.arena!.hasRemovalTarget(this, answer, minimumValue)
    );
  }
  override podSnipe(answer: Answer, sourceName: string): void {
    if (this.inArena()) this.arena!.snipe(this, answer, sourceName);
  }
  override podFightBestCreature(fighter: Permanent, sourceName: string): void {
    if (this.inArena())
      this.arena!.fightBestCreature(this, fighter, sourceName);
  }
  override podCreaturesShrinkWouldKill(amount: number): number {
    return this.inArena()
      ? this.arena!.creaturesShrinkWouldKill(this, amount)
      : 0;
  }
  override podStopBestCreatureAttackingUs(): void {
    if (this.inArena()) this.arena!.stopBestCreatureAttackingUs(this);
  }
  override podExileTopCards(slot: number, count: number): void {
    if (this.inArena()) this.arena!.exileTopCards(this, slot, count);
  }
  /** A pod: the real library. A planner's copy may not touch it (another player's cards): it counts one card off. */
  override exileFromOpponentLibraryUntilNonland(slot: number): CardDef | null {
    if (this.inArena()) return this.arena!.exileUntilNonland(this, slot);
    if (!this.isPodGame())
      return super.exileFromOpponentLibraryUntilNonland(slot);
    this.millOpponent(slot, 1);
    return null;
  }
  override isCardInOpponentsExile(slot: number, card: CardDef): boolean {
    return !this.inArena() || this.arena!.isInExile(this, slot, card);
  }
  override takeFromOpponentsExile(
    slot: number,
    card: CardDef,
  ): GameCore<unknown> | null {
    return this.inArena() ? this.arena!.takeFromExile(this, slot, card) : null;
  }
  override opponentLibraries(): OpponentLibrary[] {
    return this.isPodGame() ? this.arena!.opponentLibraries(this) : [];
  }
  override takeFromOpponentsLibrary(
    slot: number,
    card: CardDef,
    source: string,
  ): void {
    if (this.inArena()) this.arena!.takeFromLibrary(this, slot, card, source);
  }
  override greatestManaValueInExile(): number {
    return this.inArena()
      ? this.arena!.greatestManaValueInExile(this)
      : super.greatestManaValueInExile();
  }
  override podManifestFromHand(slot: number, count: number): number {
    return this.inArena()
      ? this.arena!.manifestFromHand(this, slot, count)
      : super.podManifestFromHand(slot, count);
  }
  override podDestroyTappedCreatures(): number {
    return this.inArena() ? this.arena!.destroyTappedCreatures(this) : 0;
  }
  override podDestroySmallPermanents(maximumManaValue: number): number {
    return this.inArena()
      ? this.arena!.destroySmallPermanents(this, maximumManaValue)
      : 0;
  }
  override podEachOpponentPutsPermanentFromHand(sourceName: string): number {
    return this.inArena()
      ? this.arena!.eachOpponentPutsPermanentFromHand(this, sourceName)
      : 0;
  }
  override podEachOpponentReanimates(sourceName: string): number {
    return this.inArena()
      ? this.arena!.eachOpponentReanimates(this, sourceName)
      : 0;
  }
  override podDamagePermanents(
    count: number,
    damage: number,
    sourceName: string,
  ): void {
    if (this.inArena())
      this.arena!.damagePermanents(this, count, damage, sourceName);
  }
  override opponentControls(cardName: string): boolean {
    return this.arena !== null && this.arena.opponentControls(this, cardName);
  }
  override eachOpponentDraws(count: number): void {
    if (this.inArena()) this.arena!.eachDraws(this, count);
    else if (!this.isPodGame()) super.eachOpponentDraws(count);
  }
  override podAnnounceCardDrawn(): void {
    if (this.inArena()) this.arena!.announceCardDrawn(this);
  }
  override opponentCardsDrawnThisTurn(slot: number): number {
    return this.isPodGame()
      ? this.arena!.cardsDrawnThisTurnBy(this, slot)
      : super.opponentCardsDrawnThisTurn(slot);
  }
  override opponentDraws(slot: number, count: number): void {
    if (this.inArena()) this.arena!.opponentDraws(this, slot, count);
    else if (!this.isPodGame()) super.opponentDraws(slot, count);
  }
  override lastOpponentTutorsToTop(): void {
    if (this.inArena()) this.arena!.lastOpponentTutorsToTop(this);
  }
  override podAnnounceCast(card: CardDef): void {
    if (this.inArena()) this.arena!.announceCast(this, card);
  }
  override podAnnounceDeath(permanent: Permanent): void {
    if (this.inArena()) this.arena!.announceDeath(this, permanent);
  }
  override podAnnounceSacrifice(permanent: Permanent): void {
    if (this.inArena()) this.arena!.announceSacrifice(this, permanent);
  }
  override otherPlayersPermanentsAffectingUs(): PermanentOfAnotherPlayer[] {
    return this.arena?.permanentsAffectingOtherPlayers(this) ?? [];
  }
  override opponentsCreatures(): PermanentOfAnotherPlayer[] {
    return this.arena?.creaturesOfOtherPlayers(this) ?? [];
  }
  override otherPlayersStaxPermanents(): PermanentOfAnotherPlayer[] {
    return this.arena?.staxPermanentsOfOtherPlayers(this) ?? [];
  }
  override podGiveExiledCard(
    taker: GameCore<unknown>,
    card: CardDef,
    source: string,
  ): void {
    if (this.inArena())
      this.arena!.giveExiledCard(this, taker as Game<unknown>, card, source);
  }
  override podAnnounceDiscards(count: number): void {
    if (this.inArena() && count > 0) this.arena!.announceDiscards(this, count);
  }
  override podAnnounceCreatureEnters(permanent: Permanent): void {
    if (this.inArena()) this.arena!.announceCreatureEnters(this, permanent);
  }
  override greatestPowerAmongOtherPlayersCreatures(): number {
    if (this.arena === null) return -Infinity;
    const powers: number[] = [];
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot))
        powers.push(...this.arena.board(this, slot));
    return Math.max(...powers);
  }
  override podAnnounceLibrarySearch(): void {
    if (this.inArena()) this.arena!.announceLibrarySearch(this);
  }
  override podAnswersWin(): boolean {
    if (this.inArena()) return this.arena!.answerWin(this);
    // the interactive goldfish (goldfish-answers.ts): not in a pod, not in the planner's look-ahead games
    return (
      this.arena === null &&
      !this.inRollout &&
      hasGoldfishAnswers(this) &&
      answerWinWithGoldfishAnswers(this)
    );
  }
  override drawGoldfishOpponentsAnswers(): void {
    drawGoldfishAnswersForCycle(this);
  }

  // ================================================================ pod combat (real opponents; see engine/pod/pod.ts)
  /** Are we the real game of a player in a pod (not a planner copy, not a goldfish game)? */
  override inArena(): boolean {
    return this.arena !== null && !this.inRollout && this.arena.real(this);
  }
  /** Is this a pod game, the real one or a planner's copy of it? Candidates and card values that differ in a pod ask
   *  this, not inArena: a planner copy must list the same candidates in the same order as the real game. Effects on
   *  the other players happen only in the real game (inArena). */
  override isPodGame(): boolean {
    return this.arena !== null;
  }
  /** How this attacker gets past blockers: flying (its card or a keyword from our cards), only legendary blockers
   *  (Midnight Pathlighter, for a creature that doesn't fly), or whatever else makes it evasive(). Decks override it
   *  (or evasive()). */
  evasion(permanent: Permanent): Evasion {
    const fliesNow = this.fliesNow(permanent);
    if (
      !fliesNow &&
      !this.hasOwnKeyword(permanent, 'unblockable') &&
      this.areOurCreaturesBlockedOnlyByLegendary()
    )
      return 'legendary';
    if (!this.evasive(permanent)) return 'none';
    return fliesNow ? 'flying' : 'unblockable';
  }
  /** What we'd pay to keep this creature: decides which creatures trade or chump block. */
  blockValue(permanent: Permanent): number {
    return (
      (permanent.token ? 5 : 10 + 10 * permanent.card.manaValue) +
      (this.isCommander(permanent) ? 100 : 0)
    );
  }
  fighter(
    permanent: Permanent,
    powerOf?: (otherPermanent: Permanent) => number,
    toughnessOf?: (otherPermanent: Permanent) => number,
  ): Fighter {
    return describeFighter(this, permanent, powerOf, toughnessOf);
  }
  /** Our untapped creatures, as blockers (a summoning-sick creature can block). */
  blockers(): Fighter[] {
    return this.creatures()
      .filter((permanent) => !permanent.tapped)
      .map((permanent) => this.fighter(permanent));
  }
  /** We are about to take this much combat damage: prevent all combat damage this turn (a fog)? Returns true if we did.
   *  A shield until our next turn (Morningtide's Light) prevents it; a deck adds its own fogs. */
  fogPrevent(_dmg: number, _lethal: boolean): boolean {
    return this.isDamageToUsPreventedUntilOurTurn;
  }

  /** Attack opponent `slot` for real: blockers are declared, creatures die, the damage that connects is dealt. */
  strike(
    slot: number,
    attackers: Permanent[],
    powerOf?: (permanent: Permanent) => number,
    toughnessOf?: (permanent: Permanent) => number,
  ): { damage: number; connected: Permanent[] } {
    for (const attacker of attackers)
      attackDefenderTrigger(this, attacker, slot);
    // annihilator: the defending player sacrifices that many permanents, before blocks
    for (const attacker of attackers) {
      const sacrifices = annihilatorOf(this, attacker);
      if (sacrifices > 0)
        this.arena!.annihilate(this, slot, sacrifices, attacker.card.name);
    }
    return attackOpponentForReal(this, slot, attackers, powerOf, toughnessOf);
  }

  /** Combat damage our creatures deal to opponent `slot` (a deck may replace it: The Mindskinner). */
  combatHit(slot: number, damage: number): void {
    this.dealCombatDamageToOpponent(slot, damage);
  }

  /** The attackers worth sending at opponent `slot`, and what the attack would do. An attacker stays home if it
   *  would be blocked without killing its blocker, or would die for less than it kills; a lethal attack sends everything. */
  planAttack(
    slot: number,
    pool: Permanent[],
    powerOf?: (permanent: Permanent) => number,
    toughnessOf?: (permanent: Permanent) => number,
  ): { attackers: Permanent[]; score: number; damage: number } {
    return planAttackOn(this, slot, pool, powerOf, toughnessOf);
  }

  /** The opponent to attack with these creatures (the attack that does the most; a kill first), or null if no attack is worth it.
   *  `prefer` adds to an opponent's score. */
  pickDefender(
    pool: Permanent[],
    prefer?: (slot: number) => number,
  ): { slot: number; attackers: Permanent[] } | null {
    return bestOpponentToAttack(this, pool, prefer);
  }

  /** Creatures to keep home as blockers: enough that the biggest board among the opponents can't kill us next turn
   *  (each blocker stops their biggest attacker). None if we couldn't stop it anyway. */
  homeGuard(
    pool: Permanent[],
    powerOf: (permanent: Permanent) => number,
  ): Set<Permanent> {
    return creaturesToKeepHome(this, pool, powerOf);
  }

  /** The creatures that attacked this turn (vigilance ones stay untapped, so tapped doesn't tell). */
  attackersThisTurn = new Set<Permanent>();

  /** Must this creature attack this combat if able ("attacks each combat if able", Thantis, goad)? */
  mustAttack(creature: Permanent): boolean {
    return this.arena!.mustAttack(this, creature);
  }

  /** May this creature attack opponent `slot`? A goaded creature attacks a player who goaded it only when it can
   *  attack no one else (rule 701.15b). */
  mayAttackOpponent(creature: Permanent, slot: number): boolean {
    return mayAttackOpponentInSlot(this, creature, slot);
  }

  /** After our combat: creatures that must attack and weren't sent attack now (the deck's own combat left them home). */
  override attackWithForcedCreatures(): void {
    attackWithCreaturesThatMustAttack(this);
  }

  /** Pod combat for a group of our creatures: choose the opponent and the attackers, attack, deal the damage.
   *  Creatures that must attack always go, and a goaded one avoids its goaders if it can. */
  override arenaCombat(
    pool: Permanent[],
    powerOf?: (permanent: Permanent) => number,
    toughnessOf?: (permanent: Permanent) => number,
  ): void {
    attackInPod(this, pool, powerOf, toughnessOf);
  }

  /** A pod, after our second main phase: if the biggest opposing board would leave us at config.chump_life (10) or less next turn
   *  even with our untapped creatures blocking, cast creatures from hand as blockers, cheapest first (decks built against
   *  goldfish opponents never do this on their own). */
  override podDefence(): void {
    castCreaturesAsBlockers(this);
  }

  /** A pod: does any living opponent control a creature? */
  opponentsHaveCreatures(): boolean {
    if (this.arena === null) return false;
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot) && this.arena.board(this, slot).length)
        return true;
    return false;
  }
  /** A pod: the damage the biggest opposing board could deal us next turn, each untapped creature of ours blocking one
   *  of its biggest attackers. */
  biggestAttackNextTurn(): number {
    return damageOfBiggestAttackNextTurn(this);
  }

  /** An opponent cast this spell and we hold a counterspell for it: do we counter it? By default, a spell worth
   *  counterAnyWeight always, one worth counterAtWeight when its caster is the biggest threat and we hold two
   *  counterspells. A deck may counter more (Gale, when it is in danger). */
  podWantsToCounter(
    _spell: CardDef,
    weight: number,
    casterIsBiggestThreat: boolean,
    counterspellsHeld: number,
    settings: { counterAtWeight: number; counterAnyWeight: number },
  ): boolean {
    if (weight < settings.counterAtWeight) return false;
    return (
      weight >= settings.counterAnyWeight ||
      (casterIsBiggestThreat && counterspellsHeld >= 2)
    );
  }

  // ================================================================ pod interaction (answers; see engine/game/answers.ts and engine/pod/pod.ts)
  /** Opponents' life / library / poison just before our combo was applied (a deck sets it): put back if the win is stopped. */
  podPre: [number[], number[], number[]] | null = null;
  /** Our win is about to be applied: keep the opponents' life, libraries and poison to put back if it is stopped. */
  saveOpponentsBeforeWin(): void {
    this.podPre = [
      this.life.slice(),
      this.opponentLibrarySizes.slice(),
      this.poison.slice(),
    ];
  }
  /** The counterspells in hand we could cast against an answer to our win (a winAttempt's backup). */
  counterspellsWeCanCast(): CardDef[] {
    return this.hand.filter((card) => {
      const answer = this.answer(card);
      return answer?.kind === 'counter' && this.canCastAnswer(card);
    });
  }
  /** A protection spell in hand we can pay for (Silence, Veil of Summer...): cast before the win, or undefined. */
  protectionSpellWeCanCast(): string | undefined {
    return Object.keys(PROTECTIONS).find((name) =>
      this.hand.some(
        (card) =>
          card.name === name && this.canPay(this.effectiveCost(card), true),
      ),
    );
  }
  /** The interactive goldfish (goldfish-answers.ts): the answers the goldfish opponents hold, the state of their own
   *  random numbers, the part of an answer drawn so far, and whether the opening hands' answers were dealt. */
  goldfishAnswers: string[] = [];
  goldfishAnswerState = 0;
  goldfishAnswerCredit = 0;
  areGoldfishAnswersDealt = false;
  /** How many of our win attempts the goldfish answers stopped (a --diag measure of the cEDH decks). */
  goldfishWinsStopped = 0;

  /** A loop win we declared, or null: winAttempt() names its pieces, podWinStopped() clears it. It holds for the
   *  turn it was declared in (currentDeclaredWin): a line that fell short is not answered at a later win. */
  declaredWin: DeclaredWin | null = null;
  private declaredWinTurn = 0;
  currentDeclaredWin(): DeclaredWin | null {
    return this.declaredWinTurn === this.turn ? this.declaredWin : null;
  }
  /** We declare a loop win: the opponents' totals are kept (saveOpponentsBeforeWin) and its pieces recorded. The deck
   *  then applies the win. */
  declareWin(win: DeclaredWin): void {
    this.saveOpponentsBeforeWin();
    this.declaredWin = win;
    this.declaredWinTurn = this.turn;
  }
  /** The declared win's attempt, with its pieces cast this turn named as spells too (a counterspell could have met
   *  them), or null. */
  declaredWinWithPiecesCastThisTurn(): WinAttempt | null {
    const win = this.currentDeclaredWin();
    if (!win) return null;
    const castThisTurn = this.spellNamesCastThisTurn();
    return {
      ...win,
      // the pieces cast this turn, and every spell cast during the win (Saw in Half is not a piece that stays out)
      spells: [
        ...win.perms.filter(
          (name) => castThisTurn.includes(name) || win.spells.includes(name),
        ),
        ...win.spells.filter((name) => !win.perms.includes(name)),
      ],
      backup: this.counterspellsWeCanCast().length,
    };
  }
  /** We say we have won (takeTurn() returned true): what could the others answer? null = nothing (the damage is done).
   *  A declared win names its pieces; our backup is the counterspells in hand we could cast. */
  winAttempt(): WinAttempt | null {
    const win = this.currentDeclaredWin();
    if (!win) return null;
    return {
      ...win,
      backup: this.counterspellsWeCanCast().length,
    };
  }
  /** Do a permanent of ours (Teferi, Time Raveler; Grand Abolisher) or a spell cast this turn (Silence) stop the
   *  opponents casting spells while we act? */
  areOpponentsLockedOutOfSpells(): boolean {
    return (
      this.turnOpponentsCantCastSpells === this.turn ||
      this.battlefield.some((permanent) => {
        const rules = rulesOf(permanent.card);
        return (
          rules?.opponentsCastOnlyAsSorceries ||
          rules?.opponentsCantCastSpellsOnOurTurn
        );
      })
    );
  }
  /** Did we sacrifice Ranger-Captain of Eos this turn: the opponents can't cast noncreature spells (counterspells,
   *  removal)? */
  areOpponentsLockedOutOfNoncreatureSpells(): boolean {
    return this.turnOpponentsCantCastNoncreatureSpells === this.turn;
  }
  /** Did we cast Orim's Chant this turn (one opponent can't cast spells; a pod picks the one holding the most
   *  interaction, the goldfish table has no single opponent to stop)? */
  isOneOpponentLockedOutOfSpells(): boolean {
    return this.turnOneOpponentCantCastSpells === this.turn;
  }
  /** Did we cast Veil of Summer this turn: blue and black answers can't counter our spells or target our permanents? */
  areBlueAndBlackAnswersStopped(): boolean {
    return this.turnBlueAndBlackAnswersAreStopped === this.turn;
  }
  /** What this card answers in a pod (null = it isn't interaction). */
  answer(card: CardDef): Answer | null {
    return ANSWERS[card.name] ?? null;
  }
  answerCost(card: CardDef): Cost {
    return costOfAnswer(this, card);
  }
  /** Can we cast this answer now: its cost paid, and no stax piece stopping it (a Vexing Bauble and Pact of Negation)? */
  canCastAnswer(card: CardDef): boolean {
    const cost = this.answerCost(card);
    return (
      this.isSpellAllowedByStax(card, cost, true) &&
      this.canPay(cost, true) &&
      dareWeCastAnswer(this, card)
    );
  }
  /** Daze's other cost: an Island we control returns to hand (a tapped one first), or null. */
  islandToReturnForDaze(): Permanent | null {
    const islands = this.battlefield.filter((permanent) =>
      this.islandTyped(permanent),
    );
    return islands.find((island) => island.tapped) ?? islands[0] ?? null;
  }
  /** Force of Will's and Snapback's other cost: a blue card from hand to exile (the least wanted), or null. */
  blueCardToPitch(pitchSpell: CardDef): CardDef | null {
    return this.leastWantedCardToExile(pitchSpell, (card) => card.isBlue);
  }
  /** Another card of our hand that `isAllowed` accepts, the least wanted, to exile for an other cost; or null. */
  leastWantedCardToExile(
    pitchSpell: CardDef,
    isAllowed: (card: CardDef) => boolean = () => true,
  ): CardDef | null {
    const cards = this.hand.filter(
      (card) => card !== pitchSpell && isAllowed(card),
    );
    return cards.length
      ? cards.reduce((least, card) =>
          this.cardValue(card) < this.cardValue(least) ? card : least,
        )
      : null;
  }
  /** Mana to leave untapped on our own turn for the cheapest instant-speed answer in hand (from round config.hold_from, default 5). */
  override podReserve(): number {
    if (!this.isHoldingManaForAnswers()) return 0;
    return this.cheapestAnswerManaValue();
  }
  /** The mana value of the cheapest instant-speed answer in hand (not a wipe), or 0 without one. */
  cheapestAnswerManaValue(): number {
    let best = 0;
    for (const card of this.hand) {
      const answer = this.answer(card);
      if (!answer || !canAnswerAWin(answer)) continue;
      const manaValue = this.answerCost(card).manaValue;
      if (best === 0 || manaValue < best) best = manaValue;
    }
    return best;
  }
  /** Do we keep mana open on our own turn for an instant-speed answer? (Not in a goldfish game, not before round
   *  config.hold_from.) */
  isHoldingManaForAnswers(): boolean {
    return (
      this.podHold &&
      this.inArena() &&
      this.config.pod_answers !== false &&
      this.turn >= ((this.config.hold_from as number) ?? 5)
    );
  }
  /** Cast an answer from hand: pay for it, put it into the graveyard. False if we can't. */
  podCast(card: CardDef): boolean {
    return castAnswerFromHand(this, card);
  }
  static spellOk(answer: Answer, card: CardDef): boolean {
    return answerHitsSpell(answer, card);
  }
  static permOk(answer: Answer, types: Set<string>): boolean {
    return answerHitsPermanentTypes(answer, types);
  }
  /** Answer a win attempt of `owner` at instant speed with up to `need` cards from hand (they are cast). A removal spell needs
   *  a legal target (type, "nonblack" and the like, hexproof); a shield of the owner's (Kira...) may counter it: then it is
   *  spent for nothing (listed with `shield`) and the next answer may try again. */
  podRespond(
    winAttempt: WinAttempt,
    need: number,
    owner: Game<unknown>,
    isLastResort = false,
  ): AnswerUsed[] {
    return answerWinAttempt(this, winAttempt, need, owner, isLastResort);
  }
  /** Our permanents whose counter ability (BOARD_COUNTERS) can counter this spell now. */
  boardCountersAgainst(spell: CardDef): Permanent[] {
    return counterAbilitiesAgainst(this, spell);
  }
  /** Uses a permanent's counter ability: pays it, then sacrifices the permanent or returns a land (a tapped one
   *  first) to hand, and tells our "counters a spell" triggers (Baral) which spell it countered. False if it can't be
   *  paid. */
  useBoardCounter(permanent: Permanent, countered: CardDef): boolean {
    if (!useCounterAbility(this, permanent)) return false;
    this.weCounteredSpellWithAbility(countered);
    return true;
  }
  /** May an opponent's removal spell target this permanent of ours? (Hexproof, shroud, the spell's own limits.) */
  podCanTarget(permanent: Permanent, answer: Answer): boolean {
    if (this.config.pod_legal === false) return true; // (a check: every permanent is a legal target)
    if (
      this.hasOwnKeyword(permanent, 'shroud') ||
      (this.hasOwnKeyword(permanent, 'hexproof') &&
        !/hexproof from/i.test(permanent.card.oracle))
    )
      return false;
    if (
      answer.maxManaValue !== undefined &&
      permanent.card.manaValue > answer.maxManaValue
    )
      return false;
    if (
      answer.maxToughness !== undefined &&
      this.toughness(permanent) > answer.maxToughness
    )
      return false;
    if (answer.colour === 'blue' && !permanent.card.isBlue) return false;
    for (const x of answer.not ?? []) {
      if (x === 'basic' && isBasicLand(permanent.card)) return false;
      if (x === 'artifact' && permanent.card.types.has('artifact'))
        return false;
      if (x === 'black' && isBlackCard(permanent.card)) return false;
      if (x === 'counters' && permanent.counters !== 0) return false;
    }
    return true;
  }
  /** Creatures we already protected this turn (Kira counters only the first spell aimed at each creature). */
  podShielded = new Set<Permanent>();
  /** This turn we keep mana up for an answer (the pod decides it each turn: --set hold_chance, default always). */
  podHold = true;
  /** An opponent aims a spell at this permanent of ours: do we counter it? Kira, Great Glass-Spinner (the first time each
   *  creature is targeted each turn), Soratami Rainshaper ({3} and a land back to hand: shroud), Siren Stormtamer ({U},
   *  sacrifice it). `answer` is the removal, when there is one. Returns the card that did it. */
  podShield(permanent: Permanent, answer: Answer | null = null): string | null {
    if (rulesOf(permanent.card)?.hasUnpayableWard)
      return `${permanent.card.name}'s ward`;
    return shieldFromRemoval(this, permanent, answer);
  }
  /** An opponent's spell or ability `sourceName` targets us and would take `lifeLoss` life: do we counter it (Siren
   *  Stormtamer)? Returns the card that did it. */
  podShieldPlayer(sourceName: string, lifeLoss: number): string | null {
    return shieldPlayerFromTargeting(this, sourceName, lifeLoss);
  }
  /** Could we counter a spell or ability that targets us (a Siren Stormtamer on the battlefield)? */
  podCanShieldPlayer(): boolean {
    return (
      this.config.pod_legal !== false &&
      this.isOnBattlefield('Siren Stormtamer')
    );
  }
  /** Our spell or ability that targets opponent `slot`: does that player counter it? Only in a real game (a planner
   *  copy must not make the real player sacrifice its Stormtamer). */
  override isTargetingCountered(
    slot: number,
    sourceName: string,
    lifeLoss: number,
  ): boolean {
    const arena = this.arena;
    return (
      !!arena &&
      arena.real(this) &&
      // a split second spell: Siren Stormtamer's ability can't be activated in response
      !hasSplitSecond(this, getCard(sourceName)) &&
      arena.counterTargetingPlayer(this, slot, sourceName, lifeLoss)
    );
  }
  /** A board wipe is about to take these creatures of ours (all that it kills, the caster's own wipe too; `destroys`:
   *  it destroys them, so indestructible helps). A deck may answer at instant speed, e.g. by blinking them (what has
   *  left the battlefield is not hit). Returns the creatures that survive the wipe. */
  podAnswerWipe(_dying: Permanent[], _destroys: boolean): Permanent[] {
    return [];
  }
  /** One of our permanents was removed by this answer: what we get for it (a 3/3, a basic land, life, a 2/2). */
  podGet(permanent: Permanent, answer: Answer): void {
    getWhatRemovalGives(this, permanent, answer);
  }
  /** Removed by an opponent's answer: off the battlefield, and the owner gets what the card gives. */
  podSuffer(permanent: Permanent, answer: Answer): void {
    if (!this.battlefield.includes(permanent)) return;
    this.podRemove(permanent, answer.how ?? 'destroy');
    this.podGet(permanent, answer);
  }
  /** One of our permanents is removed by an opponent. A commander goes back to the command zone (the tax counts its casts). */
  podRemove(permanent: Permanent, how: string): void {
    removeOurPermanent(this, permanent, how);
  }
  /** Tap n of our untapped mana sources (mana spent on something that was answered). Treasures are left alone. */
  tapMana(amount: number): void {
    for (const permanent of this.battlefield)
      if (
        amount > 0 &&
        !permanent.tapped &&
        !this.isExpendableManaSource(permanent) &&
        this.manaSourceKind(permanent)
      ) {
        markManaSourceUsed(permanent);
        amount--;
      }
  }
  /** Our win was stopped at this card: it is gone from wherever it is. A countered spell goes to the graveyard (exile if it
   *  was cast from there) and its mana is spent; a removed permanent is destroyed / exiled / bounced (a commander goes to
   *  the command zone). The turn goes on. */
  podLose(name: string, how: string, answer?: Answer): void {
    loseCardOurWinStoppedAt(this, name, how, answer);
  }
  /** After our win was stopped: the opponents' totals go back to before the combo. Decks add their own flags. */
  podWinStopped(): void {
    this.wonTheGameBy = null; // the win piece was removed in response
    this.declaredWin = null;
    if (this.podPre) {
      [this.life, this.opponentLibrarySizes, this.poison] = [
        this.podPre[0].slice(),
        this.podPre[1].slice(),
        this.podPre[2].slice(),
      ];
      this.podPre = null;
    }
  }
  /** An opponent's counterspell is aimed at a spell of our win: Deflecting Swat or Redirect Lightning in hand turns
   *  it (pod-answers.ts). Returns the card cast, or null. */
  podTurnCounterspell(counterspell: Answer): string | null {
    return turnCounterspellAimedAtOurWin(this, counterspell);
  }
  /** Could our Deflecting Swats and Redirect Lightnings turn every one of these answers? (pod-answers.ts) */
  podCanTurnEveryCounterspell(answers: Answer[]): boolean {
    return canTurnEveryCounterspell(this, answers);
  }
  /** Our answers were answered back (we went for the win with backup): n counterspells in hand are spent. */
  podBurnCounters(against: string[]): string[] {
    return spendCountersAgainst(this, against);
  }
  /** The pieces of our combo (a cEDH deck): the others know the deck and counter them as they are cast (podWeight). */
  readonly podComboPieces: readonly string[] = [];
  /** True while we cast the spell that starts our win (castAsTheStartOfOurWin). */
  isCastingTheStartOfOurWin = false;
  /** Casts the spell that starts our win (Underworld Breach for its loop, the piece that completes an endless loop):
   *  a pod counters it as it would the win. */
  castAsTheStartOfOurWin(cast: () => boolean): boolean {
    this.isCastingTheStartOfOurWin = true;
    try {
      return cast();
    } finally {
      this.isCastingTheStartOfOurWin = false;
    }
  }
  /** How much the others want to counter this spell of ours: mana value x 10, +30 for a commander, + the card's key
   *  bonus, + COMBO_PIECE_WEIGHT for a piece of our combo, + WIN_START_WEIGHT for the spell that starts our win. */
  podWeight(card: CardDef): number {
    return (
      (this.isCastingTheStartOfOurWin ? WIN_START_WEIGHT : 0) +
      10 * card.manaValue +
      (this.commanderNames.includes(card.name) ? 30 : 0) +
      (KEY_SPELLS[card.name] ?? 0) +
      (this.podComboPieces.includes(card.name) ? COMBO_PIECE_WEIGHT : 0)
    );
  }
  /** How close we are to winning, 0 to 1 (decks override it): part of the threat the others see. */
  podClose(): number {
    return 0;
  }
  /** Our permanents an opponent may aim this removal spell at. */
  podTargets(answer: Answer): Target[] {
    return removalTargets(this, answer);
  }
  /** How dangerous we look to the others (step 4): board power, nonland permanents, mana, cards in hand, damage dealt so far,
   *  and the deck's own "close to winning" (podClose, worth config.threat_close, default 25). */
  threat(): number {
    let threatScore = this.hand.length / 2 + this.damageDealt / 10;
    for (const permanent of this.battlefield) {
      if (permanent.land !== null) threatScore += 0.5;
      else
        threatScore +=
          (permanent.card.isCreature ? this.power(permanent) : 0) +
          (permanent.card.rock ? 1 : 3);
    }
    return (
      threatScore +
      ((this.config.threat_close as number) ?? 25) * this.podClose()
    );
  }
  /** We are being attacked: an instant in hand that returns the attackers to hand (Aetherize), if the hit is lethal or big. */
  podDefend(damage: number, lethal: boolean): 'none' | 'fog' | 'bounce' {
    if (this.fogPrevent(damage, lethal)) return 'fog';
    if (!lethal && damage < ((this.config.fog_at as number) ?? 6))
      return 'none';
    const card = this.hand.find(
      (otherCard) => this.answer(otherCard)?.wipe === 'attackers',
    );
    return card && this.podCast(card) ? 'bounce' : 'none';
  }

  /** Windfall in a pod: the real opponents' hands. */
  override opponentsWheelTheirHands(ourHandSize: number): number {
    return this.inArena()
      ? this.arena!.wheel(this, ourHandSize)
      : super.opponentsWheelTheirHands(ourHandSize);
  }
  override mostCardsInAnOpponentsHand(): number {
    if (!this.inArena()) return super.mostCardsInAnOpponentsHand();
    let most = 0;
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot))
        most = Math.max(most, this.arena!.handSize(this, slot));
    return most;
  }
  override mostLandsAmongOpponents(): number {
    if (!this.isPodGame()) return super.mostLandsAmongOpponents();
    let most = 0;
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot))
        most = Math.max(most, this.arena!.landCount(this, slot));
    return most;
  }
  override opponentsTappedLands(): number {
    if (!this.inArena()) return super.opponentsTappedLands();
    let total = 0;
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot))
        total += this.arena!.tappedLands(this, slot);
    return total;
  }
  /** In a pod the opponents mill their real libraries (their mill triggers run). */
  override millEachOpponent(count: number): void {
    if (this.inArena())
      for (let slot = 0; slot < this.life.length; slot++)
        if (this.isOpponentAlive(slot))
          this.arena!.millOpponent(this, slot, count);
    super.millEachOpponent(count);
  }
  override millOpponent(slot: number, count: number): void {
    if (this.inArena() && this.isOpponentAlive(slot))
      this.arena!.millOpponent(this, slot, count);
    super.millOpponent(slot, count);
  }
  /** In a pod: the real graveyard (a planner copy reads it too). */
  override creatureCardsInOpponentGraveyard(slot: number): number {
    if (!this.isPodGame()) return super.creatureCardsInOpponentGraveyard(slot);
    return this.arena!.creatureCardsInGraveyard(this, slot);
  }
  /** In a pod the real cards are exiled; a planner copy only counts them (they are another player's). */
  override exileCreatureCardsFromOpponentGraveyard(
    slot: number,
    sourceName: string,
  ): number {
    if (!this.inArena())
      return super.exileCreatureCardsFromOpponentGraveyard(slot, sourceName);
    return this.arena!.exileCreaturesFromGraveyard(this, slot, sourceName);
  }
  override exileOpponentGraveyard(slot: number, sourceName: string): CardDef[] {
    return this.inArena()
      ? this.arena!.exileGraveyard(this, slot, sourceName)
      : [];
  }
  override returnCardToOpponentGraveyard(slot: number, card: CardDef): void {
    if (this.inArena())
      this.arena!.returnExiledCardToGraveyard(this, slot, card);
  }
  /** In a pod the real cards, the ones we value most first; an opponent with none gives nothing. */
  override stealCreatureCards(
    perOpponent: number,
    total = Infinity,
    allowed: (card: CardDef) => boolean = (card) => card.isCreature,
  ): Permanent[] {
    if (!this.inArena())
      return super.stealCreatureCards(perOpponent, total, allowed);
    const arena = this.arena!;
    const options = [...this.life.keys()]
      .filter((slot) => this.isOpponentAlive(slot))
      .flatMap((slot) =>
        arena
          .cardsOfGraveyard(this, slot)
          .filter(allowed)
          .map((card) => ({ slot, card })),
      );
    options.sort(
      (first, second) =>
        this.battlefieldValue(second.card) - this.battlefieldValue(first.card),
    );
    const stolen: Permanent[] = [];
    const taken = new Map<number, number>();
    for (const { slot, card } of options) {
      if (stolen.length >= total || (taken.get(slot) ?? 0) >= perOpponent)
        continue;
      // taking one can move others (the owner's triggers on cards leaving its graveyard)
      if (!arena.cardsOfGraveyard(this, slot).includes(card)) continue;
      const permanent = this.stealCardFromGraveyard(slot, card);
      if (!permanent) continue;
      taken.set(slot, (taken.get(slot) ?? 0) + 1);
      stolen.push(permanent);
    }
    return stolen;
  }
  override cardsOfOpponentGraveyard(slot: number): CardDef[] {
    return this.inArena() ? this.arena!.cardsOfGraveyard(this, slot) : [];
  }
  override exileCreatureCardFromOpponentGraveyard(
    slot: number,
    card: CardDef,
  ): void {
    if (this.inArena())
      this.arena!.takeCreatureCardFromGraveyard(this, slot, card);
  }
  /** A pod: this card from that opponent's graveyard onto our battlefield (null if it is no longer there). */
  override stealCardFromGraveyard(
    slot: number,
    card: CardDef,
  ): Permanent | null {
    if (!this.inArena()) return super.stealCardFromGraveyard(slot, card);
    if (!this.arena!.takeCreatureCardFromGraveyard(this, slot, card))
      return null;
    return this.enterFromAnotherGraveyard(card);
  }

  // ================================================================ change of control (a pod only)
  override enter(
    card: CardDef,
    from: Zone = 'hand',
    options: { token?: boolean; tapped?: boolean } = {},
  ): Permanent {
    const permanent = super.enter(card, from, options);
    if (
      card.name === VOLATILE_STORMDRAKE &&
      this.inArena() &&
      this.battlefield.includes(permanent)
    )
      // in a goldfish game there is no creature to take: it stays a 3/2 flyer
      this.arena!.stormdrakeExchange(this, permanent);
    return permanent;
  }
}

const VOLATILE_STORMDRAKE = 'Volatile Stormdrake';

/** Base for decks that have no kill search (no combo to find), so they skip the three search hooks. */
export abstract class GameWithoutKillSearch extends Game<null> {
  buildKillSearchState(): null {
    return null;
  }
  killSearchStateKey(): string {
    return '';
  }
  killSearch(): KillSearcher<null> {
    return NO_KILL_SEARCH;
  }
}

const NO_KILL_SEARCH: KillSearcher<null> = {
  search: () => 0,
  lastLine: null,
  lastLineProbability: null,
  bestMiss: null,
  minChance: 1,
};
