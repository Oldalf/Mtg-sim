/**
 * One goldfish game, played by a heuristic AI. The rules part of the engine, shared by every deck.
 * (game.ts adds what a pod game needs on top of this: real opponents, blockers, removal and counterspells.)
 *
 * The engine knows the rules a deck relies on: zones, mana and lands, casting, cost reducers,
 * draw / scry / tutor effects of common cards, the turn loop, mulligans, and the turn planner
 * (it tries its best few plays on copies of the game and keeps the best one).
 *
 * Reading order (one section per banner below):
 *   state and helpers -> mana -> zones and drawing -> effects of common cards -> creatures -> life and damage
 *   -> casting -> lands -> choosing what to do (candidates, the turn planner) -> the turn -> deck hooks -> combat.
 * This class keeps the state, the hooks and every method a deck calls; the larger bodies live in topic files as
 * functions that take the game (engine/game/README.md, "How the game class is split"): mana-payment.ts, untap-lands.ts,
 * land-play.ts, planner.ts, kill-line.ts (checkKill), turn.ts, goldfish-combat.ts.
 *
 * A turn (takeTurn): startTurn, upkeep, draw, playLand, developWin (cast things until nothing is worth doing; each
 * step first checks for a kill), combat, developWin again (second main phase), endTurn.
 * develop() asks the deck for its candidates() (everything it may do now with a score), keeps the ones we can pay
 * for, and lets the planner pick between the best few by playing them out on copies of the game.
 *
 * A deck subclasses Game (see decks/goldfish/index.ts for the smallest one, decks/gale for a full one) and fills in:
 *   must have:    buildKillSearchState / killSearchStateKey / killSearch (or extend GameWithoutKillSearch), candidates
 *   what it wants: cardValue, discardValue, instantOrSorceryDevelopmentValue, tutorTarget, positionValue, landWant, landBias,
 *                 chosenCreatureType, chosenColour
 *   card effects: resolveOther, castTriggers, onToGraveyard, onEnter, onDies, onLandEnter, powerBonus,
 *                 toughnessBonus, upkeep, endStep, commanderCost, onCommanderCast
 *   combat:       canAttack, fogBlocker, evasive, winsWith, onAttack, onCombatDamage (or combat() itself)
 *   setup:        initDeck, mulliganRule, diag (numbers to report per game)
 */
import { leaveTheBattlefieldWithAttachments } from './attachments';
import { MAX_SPEED, raiseSpeedAsOpponentLosesLife } from './speed';
import * as C from '../cards/cards';
import type { Answer } from './answers';
import * as Facts from '../cards/card-facts';
import { Cost, CardDef } from '../cards/cards';
import {
  CLUE,
  ELDRAZI_SPAWN,
  FOOD,
  STOLEN_CREATURE,
  STOLEN_LAND,
  TREASURE,
} from '../cards/tokens';
import { Rng } from '../util/rng';
import { MulliganRule, keepsHand } from './mulligan';
import {
  beginNextTurn,
  developUntilTheWinStands,
  drawOpeningHand,
  moveToStep,
  playTurn,
  startOurTurn,
} from './turn';
import { formatLogPart, formatList } from './log-format';
import {
  EventKind,
  GameEvent,
  buildEvent,
  cardNamesAmong,
  CardMove,
  ManaPaid,
  PlayerCounters,
} from '../game-log/game-log';
import { CardZone, MoveRecorder } from '../game-log/game-log-moves';
import type { PlayableExileChange } from '../../shared/game-log-types';
import { firstMax, firstMin, removeOrThrow, sortDesc } from '../util/lists';
import {
  GRISELBRAND_CARDS_DRAWN,
  GRISELBRAND_LIFE_COST,
} from '../card-rules/black-creatures';
import {
  Candidate,
  CardListZone,
  CardOfAnotherPlayer,
  Config,
  DelayedTrigger,
  KillSearcher,
  KillStep,
  LogBoardView,
  ManaPool,
  OpponentLibrary,
  Permanent,
  UntilEndOfTurn,
  Zone,
  emptyPool,
} from './game-types';
import { adoptKillLineCopyAsTheGame, checkForKill } from './kill-line';
import {
  BlinkedCard,
  bestCreatureToBlink,
  resolveBlinkSpell,
  returnBlinkedCards,
  returnCardsBlinkedInOpponentTurn,
} from './blink';
import {
  Dungeon,
  DungeonPosition,
  DungeonRoom,
  bestRoom,
  ventureIntoDungeon,
} from './dungeons';
import { PaymentRecord } from './search-mana';
import { untapBestLands } from './untap-lands';
import { castPreparedSpell, entersPrepared } from './prepared';
import { removeTimeCounters, suspendCard, type SuspendedCard } from './suspend';
import { frontFaceOf } from '../card-rules/battles';
import {
  BUY_INFORMATION,
  HIRE_A_MERCENARY,
  SELL_CONTRABAND,
} from '../card-rules/anthems';
import { resolveEpicCopies } from './epic';
import { triggerOnOpponentCast } from './opponent-cast-triggers';
import { enterTriggerCount } from './trigger-doublers';
import {
  castCopyWithoutPaying,
  resolveGraveyardCopySpell,
} from './spell-copies';
import { playGoldfishCombat } from './goldfish-combat';
import {
  castAndActivateWishclaw,
  castAndResolveInstantOrSorcery,
  castCardsExiledWithRebound,
  castPermanentSpell,
  castWithFlashback,
  cycleCard,
  transmuteCard,
  wizardcycleCard,
  triggerOnInstantOrSorceryCast,
} from './casting';
import {
  playOurEndStep,
  putOpeningHandLeylineOntoBattlefield,
  resolveFlashSpell,
} from './instant-speed';
import { castExtraTurnSpellIfItWins } from './extra-turns';
import {
  clueSacrificed,
  drawWhenCreatureDies,
  landfallOfCommonCards,
  resolveSacrificeDrawSpell,
} from './card-draw';
import {
  deathTriggerOfCommonCard,
  enterTriggerOfCommonCard,
  upkeepOfCommonCards,
  resolveSpellByRules,
  attackTriggers,
  landfallTriggers,
  triggersOfOthersOnEnter,
  triggersOnDeath,
  triggersOnOtherPlayersCreatureDeath,
  triggersOnOtherPlayersSacrifice,
  replacementsOfFirstDraw,
  drawReplacementFor,
  triggersOnCardDrawn,
  graveyardLeaveTriggers,
  hasStaticEffect,
  makesAllLandsCreatures,
  millTriggers,
  multiplierFromPermanents,
  extraDamageToAnOpponent,
  costReductionFromPermanents,
  landTappedForManaTriggers,
  opponentLifeLossTriggers,
  ourLifeLossTriggers,
  permanentSpellCastTriggers,
  spellCastTriggers,
  weCounterSpellTriggers,
  endStepTriggers,
  delayedTriggersAtEndStep,
  tokensWeCreate,
  tokenCreatedTriggers,
  lifeGainTriggers,
  sacrificeTriggers,
  ourCreaturesHaveKeywordFromCards,
  isKeywordGivenByOurPermanents,
  replacementsAsAnotherOfOursEnters,
  combatDamageTriggerOf,
  opponentCastTriggers,
  attackedByTriggers,
  bonusFromPermanents,
  bonusFromOtherPlayersPermanents,
  ourCreaturesHaveKeywordFromOtherPlayers,
  otherPlayersLandTappedForManaTriggers,
  type PermanentOfAnotherPlayer,
  leaveTriggers,
  opponentUpkeepTriggers,
  otherPlayersEndStepTriggers,
  landDropsFromPermanents,
  opponentSearchTriggers,
  opponentDrawTriggers,
  fightOrBecomeBlockedTriggers,
  opponentDiscardTriggers,
  otherPlayersCreatureEntersTriggers,
  isOurLifeGainStoppedByOtherPlayers,
  creaturesDealtCombatDamageTriggers,
  cheapestAlternativeCostFromPermanents,
  creatureCardLeavesGraveyardTriggers,
  creatureCardToGraveyardTriggers,
  rulesOf,
  rulesOfPermanent,
  isStaxPiece,
} from '../card-rules/card-rules';
import { NECRODOMINANCE_HAND_SIZE } from '../card-rules/life-loss';
import {
  areSpellsWithoutManaCountered,
  isCastingOnlyFromHand,
  isOurGraveyardExiledByOpponent,
  opponentTakingOurSearches,
  spellTaxOf,
  isDearerThanOurLandsAllow,
} from './stax-effects';
import { resolveLandSearch } from './land-search';
import { isTutor } from './cedh-measures';
import {
  abilityManaCostNow,
  activateAbility,
  activateFromGraveyard,
  activateFromHand,
  useOurLoyaltyAbilities,
} from './activated-abilities';
import { reanimateAsAuraEnters, resolveReanimationSpell } from './reanimation';
import {
  manaSourceKindOf,
  payCost,
  tapForMana,
  whatPoolIsShortOf,
} from './mana-payment';
import type { LandChoice } from './land-for-this-turn';
import {
  entersTappedByItsText,
  isLandCreature,
  landEnterTrigger,
  needsManaThisTurn,
  playBestLand,
  putOpeningHandGemstoneCavernsOntoBattlefield,
} from './land-play';
import {
  developTurn,
  moveRockFirst,
  planBestOption,
  ritualCandidatesThatHelp,
} from './planner';
import {
  PlayableExileEntry,
  PlayableExileTerms,
  addPlayableExileToEvent,
  endPlayableExileGroup,
  entriesPlayableFromExile,
  castInstantOrSorceryOfEntry,
  entriesWorthPlayingNow,
  entryToCastCard,
  exileAsPlayable,
  exileGroupAsPlayable,
  type ExiledCardOfPlayer,
  expirePlayableExileAtEndOfOurTurn,
  playFromPlayableExile,
  playPlayableExileGroupNow,
  playableExileCandidates,
  removePlayableExileEntry,
  resolveStolenRemoval,
} from './playable-exile';
import { costWithCavernOfSouls } from './spell-only-mana';
import { exileFromGoldfishLibraryUntilNonland } from './goldfish-opponent-libraries';

/** What a payment changes, to try one and undo it: the pool, which permanents are tapped, how many payments the log has
 *  noted (an undone payment is not logged), and what a committed payment adds: the mana spent, and the life a pain
 *  land costs (which could even kill us). */
interface GameSnapshot {
  pool: ManaPool;
  tapped: boolean[];
  usesThisTurn: string[][];
  paymentsLogged: number;
  myLife: number;
  died: boolean;
  spent: number;
}
/** The steps of a turn the engine tells apart (untap has no step: nothing happens in it; cleanup is part of endTurn). */
/** A shock land's 2 life is paid only above this much life. */
const LEAST_LIFE_TO_PAY_FOR_SHOCK_LAND = 5;
/** A creature card in a graveyard: ours (slot null) or opponent `slot`'s (a pod). */
export interface GraveyardCreatureCard {
  card: CardDef;
  slot: number | null;
}
/** Vindictive Lich: the opponent each mode targets (each a different one), or null for a mode not chosen. */
export interface VindictiveLichTargets {
  loseLife: number | null;
  sacrifice: number | null;
  discard: number | null;
}
export type TurnStep = 'upkeep' | 'draw' | 'main1' | 'combat' | 'main2' | 'end';
/** Necropotence pays life for cards up to a hand of seven (the cleanup discards more), and keeps this much life. */
const FULL_HAND = 7;
const NECROPOTENCE_LIFE_FLOOR = 10;
/** Is the card red or green (World War Hulk's free creature spell)? */
const isRedOrGreen = (card: CardDef) =>
  C.coloursOf(card).some((colour) => colour === 'R' || colour === 'G');
/** Paying life for mana stops here (Treasonous Ogre), as Necropotence does. */
const LIFE_TO_KEEP_WHEN_PAYING_LIFE_FOR_MANA = 10;
/** What the game log calls each zone (Archidekt's names). */
const LOG_ZONE: Record<CardListZone, CardZone> = {
  library: 'library',
  hand: 'hand',
  graveyard: 'graveyard',
  exile: 'exile',
  command: 'commandZone',
};

export abstract class GameCore<S = unknown> {
  killNow = false;
  inRollout = false;
  seen4: Set<string> | null = null;
  /** The game's log (only filled when `verbose` is on). */
  log: GameEvent[] = [];
  /** Works out the card moves for the log. Only the real game with the log on has one (not the planner's copies). */
  moveRecorder: MoveRecorder | null = null;
  /** Which player of the log we are (a pod sets it; a goldfish game has one player). */
  playerInLog = 0;
  /** Zone changes that did not go through takeCard / putCard and the like, each with the turn and the log line
   *  it was found at (only with the log on). A test reads this to point at the code that made them. */
  unrecordedCardMoves: string[] = [];
  library: CardDef[] = [];
  command: CardDef[] = [];
  /** Our commanders' names (this.command only holds the ones in the command zone right now). */
  commanderNames: string[] = [];
  hand: CardDef[] = [];
  graveyard: CardDef[] = [];
  exile: CardDef[] = [];
  /** Cards blinked "until the next end step", waiting in exile (blink.ts). */
  cardsReturningAtEndStep: BlinkedCard[] = [];
  /** Cards exiled by rebound, cast again at our next upkeep. */
  reboundCards: CardDef[] = [];
  /** The exiled cards we may play, each with its terms (playable-exile.ts). Replaced on every change, never changed
   *  in place, so a copy of the game keeps its own. */
  playableExile: readonly PlayableExileEntry[] = [];
  /** How many groups of cards effects have put on the playable exile in this game (the last group's number). */
  playableExileGroupsMade = 0;
  /** What the next log line says about the playable exile (only with the log on; sayEvent puts it there). */
  playableExileChangeForNextLogLine: PlayableExileChange | null = null;
  /** The dungeon and room we are in (dungeons.ts); null when in none. */
  dungeonPosition: DungeonPosition | null = null;
  completedDungeons = 0;
  /** Do we have the initiative? (In a pod the table keeps one holder.) */
  hasInitiative = false;
  /** Are we the monarch? (In a pod the table keeps one monarch.) */
  isMonarch = false;
  /** Our speed (engine/game/speed.ts): 0 until a "Start your engines!" permanent enters, then 1 to 4. */
  speed = 0;
  hasSpeedRisenThisTurn = false;
  /** Delayed triggers waiting for the beginning of the next end step, whoever's turn it is (atBeginningOfNextEndStep).
   *  The list is replaced, never changed in place, so a copy of the game keeps its own. */
  delayedTriggersAtNextEndStep: DelayedTrigger[] = [];
  battlefield: Permanent[] = [];
  /** Cards another player owns that left our battlefield or the stack and are on their way to a zone (see putCard).
   *  A null owner is a goldfish opponent: the card leaves our game. */
  cardsGoingToTheirOwner: CardOfAnotherPlayer[] = [];
  /** Another player's card we are casting from the playable exile (Etali's), with its owner: where it goes from the
   *  stack is its owner's zone, and the permanent it becomes stays the owner's (putCard, enter). */
  anotherPlayersCardBeingCast: CardOfAnotherPlayer | null = null;
  /** Each goldfish opponent's deck as cards, in its shuffled order, once an effect needs them
   *  (goldfish-opponent-libraries.ts); null until then. The lists never change, so a copy of the game shares them. */
  goldfishOpponentLibraries: readonly (readonly CardDef[])[] | null = null;
  /** Other players' cards put on our playable exile (Etali's), how many of them we cast, and how many were on the
   *  list the engine can't cast for us yet (stolen-cards.ts): for --diag. */
  anotherPlayersCardsExiledForUs = 0;
  anotherPlayersCardsCast = 0;
  anotherPlayersCardsWeCantCastYet = 0;
  pool: ManaPool = emptyPool();
  /** The deck's colours: what an "either colour" source (Command Tower, a dual land) makes. */
  colors: string[] = ['U', 'B'];
  turn = 0;
  /** The turn a spell of ours (Silence, Orim's Chant, Veil of Summer) stops the opponents' answers, or -1. The caster's
   *  own state: a card cast for us from another player's exile protects us, never its owner. */
  turnOpponentsCantCastSpells = -1;
  turnOneOpponentCantCastSpells = -1;
  turnBlueAndBlackAnswersAreStopped = -1;
  /** The turn the opponents can't cast noncreature spells (Ranger-Captain of Eos sacrificed), or -1. */
  turnOpponentsCantCastNoncreatureSpells = -1;
  /** The turn an opponent's Silence, or its Ranger-Captain of Eos (noncreature spells), stops our spells, or -1
   *  (engine/pod/pod-line-stoppers.ts). */
  turnWeCantCastSpells = -1;
  turnWeCantCastNoncreatureSpells = -1;
  /** The turn our spells can't be countered (Veil of Summer), or -1. */
  turnOurSpellsCantBeCountered = -1;
  /** Which step of our turn we are in (see enterStep). Before the first turn it is the first thing a turn does. */
  step: TurnStep = 'upkeep';
  life: number[] = [];
  opponentLibrarySizes: number[] = [];
  opponentGraveyardSizes: number[] = [];
  poison: number[] = [];
  myLife = 40;
  /** How many permanents were sacrificed to cast the spell that is resolving (card-draw.ts). */
  spellSacrifices = 0;
  unprotectedKillTurn: number | null = null;
  protectedKillTurn: number | null = null;
  caseSolved = false;
  onPlay = false;
  lastKey: string | null = null;
  highTidesThisTurn = 0; // High Tides resolved this turn
  muck = 0; // Bubbling Mucks resolved this turn
  /** Energybending resolved this turn: every land is every basic land type. */
  isEnergybendingActive = false;
  /** Our energy ({E}) and experience counters. Changed through gainEnergy / payEnergy / gainExperience; every
   *  log line carries them, as it carries life. */
  energyCounters = 0;
  experienceCounters = 0;
  spellsCast = 0;
  isCast = 0;
  attacked = false;
  firstDrawDone = false;
  /** Cards we drew this turn ("your second card each turn": Emrakul's Messenger, Mischievous Mystic, Krang). */
  cardsDrawnThisTurn = 0;
  hasDrawnInThisDrawStep = false;
  wallUsed = false;
  /** Instant speed on the opponents' turns (engine/game/instant-speed.ts): we are in that window now, sorceries
   *  have flash this turn (Borne Upon a Wind, Emergence Zone), the next sorcery has flash (Quicken), and how many
   *  spells the windows cast in this game (for --diag). */
  isInOpponentsTurn = false;
  /** True while we look for a win on another player's turn (engine/game/instant-speed.ts: winOnOpponentsTurn). */
  isInWinWindowOnOpponentsTurn = false;
  /** True during the window in our own end step (engine/game/instant-speed.ts: playOurEndStep). */
  isInOurEndStep = false;
  /** The game was won in that window this turn. */
  hasWonInOurEndStep = false;
  sorceriesHaveFlashThisTurn = false;
  nextSorceryHasFlash = false;
  opponentsEndStepCasts = 0;
  /** Cards in exile on an adventure: their permanent half may be cast from there (sacrifice-outlets.ts). */
  cardsOnAdventure: CardDef[] = [];
  /** Copies to make of the next instant or sorcery we cast this turn (Thunderclap Drake, spell-copies.ts). */
  copiesOfNextInstantOrSorcery = 0;
  landPlayed = false;
  /** The lands we played this turn (the land drops used). */
  landDropsUsed = 0;
  /** The damage of the sources tapped by the payment in progress, and life paid for Phyrexian mana (dealt when pay()
   *  commits). */
  painTaps = 0;
  /** What pacts cost at our next upkeep (Summoner's Pact: '{2}{G}{G}'); one we can't pay loses the game. */
  costsDueAtNextUpkeep: string[] = [];
  /** The cost of the payment in progress (a source of several mana of any colours makes what it still needs). */
  costBeingPaid: { cost: Cost; isInstantOrSorcery: boolean } | null = null;
  /** Mana paid so far in the game (spells and abilities), and the total at the end of each turn (for diag()). */
  spent = 0;
  spentEnd: number[] = [];
  /** Total life opponents have lost (damage, drains). */
  damageDealt = 0;
  /** The turn the first opponent died (null = none yet). */
  firstOpponentDeadTurn: number | null = null;
  /** We lost: our life reached 0, or an extra turn's end step came (Final Fortune). */
  died = false;
  /** The extra turns to take after this one, by the spell that gave each (engine/game/extra-turns.ts): every one
   *  loses the game at its end step. */
  pendingExtraTurns: string[] = [];
  /** This turn is an extra turn from this spell (we lose at its end step), or null. */
  extraTurnSource: string | null = null;
  /** Extra turns taken so far: a win in one counts for the turn it follows (turnForResults). */
  extraTurnsTaken = 0;
  /** Could a card with a static effect (Doubling Season, Nyxbloom Ancient, Multani, Wonder...) be on our battlefield
   *  or in our graveyard? Set when the deck has one, or one enters or changes control to us; it never goes back.
   *  Until then the power, token, counter, mana and flying checks skip the card-rules loops (they run very often). */
  mayHaveStaticEffects = false;
  /** A pod where a deck has a card that does something to the other players' creatures or lands (Gauntlet of Power,
   *  Lavaleaper; pod.ts sets it). Until then the power, haste and mana checks skip the other players' permanents. */
  mayBeAffectedByOtherPlayers = false;
  /** Could a stax piece (engine/card-rules/stax.ts) be on our battlefield, or in a pod on another's? Set when our deck
   *  has one (pod.ts: when a deck at the table has one). Until then the cost, cast and search checks skip them. */
  mayFaceStax = false;
  /** Each opponent's life when our turn began (after our upkeep; Archfiend of Despair). */
  opponentLifeAtTurnStart: number[] = [];
  /** The creature spells we cast this turn (Radagast) and the life we gained (Ob Nixilis, the Ascended), counted from
   *  after our upkeep. The life count starts again with each other player's turn too (startOfOtherPlayersTurn). */
  creatureSpellsCastThisTurn = 0;
  /** The creature spell being cast with Cavern of Souls' mana: it can't be countered (spell-only-mana.ts). */
  spellCastWithCavernOfSouls: CardDef | null = null;
  /** The instant and sorcery spells we cast this turn (Rionya, Fire Dancer). */
  instantsAndSorceriesCastThisTurn = 0;
  /** World War Hulk's chapter I: the next red or green creature spell we cast this turn is free (effectiveCost);
   *  casting one ends it (weCastSpellSpending), and so does the end of the turn. */
  isNextRedOrGreenCreatureSpellFree = false;
  /** A Dinosaur of ours dealt combat damage to a player this turn (Hunting Velociraptor's prowl). */
  hasDinosaurDealtCombatDamageThisTurn = false;
  /** The red mana in the pool that is not lost as steps end, until the end of the turn (Birgi's: moveToStep keeps up
   *  to this much red). */
  redManaKeptUntilEndOfTurn = 0;
  lifeGainedThisTurn = 0;
  /** Natural Affinity: every land is a 2/2 creature until end of turn (beginNextTurn clears it). */
  areAllLandsCreaturesThisTurn = false;
  /** Sylvan Awakening: our lands are 2/2 creatures with haste until our next turn (beginNextTurn clears it). */
  areOurLandsCreaturesWithHasteUntilOurTurn = false;
  /** The epic spells we cast (Endless Swarm): for the rest of the game we can't cast spells, and a copy of each
   *  resolves at each of our upkeeps (upkeepTriggersOfTheGame). */
  epicSpells: CardDef[] = [];
  /** A nonland permanent left the battlefield this turn (Decode Transmissions' void; beginNextTurn clears it). */
  hasNonlandPermanentLeftThisTurn = false;
  /** Our creatures that died since our turn began (Emeritus of Woe). */
  creaturesDiedThisTurn = 0;
  /** The opponents our creatures dealt combat damage to this turn (Tymna the Weaver). */
  opponentsDealtCombatDamageThisTurn: number[] = [];
  /** Did a creature enter under our control since the last upkeep (ours or an opponent's)? The upkeep dispatchers
   *  clear it (Ephara). */
  hasCreatureEnteredSinceLastUpkeep = false;
  /** No maximum hand size for the rest of the game (Sea Gate Restoration). */
  hasNoMaximumHandSizeForTheGame = false;
  /** Did we create a token this turn (Idol of Oblivion)? */
  hasCreatedTokenThisTurn = false;
  /** Colourless mana added as our next main phase begins (Mana Drain, Mana Sculpt); turn.ts moveToStep adds it. */
  colourlessManaAtNextMainPhase = 0;
  /** The cards that give it, for the log ('Mana Drain', 'Mana Sculpt', or both joined by "and"). */
  colourlessManaAtNextMainPhaseFrom = '';
  /** Adds colourless mana that comes as our next main phase begins. */
  addColourlessManaAtNextMainPhase(amount: number, fromCard: string): void {
    this.colourlessManaAtNextMainPhase += amount;
    if (!this.colourlessManaAtNextMainPhaseFrom.includes(fromCard))
      this.colourlessManaAtNextMainPhaseFrom = this
        .colourlessManaAtNextMainPhaseFrom
        ? `${this.colourlessManaAtNextMainPhaseFrom} and ${fromCard}`
        : fromCard;
  }
  /** The Foods we sacrificed this turn (Elanor Gardner). */
  foodsSacrificedThisTurn = 0;
  /** The life an opponent loses for each card put into their graveyard, until end of turn (Duskmantle Guildmage). */
  lifeLostPerCardToOpponentGraveyardThisTurn = 0;

  /**
   * mode "any": go for the first kill found.  mode "protected": only go when a counterspell can
   * back the kill up, and meanwhile never take an action that breaks an available kill.
   */
  constructor(
    commanders: string[],
    library: string[],
    public rng: Rng,
    public config: Config,
    public verbose = false,
    public mode: 'any' | 'protected' = 'any',
  ) {
    if (GameCore.isBuildingCopy) return;
    this.library = library.map((cardName) => C.get(cardName));
    rng.shuffle(this.library);
    this.command = commanders.map((cardName) => C.get(cardName));
    this.commanderNames = commanders.slice();
    this.mayHaveStaticEffects = [...this.library, ...this.command].some(
      hasStaticEffect,
    );
    this.mayFaceStax = [...this.library, ...this.command].some(isStaxPiece);
    const opponentCount = config.opponents as number;
    this.life = new Array(opponentCount).fill(config.opp_life);
    this.opponentLibrarySizes = new Array(opponentCount).fill(
      config.opp_library,
    );
    this.opponentGraveyardSizes = new Array(opponentCount).fill(0);
    this.poison = new Array(opponentCount).fill(0);
    this.onPlay = rng.random() < (config.on_play_chance as number);
    if (verbose) this.moveRecorder = new MoveRecorder(this);
    this.initDeck();
  }

  /** Deck-specific state (a deck's Game subclass overrides this). */
  initDeck(): void {}

  /** True while clone() builds its copy through the constructor, which then sets nothing up. */
  private static isBuildingCopy = false;

  /** A copy of the game: lists and permanents are copied, the random numbers continue the same. */
  clone(): this {
    // Built through the constructor, so the copy gets the game's fast field layout: about 200 fields added one at a
    // time to an empty object would make it a slow dictionary object (clone and every read of a copy much slower).
    const GameClass = this.constructor as new (
      ...constructorArguments: ConstructorParameters<typeof GameCore>
    ) => this;
    GameCore.isBuildingCopy = true;
    let copy: this;
    try {
      copy = new GameClass(
        [],
        [],
        this.rng,
        this.config,
        this.verbose,
        this.mode,
      );
    } finally {
      GameCore.isBuildingCopy = false;
    }
    for (const fieldName of Object.keys(this)) {
      const fieldValue = (this as Record<string, unknown>)[fieldName];
      (copy as Record<string, unknown>)[fieldName] = Array.isArray(fieldValue)
        ? fieldValue.slice()
        : fieldValue;
    }
    copy.battlefield = this.battlefield.map((permanent) => permanent.copy());
    copy.pool = { ...this.pool };
    copy.rng = this.rng.clone();
    copy.moveRecorder = null;
    copy.killLineCopy = null;
    return copy;
  }

  /** Adds a line to the log: text, cards and lists of cards, joined by spaces. */
  say(...parts: unknown[]): void {
    this.sayEvent('note', ...parts);
  }

  /** A log line of a known kind (a land, a cast, an attack, the win...). */
  sayEvent(kind: EventKind, ...parts: unknown[]): void {
    if (!this.verbose) return;
    const event = buildEvent(
      kind,
      this.turn,
      parts.map(formatLogPart).join(' '),
      cardNamesAmong(parts),
      [this.myLife, ...this.life],
      this.playerCountersForLog(),
    );
    event.moves = this.collectCardMoves(kind === 'turn-end', event.text);
    if (kind !== 'turn-start' && this.paymentsForLog.length)
      event.paidWith = this.paymentsForLog;
    this.paymentsForLog = [];
    const pool = this.poolAsSymbols();
    if (pool) event.pool = pool;
    addPlayableExileToEvent(this, event);
    if (this.playableExileChangeForNextLogLine) {
      event.playableExileChange = this.playableExileChangeForNextLogLine;
      this.playableExileChangeForNextLogLine = null;
    }
    this.log.push(event);
  }

  /** The sources tapped by committed payments since the last log line (only kept while the log is on). */
  paymentsForLog: ManaPaid[] = [];

  /** The floating mana as mana symbols ("UUB"), empty when the pool is empty. */
  poolAsSymbols(): string {
    let symbols = '';
    for (const [kind, amount] of Object.entries(this.pool))
      symbols += kind.repeat(Math.max(0, amount));
    return symbols;
  }

  /** The counters on the players for a log line, in the order of its life totals: ours, then the opponents'
   *  (poison). */
  playerCountersForLog(): PlayerCounters[] {
    return [
      { energy: this.energyCounters, experience: this.experienceCounters },
      ...this.poison.map((poison) => ({ poison })),
    ];
  }

  /** The card moves since the last log line (see game-log-moves.ts). isEndOfTurn: cards that left a zone and
   *  went nowhere are written as exiled. */
  collectCardMoves(isEndOfTurn = false, logLine?: string): CardMove[] {
    const recorder = this.moveRecorder;
    if (recorder === null) return [];
    const moves = recorder.collectMoves(this, this.playerInLog, isEndOfTurn);
    if (recorder.unrecordedChanges.length) {
      const foundAt = logLine ?? this.log[this.log.length - 1]?.text ?? '';
      for (const change of recorder.unrecordedChanges)
        this.unrecordedCardMoves.push(
          `T${this.turn} "${foundAt.trim()}": ${change}`,
        );
      recorder.unrecordedChanges = [];
    }
    return moves;
  }

  /** Puts what changed since the last log line on that line. Called between the actions of a turn, so that the
   *  moves of one action (a land entering after "play land") are not shown under the next one. */
  logCardMovesSoFar(): void {
    if (this.moveRecorder === null) return;
    const lastEvent = this.log[this.log.length - 1];
    if (lastEvent) lastEvent.moves.push(...this.collectCardMoves());
  }

  /** How a log line names opponent `slot`. A pod gives the player's name (see Game.opponentNames). */
  opponentName(slot: number): string {
    return `opponent ${slot + 1}`;
  }

  /** The opponents' life for a log line. */
  describeOpponentLife(): string {
    return `opp life [${this.life.join(', ')}]`;
  }

  /** A log line worth jumping to when reading the game. */
  sayHighlight(...parts: unknown[]): void {
    if (!this.verbose) return;
    this.sayEvent('note', ...parts);
    this.log[this.log.length - 1].isHighlight = true;
  }

  // ================================================================ helpers
  isOnBattlefield(name: string): boolean {
    for (const permanent of this.battlefield)
      if (permanent.card.name === name) return true;
    return false;
  }

  /** How many permanents of ours have this name. */
  /** Our permanents with this name, a copy of one counted too (Aurora Shifter). */
  countOnBattlefield(name: string): number {
    return this.battlefield.filter(
      (permanent) =>
        permanent.card.name === name || permanent.copyOf?.name === name,
    ).length;
  }

  findPermanent(name: string): Permanent | null {
    for (const permanent of this.battlefield)
      if (permanent.card.name === name) return permanent;
    return null;
  }

  landsOnBattlefield(): Permanent[] {
    return this.battlefield.filter((permanent) => permanent.land !== null);
  }

  countLandsHand(): number {
    return this.hand.filter((card) => card.land !== null).length;
  }

  manaSources(): number {
    return (
      this.battlefield.filter((permanent) =>
        this.manaSourceKind(permanent, true),
      ).length + (this.isOnBattlefield('Sol Ring') ? 1 : 0)
    );
  }

  hasCounterInHand(): boolean {
    return this.hand.some((card) => Facts.COUNTERS.has(card.name));
  }

  instantOrSorceryCostReduction(permanents = this.battlefield): number {
    let reduction = 0;
    for (const permanent of permanents) {
      if (Facts.REDUCE_INSTANT_SORCERY_COST.has(permanent.card.name))
        reduction++;
      if (permanent.card.name === 'Curious Homunculus' && permanent.transformed)
        reduction++;
    }
    return reduction;
  }

  effectiveCost(
    card: CardDef,
    base: Cost | null = null,
    fromGraveyard = false,
    withConvoke = true,
  ): Cost {
    // Omniscience: spells from hand are free (an X spell then has X = 0, so it is cast with its X paid normally)
    const tax = this.mayFaceStax ? spellTaxOf(this, card) : 0;
    if (
      base === null &&
      !fromGraveyard &&
      this.isOnBattlefield('Omniscience') &&
      this.hand.includes(card)
    )
      return new Cost(tax);
    const cost = base ?? this.cheapestCostToCast(card);
    let reduction = 0;
    if (card.isInstantOrSorcery)
      reduction += this.instantOrSorceryCostReduction();
    if (Facts.AFFINITY_FOR_CREATURES.has(card.name))
      reduction += this.creatures().length;
    if (!card.isCreature)
      for (const permanent of this.battlefield)
        if (Facts.REDUCE_NONCREATURE.has(permanent.card.name)) reduction++;
    if (cost.blue || C.hasHybridSymbolOf(cost, 'U'))
      for (const otherPermanent of this.battlefield)
        if (Facts.REDUCE_BLUE.has(otherPermanent.card.name)) reduction++;
    if (fromGraveyard)
      for (const anotherPermanent of this.battlefield)
        if (Facts.REDUCE_FROM_GRAVEYARD_BY_2.has(anotherPermanent.card.name))
          reduction += 2;
    if (card.name === 'Focus the Mind' && this.spellsCast > 0) reduction += 2;
    if (this.mayHaveStaticEffects)
      reduction += costReductionFromPermanents(this, card);
    const generic = Math.max(0, cost.generic + tax - reduction);
    const convoked = withConvoke
      ? Math.min(generic, this.convokersFor(card).length)
      : 0;
    const costToPay = cost.withGeneric(generic - convoked);
    return card.isCreature
      ? costWithCavernOfSouls(this, card, costToPay)
      : costToPay;
  }

  /** Convoke (rule 702.51): the creatures that could pay {1} each of this spell's cost now. A creature that can tap
   *  for mana counts as mana instead (the same {1}), so only the others are listed: a summoning-sick mana creature
   *  is one of them. CHECK WHEN ANOTHER DECK PLAYS IT: a convoking creature pays for one mana of its colour, not
   *  only generic mana (not modelled: colour pips are paid with mana), and Lethal Scheme's connive is not either. */
  convokersFor(card: CardDef): Permanent[] {
    if (!card.keywords.has('convoke') && !this.isConvokedFromBroodlord(card))
      return [];
    return this.creatures().filter(
      (creature) =>
        !creature.tapped && this.manaSourceKind(creature, false) === null,
    );
  }

  /** "Spells you cast from exile have convoke" (Hoarding Broodlord on our battlefield): a card we may play from the
   *  playable exile because of it. */
  private isConvokedFromBroodlord(card: CardDef): boolean {
    if (!this.playableExile.length) return false; // (effectiveCost is hot)
    return (
      this.isOnBattlefield('Hoarding Broodlord') &&
      this.entriesPlayableFromExile().some(
        (entry) => entry.card === card && entry.source === 'Hoarding Broodlord',
      )
    );
  }

  /** Taps the creatures that paid for part of the spell's cost (convoke): as many as effectiveCost took off the
   *  generic mana. Called once the rest of the cost is paid. */
  tapConvokedCreatures(
    card: CardDef,
    costWithoutConvoke: Cost,
    costWithConvoke: Cost,
  ): void {
    const convokedCount = costWithoutConvoke.generic - costWithConvoke.generic;
    for (const creature of this.convokersFor(card).slice(0, convokedCount))
      creature.tapped = true;
  }

  /** The card's mana cost, or a cost it may be cast for instead that is cheaper now: free after World War Hulk's
   *  chapter I, an alternative cost from our permanents (prowl). Additional costs (the commander tax) still apply. */
  private cheapestCostToCast(card: CardDef): Cost {
    if (
      this.isNextRedOrGreenCreatureSpellFree &&
      card.isCreature &&
      isRedOrGreen(card)
    )
      return new Cost();
    if (!this.mayHaveStaticEffects) return card.cost;
    const alternative = cheapestAlternativeCostFromPermanents(this, card);
    return alternative && alternative.manaValue < card.cost.manaValue
      ? alternative
      : card.cost;
  }

  // ================================================================ mana (mana-payment.ts)
  /** What kind of mana a permanent makes now (a colour, A = either of the deck's colours, C<n>, ...), or null. */
  manaSourceKind(
    permanent: Permanent,
    ignoreSick = false,
    ignoreEnergybending = false,
  ): string | null {
    return manaSourceKindOf(this, permanent, ignoreSick, ignoreEnergybending);
  }

  islandTyped(permanent: Permanent): boolean {
    return (
      permanent.land !== null &&
      (!!permanent.land.island || this.isEnergybendingActive)
    );
  }

  /** `count` Islands we control to return to hand (a tapped one first), or null when we control fewer (Gush). */
  islandsToReturnToHand(count: number): Permanent[] | null {
    const islands = this.battlefield.filter((permanent) =>
      this.islandTyped(permanent),
    );
    if (islands.length < count) return null;
    return [
      ...islands.filter((island) => island.tapped),
      ...islands.filter((island) => !island.tapped),
    ].slice(0, count);
  }

  swampTyped(permanent: Permanent): boolean {
    return (
      permanent.land !== null &&
      (!!permanent.land.swamp ||
        this.isEnergybendingActive ||
        this.isEveryLandASwamp())
    );
  }

  /** Is every land a Swamp now (Urborg, Tomb of Yawgmoth on our battlefield)? */
  isEveryLandASwamp(): boolean {
    return (
      this.mayHaveStaticEffects &&
      this.battlefield.some(
        (permanent) =>
          permanent.land !== null &&
          rulesOf(permanent.card)?.makesEveryLandASwamp === true,
      )
    );
  }

  /** What the pool is still short of to pay cost (null = enough). With mutate, pays it. */
  short(
    cost: Cost,
    isInstantOrSorcery: boolean,
    mutate = false,
  ): string | null {
    return whatPoolIsShortOf(this, cost, isInstantOrSorcery, mutate);
  }

  /** Which source to tap first for a generic cost (N) can be adjusted by a deck: lower = tapped first. */
  /** True while the mana of a creature's activated ability is paid (activated-abilities.ts): mana that only such
   *  abilities may spend counts then (Shang-Chi). */
  isPayingForCreatureAbility = false;

  rankAdjust(_short: string, _kind: string, rank: number): number {
    return rank;
  }

  /** While a kill line is played, a deck may keep a source for later: it is tapped only when no other will do. */
  avoidsSource(_permanent: Permanent): boolean {
    return false;
  }

  /** Taps a source for the mana we are short of (a colour, H = hybrid, N = generic) and adds it to the pool. */
  tap(permanent: Permanent, short: string): void {
    const multiplier = this.mayHaveStaticEffects
      ? multiplierFromPermanents(this, 'manaMultiplier')
      : 1;
    const watchesLand = this.mayHaveStaticEffects && permanent.land !== null;
    // Kinnan, Badgermole Cub: they add to what another nonland permanent made
    const watchers =
      this.mayHaveStaticEffects && permanent.land === null
        ? this.battlefield.filter(
            (other) =>
              other !== permanent &&
              rulesOf(other.card)?.onOurPermanentTappedForMana,
          )
        : [];
    const poolBefore =
      multiplier !== 1 || watchesLand || watchers.length
        ? { ...this.pool }
        : null;
    tapForMana(this, permanent, short);
    if (poolBefore === null) {
      if (this.mayBeAffectedByOtherPlayers && permanent.land !== null)
        otherPlayersLandTappedForManaTriggers(this, permanent);
      return;
    }
    const manaTypes = Object.keys(this.pool) as (keyof typeof this.pool)[];
    if (multiplier !== 1)
      for (const manaType of manaTypes)
        this.pool[manaType] +=
          (multiplier - 1) * (this.pool[manaType] - poolBefore[manaType]);
    if (watchesLand) {
      // what the land produced, by colour (Caged Sun)
      const produced: Record<string, number> = {};
      for (const manaType of manaTypes)
        produced[manaType] = this.pool[manaType] - poolBefore[manaType];
      landTappedForManaTriggers(this, permanent, produced);
    }
    if (watchers.length) {
      const produced: Record<string, number> = {};
      for (const manaType of manaTypes)
        produced[manaType] = this.pool[manaType] - poolBefore[manaType];
      for (const watcher of watchers)
        rulesOf(watcher.card)!.onOurPermanentTappedForMana!(
          this,
          watcher,
          permanent,
          produced,
        );
    }
    if (this.mayBeAffectedByOtherPlayers && permanent.land !== null)
      otherPlayersLandTappedForManaTriggers(this, permanent);
  }

  takeSnapshot(): GameSnapshot {
    return {
      pool: { ...this.pool },
      tapped: this.battlefield.map((permanent) => permanent.tapped),
      usesThisTurn: this.battlefield.map((permanent) =>
        permanent.usesThisTurn.slice(),
      ),
      paymentsLogged: this.paymentsForLog.length,
      myLife: this.myLife,
      died: this.died,
      spent: this.spent,
    };
  }

  restore(snapshot: GameSnapshot): void {
    this.pool = { ...snapshot.pool };
    this.paymentsForLog.length = Math.min(
      this.paymentsForLog.length,
      snapshot.paymentsLogged,
    );
    const permanentCount = Math.min(
      this.battlefield.length,
      snapshot.tapped.length,
    );
    for (let i = 0; i < permanentCount; i++) {
      this.battlefield[i].tapped = snapshot.tapped[i];
      this.battlefield[i].usesThisTurn = snapshot.usesThisTurn[i].slice();
    }
    this.myLife = snapshot.myLife;
    this.died = snapshot.died;
    this.spent = snapshot.spent;
  }

  /** Treasures and Eldrazi Spawn: mana sources that are sacrificed for their mana. */
  isExpendableManaSource(permanent: Permanent): boolean {
    return (
      permanent.card === TREASURE ||
      permanent.card === ELDRAZI_SPAWN ||
      !!rulesOf(permanent.card)?.isSacrificedForMana
    );
  }

  /** While true, Treasures and Eldrazi Spawn are not mana sources (manaSourceKind gives null). */
  isKeepingExpendableManaBack = false;

  /** Runs a test that pays for real and then restores a snapshot (a restore can't bring back a sacrificed Treasure),
   *  so Treasures and Eldrazi Spawn are kept out of it. */
  withoutExpendableMana<T>(test: () => T): T {
    const wasKeepingThemBack = this.isKeepingExpendableManaBack;
    this.isKeepingExpendableManaBack = true;
    try {
      return test();
    } finally {
      this.isKeepingExpendableManaBack = wasKeepingThemBack;
    }
  }

  /** While true, the planner is trying payments inside a snapshot it will restore: a tapped source's side effect
   *  (Deathrite Shaman exiling a land, Gilded Goose's Food) is skipped, since the snapshot can't undo it. */
  isTestingPaymentsInSnapshot = false;

  /** Runs the planner's test inside a snapshot with isTestingPaymentsInSnapshot set. */
  whileTestingPaymentsInSnapshot<T>(test: () => T): T {
    const wasTesting = this.isTestingPaymentsInSnapshot;
    this.isTestingPaymentsInSnapshot = true;
    try {
      return test();
    } finally {
      this.isTestingPaymentsInSnapshot = wasTesting;
    }
  }

  /** Pays a cost (mana-payment.ts): taps sources into the pool and pays from it. Treasures and Eldrazi Spawn are
   *  spent last. commit = false only tests it (everything is undone). */
  pay(cost: Cost, isInstantOrSorcery = false, commit = true): boolean {
    return payCost(this, cost, isInstantOrSorcery, commit);
  }

  /** What a search planned for the step being played: the sources it tapped for each cost, in order, and the lands
   *  an untap effect untapped (engine/game/search-mana.ts). A deck sets it for a step and clears it after. */
  plannedPayments: PaymentRecord[] = [];

  /** What the last committed payment tapped, and what each source added to the pool ("U", "UB"). */
  lastPayment: { source: Permanent; made: string }[] = [];

  canPay(cost: Cost, isInstantOrSorcery = false): boolean {
    return this.pay(cost, isInstantOrSorcery, false);
  }

  areOpponentsBeaten(): boolean {
    if (this.wonTheGameBy !== null) return true;
    for (let i = 0; i < this.life.length; i++)
      if (!(
        this.life[i] <= 0 ||
        this.opponentLibrarySizes[i] <= 0 ||
        this.poison[i] >= 10
      ))
        return false;
    return true;
  }

  /** Looks for a kill at this step of the turn and, for a deck that plays its lines, plays the one found on a copy
   *  (kill-line.ts). Returns 2 when we win now, 1 when a kill was found that we don't take yet, 0 when none. */
  checkKill(): number {
    return checkForKill(this);
  }

  // ================================================================ zones / drawing
  // Every zone change goes through the functions below, so that the game log can record it at that moment.
  // A card that was taken and not put anywhere yet is on its way (a spell that is resolving).

  /** Takes a card out of a zone (it must be there). Put it somewhere with putCard. */
  takeCard(card: CardDef, fromZone: CardListZone): void {
    removeOrThrow(this[fromZone], card);
    this.moveRecorder?.noteCardLeft(card, LOG_ZONE[fromZone]);
    if (fromZone !== 'graveyard') return;
    if (card.isCreature && this.mayHaveStaticEffects)
      creatureCardLeavesGraveyardTriggers(this, card);
    if (this.graveyardEventDepth > 0) this.cardsLeftDuringGraveyardEvent = true;
    else graveyardLeaveTriggers(this);
  }

  /** While one effect moves several cards out of the graveyard, "one or more cards leave" triggers once. */
  graveyardEventDepth = 0;
  cardsLeftDuringGraveyardEvent = false;
  /** Runs an effect that may move several cards out of the graveyard: their triggers fire once, after it. */
  asOneGraveyardEvent(effect: () => void): void {
    this.graveyardEventDepth++;
    try {
      effect();
    } finally {
      this.graveyardEventDepth--;
    }
    if (this.graveyardEventDepth === 0 && this.cardsLeftDuringGraveyardEvent) {
      this.cardsLeftDuringGraveyardEvent = false;
      graveyardLeaveTriggers(this);
    }
  }

  /** Takes a card out of a zone if it is there. Returns whether it was. */
  takeCardIfThere(card: CardDef, fromZone: CardListZone): boolean {
    if (!this[fromZone].includes(card)) return false;
    this.takeCard(card, fromZone);
    return true;
  }

  /** Takes the card at a position of a zone's list (0 = the first; in the library: the top). */
  takeCardAt(fromZone: CardListZone, index: number): CardDef {
    const [card] = this[fromZone].splice(index, 1);
    if (card === undefined)
      throw new Error(`no card at position ${index} of ${fromZone}`);
    this.moveRecorder?.noteCardLeft(card, LOG_ZONE[fromZone]);
    return card;
  }

  /** Takes every card out of a zone, in the order of its list. */
  takeAllCards(fromZone: CardListZone): CardDef[] {
    const cards = this[fromZone].splice(0);
    if (this.moveRecorder)
      for (const card of cards)
        this.moveRecorder.noteCardLeft(card, LOG_ZONE[fromZone]);
    return cards;
  }

  /** Puts a card into a zone, at the end of its list (in the library: on the bottom). A card another player owns
   *  goes to that player's zone instead. */
  putCard(cardOrBackFace: CardDef, toZone: CardListZone): void {
    // off the battlefield a transformed card is its front face again (Awakened Skyclave)
    const card = frontFaceOf(cardOrBackFace);
    const beingCast = this.anotherPlayersCardBeingCast;
    // another player's spell leaves the stack for its owner's zone (a card of ours of the same name going to hand, a
    // tutor's, is not it; another going elsewhere first is the same card to every zone, as cards of a name are one)
    // Necrodominance: "If a card or token would be put into your graveyard from anywhere, exile it instead."
    if (toZone === 'graveyard' && this.isGraveyardReplacedByExile())
      toZone = 'exile';
    if (beingCast?.card === card && toZone !== 'hand') {
      this.anotherPlayersCardBeingCast = null;
      this.cardsGoingToTheirOwner.push(beingCast);
    }
    if (this.sendToItsOwner(card, toZone)) return;
    this[toZone].push(card);
    this.moveRecorder?.noteCardArrived(card, LOG_ZONE[toZone]);
  }

  /** If this card left our battlefield (or the stack) and another player owns it, it goes to that player's zone; a
   *  goldfish opponent's leaves our game. A copy of a pod game (the planner's, a kill check's) keeps it, so that it never
   *  touches the owner's real game. */
  private sendToItsOwner(card: CardDef, toZone: CardListZone): boolean {
    const index = this.cardsGoingToTheirOwner.findIndex(
      (goingHome) => goingHome.card === card,
    );
    if (index < 0) return false;
    const [{ owner }] = this.cardsGoingToTheirOwner.splice(index, 1);
    if (owner === null) {
      this.moveRecorder?.noteCardGivenAway(card);
      return true;
    }
    if (!this.inArena()) return false;
    this.moveRecorder?.noteCardGivenAway(card);
    owner.receiveOwnCard(card, toZone);
    return true;
  }

  /** One of our cards that another player controlled comes back to a zone of ours. A commander goes to the
   *  command zone (its owner's choice). */
  receiveOwnCard(card: CardDef, toZone: CardListZone): void {
    const zone = this.commanderNames.includes(card.name) ? 'command' : toZone;
    this[zone].push(card);
    this.moveRecorder?.noteCardFromOtherPlayer(card, LOG_ZONE[zone]);
  }

  /** Our exiled card leaves for another player, who casts it (Etali's trigger in a pod). */
  giveExiledCardToAnotherPlayer(card: CardDef): void {
    this.takeCard(card, 'exile');
    this.moveRecorder?.noteCardGivenAway(card);
  }

  /** Opponent `slot`'s exiled card comes to our exile, to be cast from there (Etali): its owner's game is returned (a
   *  pod), or null (a goldfish opponent, whose exile the game doesn't keep). */
  takeCardFromOpponentsExile(slot: number, card: CardDef): CardOfAnotherPlayer {
    const owner = this.takeFromOpponentsExile(slot, card);
    this.exile.push(card);
    this.moveRecorder?.noteCardFromOtherPlayer(card, 'exile');
    return { card, owner };
  }

  /** Opponent `slot`'s card leaves its exile for us: its owner's game. A goldfish game keeps no opponent's exile. */
  takeFromOpponentsExile(
    _slot: number,
    _card: CardDef,
  ): GameCore<unknown> | null {
    return null;
  }

  /** Is this card of opponent `slot` still in its exile? A goldfish game keeps no opponent's exile: yes. */
  isCardInOpponentsExile(_slot: number, _card: CardDef): boolean {
    return true;
  }

  /** The decklist files the goldfish opponents play when an effect needs their real cards (Etali's trigger:
   *  goldfish-opponent-libraries.ts). Default none: their libraries stay a count. */
  goldfishOpponentDecklistFiles(): string[] {
    return [];
  }

  /** Opponent `slot` exiles cards from the top of its library until it exiles a nonland card (Etali). Returns that
   *  card, which waits in its owner's exile, or null. A goldfish game uses goldfish-opponent-libraries.ts; a pod the
   *  real library (Game). */
  exileFromOpponentLibraryUntilNonland(slot: number): CardDef | null {
    return exileFromGoldfishLibraryUntilNonland(this, slot);
  }

  /** Another player gains control of a permanent of ours (or one we control goes back to its owner). It keeps its
   *  owner, it is summoning sick for its new controller, and it does not enter (no enter triggers). */
  giveControlTo(permanent: Permanent, newController: GameCore<unknown>): void {
    removeOrThrow(this.battlefield, permanent);
    this.moveRecorder?.notePermanentGivenAway(permanent);
    if (permanent.owner === null) permanent.owner = this;
    else if (permanent.owner === newController) permanent.owner = null;
    permanent.sick = permanent.card.isCreature;
    newController.battlefield.push(permanent);
    if (hasStaticEffect(permanent.card))
      newController.mayHaveStaticEffects = true;
    if (permanent.token)
      newController.moveRecorder?.noteCardArrived(
        permanent.card,
        'battlefield',
        true,
      );
    else
      newController.moveRecorder?.noteCardFromOtherPlayer(
        permanent.card,
        'battlefield',
      );
  }

  /** Puts cards into a zone, at the end of its list, in the order given. */
  putCards(cards: CardDef[], toZone: CardListZone): void {
    for (const card of cards) this.putCard(card, toZone);
  }

  /** Takes a card out of one zone and puts it at the end of another. */
  moveCard(card: CardDef, fromZone: CardListZone, toZone: CardListZone): void {
    this.takeCard(card, fromZone);
    this.putCard(card, toZone);
  }

  /** Takes the top cards of the library (fewer if it runs out), top card first. */
  takeTopCardsOfLibrary(count: number): CardDef[] {
    const cards = this.library.splice(0, count);
    if (this.moveRecorder)
      for (const card of cards) this.moveRecorder.noteCardLeft(card, 'library');
    return cards;
  }

  /** Puts cards on top of the library; the first one ends up on top. */
  putCardsOnTopOfLibrary(cards: CardDef[]): void {
    this.library.unshift(...cards);
    if (this.moveRecorder)
      for (const card of cards)
        this.moveRecorder.noteCardArrived(card, 'library');
  }

  /** Puts a permanent onto the battlefield (a token comes from nowhere, a card from where it was taken). */
  putOntoBattlefield(permanent: Permanent): void {
    const startingLoyalty = rulesOf(permanent.card)?.startingLoyalty;
    if (permanent.loyalty === undefined && startingLoyalty !== undefined)
      permanent.loyalty =
        startingLoyalty *
        (this.mayHaveStaticEffects
          ? multiplierFromPermanents(this, 'counterMultiplier')
          : 1);
    this.battlefield.push(permanent);
    if (hasStaticEffect(permanent.card)) this.mayHaveStaticEffects = true;
    this.moveRecorder?.noteCardArrived(
      permanent.card,
      'battlefield',
      permanent.token,
    );
  }

  /** Takes a permanent off the battlefield (it must be there). A token is gone; put a card somewhere with putCard. */
  takeFromBattlefield(permanent: Permanent): void {
    removeOrThrow(this.battlefield, permanent);
    if (permanent.land === null) this.hasNonlandPermanentLeftThisTurn = true;
    leaveTheBattlefieldWithAttachments(this, permanent);
    this.moveRecorder?.notePermanentLeft(permanent);
    if (permanent.isAnotherPlayersCard && !permanent.token)
      this.cardsGoingToTheirOwner.push({
        card: permanent.card,
        owner: permanent.owner,
      });
  }

  /** Takes a permanent off the battlefield if it is there. Returns whether it was. */
  takeFromBattlefieldIfThere(permanent: Permanent): boolean {
    if (!this.battlefield.includes(permanent)) return false;
    this.takeFromBattlefield(permanent);
    return true;
  }

  toGraveyard(card: CardDef, _fromLibrary = false): void {
    if (this.isGraveyardReplacedByExile()) {
      this.putCard(card, 'exile'); // (it never reaches the graveyard: no graveyard triggers)
      return;
    }
    this.putCard(card, 'graveyard');
    this.onToGraveyard(card);
    rulesOf(card)?.onPutIntoOurGraveyard?.(this, card);
    if (
      card.isCreature &&
      !this.isPuttingDeadCardInGraveyard &&
      this.mayHaveStaticEffects
    )
      creatureCardToGraveyardTriggers(this, card);
  }
  /** True while a dying permanent's card goes to the graveyard (it died: "from anywhere but the battlefield" is not
   *  it). */
  isPuttingDeadCardInGraveyard = false;

  /** Draws cards. `_source` names the card that makes us draw (a deck may count what each card gives it). */
  draw(count = 1, _source: string | null = null): void {
    for (let i = 0; i < count && !this.died; i++) this.drawOrReplace();
  }
  /** One draw (rules 121.6, 614): the replacements are decided first (a trigger can't resolve in the middle of a
   *  draw), then the cards are drawn one at a time, each with its triggers. */
  private drawOrReplace(): void {
    this.cardsDecidedForThisDraw = 0;
    const cardCount = this.cardsOneDrawGives([]);
    for (let i = 0; i < cardCount && !this.died; i++) this.drawOneCard();
  }
  /** How many cards a draw gives: a "draw two instead" that applies and hasn't replaced this draw yet makes it two
   *  draws, each of which the others may replace again (Vnwxt and Teferi's Ageless Insight: four). */
  private cardsOneDrawGives(appliedReplacements: Permanent[]): number {
    const replacement = drawReplacementFor(this, appliedReplacements);
    if (replacement === null) {
      this.cardsDecidedForThisDraw += 1;
      return 1;
    }
    const applied = [...appliedReplacements, replacement];
    return this.cardsOneDrawGives(applied) + this.cardsOneDrawGives(applied);
  }
  /** The cards of the draw being decided so far (cardsOneDrawGives): the first is the first of the draw step. */
  private cardsDecidedForThisDraw = 0;
  /** One card from the top of the library to our hand, then what drawing it triggers. */
  private drawOneCard(): void {
    if (this.died) return;
    if (!this.library.length) {
      this.drawFromEmptyLibrary();
      return;
    }
    if (!this.firstDrawDone) replacementsOfFirstDraw(this);
    this.firstDrawDone = true;
    // (Scion of Halaster may have put the last card into the graveyard)
    if (!this.library.length) {
      this.drawFromEmptyLibrary();
      return;
    }
    this.putCard(this.takeTopCardsOfLibrary(1)[0], 'hand');
    this.cardsDrawnThisTurn += 1;
    this.hasDrawnInThisDrawStep = true;
    triggersOnCardDrawn(this);
    this.podAnnounceCardDrawn();
  }
  /** We drew a card: a pod tells the other players (Game). */
  podAnnounceCardDrawn(): void {}
  /** The cards each goldfish opponent has drawn in the current turn: none on our turn; in the window on the
   *  opponents' turns (playOpponentsEndStep) the last opponent's draw step has given it one. */
  goldfishOpponentCardsDrawnThisTurn: number[] = [];
  /** Opponent `slot` drew its `drawNumber`th card of this turn (Smothering Tithe, Faerie Mastermind). */
  onOpponentDrawsCard(slot: number, drawNumber: number): void {
    opponentDrawTriggers(this, slot, drawNumber);
  }
  /** How many cards opponent `slot` has drawn in the current turn. */
  opponentCardsDrawnThisTurn(slot: number): number {
    return this.goldfishOpponentCardsDrawnThisTurn[slot] ?? 0;
  }
  /** The colour the next untapped land makes under Rain of Filth, before it is sacrificed for {B}. */
  colourFromLandsUnderRainOfFilth(): 'B' | 'U' {
    return 'B';
  }
  /** May the engine cast Mnemonic Betrayal from our hand as our turn starts, for what the opponents' graveyards hold
   *  (castMnemonicBetrayalIfWorthIt)? A deck that needs the mana for its own win says no. */
  wantsToCastMnemonicBetrayal(_betrayal: CardDef): boolean {
    return true;
  }
  /** The opponent whose next turn comes last searches for a card and puts it on top (Scheming Symmetry): nothing to a
   *  goldfish opponent, a real search in a pod (Game). */
  lastOpponentTutorsToTop(): void {}
  /** Opponent `slot` draws cards (Gleaming Splendor's target): a goldfish opponent's draws are counted for our
   *  triggers; a pod's are real (Game). */
  opponentDraws(slot: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const drawNumber = this.opponentCardsDrawnThisTurn(slot) + 1;
      this.goldfishOpponentCardsDrawnThisTurn[slot] = drawNumber;
      this.onOpponentDrawsCard(slot, drawNumber);
    }
  }
  /** A draw from an empty library (rule 704.5b): we lose, unless a permanent replaces the draw (Laboratory Maniac and
   *  Jace win, Ormos takes counters, Living Conundrum skips it); with several, emptyLibraryReplacementToApply picks. */
  drawFromEmptyLibrary(): void {
    if (this.wonTheGameBy !== null) return;
    const replacements = this.battlefield.filter(
      (permanent) =>
        rulesOf(this.effectiveCard(permanent))
          ?.insteadOfDrawingFromEmptyLibrary,
    );
    if (!replacements.length) {
      this.died = true;
      this.say('draw from an empty library: we lose');
      return;
    }
    const chosen = this.emptyLibraryReplacementToApply(replacements);
    rulesOf(this.effectiveCard(chosen))!.insteadOfDrawingFromEmptyLibrary!(
      this,
      chosen,
    );
  }
  /** Which of these permanents replaces a draw from an empty library (the controller's choice). Default: one that
   *  wins the game, else the first. */
  emptyLibraryReplacementToApply(replacements: Permanent[]): Permanent {
    return (
      replacements.find(
        (permanent) => rulesOf(this.effectiveCard(permanent))?.winsTheGame,
      ) ?? replacements[0]
    );
  }
  /** How we won the game other than by the opponents' life, library or poison ('mill': Laboratory Maniac; 'Toad'),
   *  or null. areOpponentsBeaten reads it. */
  wonTheGameBy: string | null = null;
  /** Thassa's Oracle's enter trigger is on the stack: a deck may cast a spell in response (the Oracle decks empty
   *  their library now, so a counter on Oracle leaves it: oracle-combo-deck.ts). */
  respondToOracleTrigger(): void {}

  /** We win the game ("you win the game"). */
  winTheGame(how: string): void {
    this.wonTheGameBy = how;
  }
  /** Is the next card we draw the first one of our draw step (Teferi's Ageless Insight)? */
  isFirstDrawOfOurDrawStep(): boolean {
    return (
      this.step === 'draw' &&
      !this.hasDrawnInThisDrawStep &&
      this.cardsDecidedForThisDraw === 0 &&
      this.isOurTurn()
    );
  }
  /** The card a permanent is now: its own, or what it became a copy of (Permanent.copyOf). The draw triggers and
   *  replacements read it. */
  effectiveCard(permanent: Permanent): CardDef {
    return permanent.copyOf ?? permanent.card;
  }
  /** The permanent becomes a copy of this card (rule 707: Aurora Shifter, which keeps its own abilities). */
  becomeCopy(permanent: Permanent, card: CardDef): void {
    permanent.copyOf = card;
    this.say(`${permanent.card.name} becomes a copy of`, card);
  }
  /** The enchantment of ours Copy Enchantment enters as a copy of, among those `isUseful` accepts: the one we value
   *  most on the battlefield, or null for none. */
  enchantmentToCopy(
    copy: Permanent,
    isUseful: (enchantment: CardDef) => boolean,
  ): Permanent | null {
    const options = this.battlefield.filter(
      (permanent) =>
        permanent !== copy &&
        permanent.card.types.has('enchantment') &&
        isUseful(permanent.card),
    );
    return options.length
      ? firstMax(options, (permanent) => this.battlefieldValue(permanent.card))
      : null;
  }
  /** Two permanents exchange text boxes (Deadpool, Trading Card): each gets the text the other has now. */
  exchangeTextBoxes(first: Permanent, second: Permanent): void {
    const firstText = first.textBoxOf ?? first.card;
    first.textBoxOf = second.textBoxOf ?? second.card;
    second.textBoxOf = firstText;
    this.say(first.card, 'and', second.card, 'exchange text boxes');
  }
  /** The other creature of ours Deadpool, Trading Card exchanges text boxes with as he enters, or null not to.
   *  Default: none (an exchange loses both cards' own abilities). */
  creatureToExchangeTextBoxWith(_deadpool: Permanent): Permanent | null {
    return null;
  }
  /** The other creature of ours a hasty token copy is made of (Jaxis, the Troublemaker; Rionya, Fire Dancer), or null
   *  for none. Default: the one we value most on the battlefield; a legendary one only when there is no other (its
   *  copy is put away by the legend rule once its enter trigger has run). */
  creatureToMakeTokenCopyOf(source: Permanent): Permanent | null {
    const others = this.creatures().filter((creature) => creature !== source);
    const nonlegendary = others.filter(
      (creature) => !creature.card.types.has('legendary'),
    );
    const candidates = nonlegendary.length ? nonlegendary : others;
    return candidates.length
      ? firstMax(candidates, (creature) => this.battlefieldValue(creature.card))
      : null;
  }
  /** The creature Cursed Mirror becomes a copy of as it enters, or null to stay a rock. Default: our creature whose
   *  enter trigger is worth the most (blinkValue). */
  creatureForCursedMirrorToCopy(mirror: Permanent): Permanent | null {
    return bestCreatureToBlink(
      this,
      (creature) => creature !== mirror && !!rulesOf(creature.card)?.onEnter,
    );
  }
  /** Chandra, Flameshaper's +2: which of the exiled cards we may play this turn. Default: the one cardValue likes
   *  most. */
  cardToPlayOfExiled(cards: CardDef[]): CardDef | null {
    return cards.length
      ? firstMax(cards, (card) => this.cardValue(card))
      : null;
  }
  /** The other creature of ours this one becomes a copy of (Aurora Shifter's {E}{E}), or null not to. Default: the
   *  nonlegendary one we value most on the battlefield, if it is worth more than the source. */
  creatureToBecomeACopyOf(source: Permanent): Permanent | null {
    const candidates = this.creatures().filter(
      (creature) =>
        creature !== source && !creature.card.types.has('legendary'),
    );
    if (!candidates.length) return null;
    const best = firstMax(candidates, (creature) =>
      this.battlefieldValue(creature.card),
    );
    return this.battlefieldValue(best.card) > this.battlefieldValue(source.card)
      ? best
      : null;
  }
  /** The creature of ours an equip ability attaches this Equipment to when the deck names none. Default: the one we
   *  value most on the battlefield (what it gives is mostly protection or a bonus for it). */
  creatureToEquip(_equipment: Permanent): Permanent | null {
    const creatures = this.creatures();
    return creatures.length
      ? firstMax(creatures, (creature) => this.battlefieldValue(creature.card))
      : null;
  }
  /** The creature of ours this Aura enters attached to (null: it goes to the graveyard). Default: the most
   *  powerful one. */
  creatureToEnchant(_aura: Permanent): Permanent | null {
    const creatures = this.creatures();
    return creatures.length
      ? firstMax(creatures, (creature) => this.power(creature))
      : null;
  }
  /** What a spell's rule leaves until the spell is in the graveyard (its enter triggers see the spell there: Saw in
   *  Half's token copies of Archaeomancer return Saw in Half). Run by runAfterSpellResolves. */
  afterSpellResolves: (() => void)[] = [];
  runAfterSpellResolves(): void {
    const steps = this.afterSpellResolves;
    this.afterSpellResolves = [];
    for (const step of steps) step();
  }
  /** The last spell we cast, and its mode (Slick Imitator copies it). */
  lastSpellCast: { card: CardDef; mode: string | null } | null = null;
  /** The instant or sorcery of ours on the stack now, from its cast triggers until it resolves (Uyo copies it), else
   *  null. */
  instantOrSorceryBeingCast: { card: CardDef; mode: string | null } | null =
    null;

  /** Discards cards, the ones we want least first. `_source` names the card that makes us discard. */
  discard(count: number, _source: string | null = null): void {
    for (let i = 0; i < count; i++) {
      if (!this.hand.length) return;
      const card = firstMin(
        this.hand,
        (otherCard) =>
          this.discardValue(otherCard) +
          (this.cardsTheKillLineNeeds.has(otherCard.name) ? 1000 : 0),
      );
      this.discardCard(card);
    }
  }
  /** Discards this card of our hand (our own discard rule picks it, so does an opponent's Thoughtseize). */
  discardCard(card: CardDef): void {
    this.takeCard(card, 'hand');
    this.toGraveyard(card);
    this.say('discard', card);
    this.podAnnounceDiscards(1);
    this.discardedCardTriggers(card);
  }
  /** Discards our whole hand (Windfall, Lion's Eye Diamond). Returns how many cards were discarded. */
  discardHand(): number {
    const discardedCards = this.takeAllCards('hand');
    for (const discarded of discardedCards) this.toGraveyard(discarded);
    this.podAnnounceDiscards(discardedCards.length);
    for (const discarded of discardedCards)
      this.discardedCardTriggers(discarded);
    return discardedCards.length;
  }
  /** "Whenever you discard a card" triggers of our permanents (Necropotence exiles it), for every way to discard. */
  discardedCardTriggers(card: CardDef): void {
    for (const permanent of this.battlefield)
      rulesOf(permanent.card)?.onWeDiscard?.(this, permanent, card);
  }
  /** Do we skip our draw step (Necropotence)? */
  skipsOurDrawStep(): boolean {
    return this.battlefield.some(
      (permanent) => rulesOf(permanent.card)?.skipsOurDrawStep === true,
    );
  }
  /** Necropotence and Necrodominance: how much life we pay at the end of our turn, a card for each. By default up to
   *  a full hand (seven, five under Necrodominance), keeping NECROPOTENCE_LIFE_FLOOR life; a deck can choose
   *  otherwise. */
  lifeToPayForNecropotence(fullHand = FULL_HAND): number {
    return Math.max(
      0,
      Math.min(
        fullHand - this.hand.length,
        this.myLife - NECROPOTENCE_LIFE_FLOOR,
        this.library.length,
      ),
    );
  }

  scry(count: number, surveil = false): void {
    const top = this.takeTopCardsOfLibrary(count);
    const keep: CardDef[] = [],
      away: CardDef[] = [];
    for (const card of top)
      ((surveil ? this.discardValue(card) : this.cardValue(card)) >= 40
        ? keep
        : away
      ).push(card);
    sortDesc(keep, (card) => this.cardValue(card));
    this.putCardsOnTopOfLibrary(keep);
    if (surveil) this.cardsFromLibraryToGraveyard(away);
    else for (const otherCard of away) this.putCard(otherCard, 'library');
  }

  /** Sensei's Divining Top: the order the top cards go back in, the first on top. Default: the card we value most
   *  on top. */
  orderTopCardsOfLibrary(cards: CardDef[]): CardDef[] {
    return sortDesc(cards.slice(), (card) => this.cardValue(card));
  }

  /** Isochron Scepter enters: which of these instants (never empty) it exiles, or null for none. Default: the one we
   *  value most. */
  cardToExileWithIsochronScepter(options: CardDef[]): CardDef | null {
    return firstMax(options, (card) => this.cardValue(card));
  }

  /** Chrome Mox enters: do we exile a card from our hand with it? Default yes. A loop that casts it again and again
   *  must not. */
  wantsToImprintOnChromeMox(): boolean {
    return true;
  }

  /** A cost that taps an untapped permanent we control (Springleaf Drum, Jaspera Sentinel): which one of
   *  `candidates` (never null or empty here)? Default: the one we value least. */
  permanentToTapForCost(
    _source: Permanent,
    candidates: Permanent[],
  ): Permanent {
    return firstMin(candidates, (other) => this.battlefieldValue(other.card));
  }

  /** Taps a permanent as part of a cost; its "becomes tapped" trigger (Gran-Gran) waits until the spell paid for has
   *  left our hand, as for a permanent tapped for mana. */
  tapAsCost(permanent: Permanent): void {
    permanent.tapped = true;
    if (this.hasBecomesTappedTrigger(permanent))
      this.tappedForManaWaiting.push(permanent);
  }

  /** Cards we draw at the beginning of the next upkeep, ours or another player's (Mishra's Bauble). */
  cardsToDrawAtNextUpkeep = 0;

  shuffle(): void {
    this.rng.shuffle(this.library);
  }

  doTutor(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spentCard: string | null = null,
  ): void {
    if (this.avoidsSearchingLibrary()) return;
    this.searchLibrary(() => {
      const otherCard = this.tutorTarget(allowed, toTop, spentCard, true);
      if (otherCard === null || this.opponentTakesFoundCard(otherCard)) return;
      this.takeCard(otherCard, 'library');
      this.shuffle();
      if (toTop) this.putCardsOnTopOfLibrary([otherCard]);
      else this.putCard(otherCard, 'hand');
      this.say('tutor ->', otherCard, toTop ? '(top)' : '');
    });
  }

  /** How many times the Ring tempted us, and our Ring-bearer's name (engine/card-rules/the-ring.ts). */
  ringTempts = 0;
  ringBearerName: string | null = null;
  /** "name|slot" for each opponent a creature of that name dealt combat damage this game (Gollum, Obsessed Stalker). */
  combatHitsThisGame: string[] = [];
  /** A creature of ours dealt combat damage to opponent `slot`. */
  recordCombatHit(creatureName: string, slot: number): void {
    const key = `${creatureName}|${slot}`;
    if (!this.combatHitsThisGame.includes(key))
      this.combatHitsThisGame.push(key);
  }
  /** Has a creature of ours with this name dealt combat damage to opponent `slot` this game? */
  wasHitBy(creatureName: string, slot: number): boolean {
    return this.combatHitsThisGame.includes(`${creatureName}|${slot}`);
  }

  /** Our suspended cards, waiting in exile (engine/game/suspend.ts). */
  suspendedCards: SuspendedCard[] = [];
  /** Suspends this card from our hand (pays its suspend cost, exiles it with its time counters). False when it can't. */
  suspend(card: CardDef): boolean {
    return suspendCard(this, card);
  }

  /** While an opponent controls Opposition Agent (engine/card-rules/stax.ts), a card we found in our library is
   *  exiled instead, and that opponent may play it: true when it was taken (the search gets nothing). The card must
   *  still be in our library. */
  opponentTakesFoundCard(card: CardDef): boolean {
    if (!this.mayFaceStax) return false;
    const taker = opponentTakingOurSearches(this);
    if (!taker) return false;
    this.takeCard(card, 'library');
    this.putCard(card, 'exile');
    this.shuffle();
    this.say(taker.permanent.card, 'takes the card we found:', card);
    this.podGiveExiledCard(taker.controller, card, taker.permanent.card.name);
    return true;
  }
  /** Another player (`taker`) may play this card of ours from our exile for the rest of the game (a pod: Game). */
  podGiveExiledCard(_taker: GameCore, _card: CardDef, _source: string): void {}

  /** Set while one search of our library goes on (searchLibrary). */
  isSearchingLibrary = false;
  /** We search our library (a tutor, a land search): `search` takes the cards. However many it takes, it is one
   *  search, which a pod hears of as it ends (Ob Nixilis, Unshackled). A search inside it is part of it. */
  searchLibrary<Result>(search: () => Result): Result {
    if (this.isSearchingLibrary) return search();
    this.isSearchingLibrary = true;
    const result = search();
    this.isSearchingLibrary = false;
    this.podAnnounceLibrarySearch();
    return result;
  }

  // ================================================================ effects of common cards
  /** What a spell does when it resolves: the engine's card rules (engine/card-rules/) first, then the engine's topic
   *  files. Other cards go to the deck's resolveOther(). */
  resolve(
    card: CardDef,
    fromGraveyard = false,
    mode: string | null = null,
  ): void {
    this.asOneGraveyardEvent(() =>
      this.resolveWithoutBatching(card, fromGraveyard, mode),
    );
  }
  private resolveWithoutBatching(
    card: CardDef,
    fromGraveyard: boolean,
    mode: string | null,
  ): void {
    if (resolveStolenRemoval(this, card)) return;
    if (resolveSpellByRules(this, card, { fromGraveyard, mode })) return;
    if (resolveSacrificeDrawSpell(this, card)) return;
    if (resolveLandSearch(this, card)) return;
    if (resolveReanimationSpell(this, card)) return;
    if (resolveBlinkSpell(this, card)) return;
    if (resolveFlashSpell(this, card)) return;
    if (resolveGraveyardCopySpell(this, card, mode)) return;
    this.resolveOther(card, fromGraveyard, mode);
  }

  /** Untaps up to count tapped lands, the ones that make the most mana first (untap-lands.ts). */
  untapLands(count: number): void {
    untapBestLands(this, count);
  }

  enter(
    card: CardDef,
    from: Zone = 'hand',
    options: { token?: boolean; tapped?: boolean } = {},
  ): Permanent {
    const permanent = new Permanent(card);
    if (options.token || card.isToken) permanent.token = true;
    else if (this.anotherPlayersCardBeingCast?.card === card)
      this.keepOwnerOfCardBeingCast(permanent);
    if (options.tapped) permanent.tapped = true;
    if (entersPrepared(card)) permanent.isPrepared = true;
    this.putOntoBattlefield(permanent);
    if (card.name === 'Baleful Strix') this.draw(1);
    const untap = Facts.UNTAP_ON_ETB[card.name];
    if (untap)
      for (let i = 0; i < enterTriggerCount(this, permanent); i++)
        this.untapLands(untap);
    reanimateAsAuraEnters(this, card);
    this.onEnter(permanent, from);
    if (this.mayBeAffectedByOtherPlayers && this.isCreatureNow(permanent))
      this.podAnnounceCreatureEnters(permanent);
    return permanent;
  }

  /** Another player's permanent spell we cast resolves: we control the permanent, its owner keeps it. */
  private keepOwnerOfCardBeingCast(permanent: Permanent): void {
    const owner = this.anotherPlayersCardBeingCast!.owner;
    this.anotherPlayersCardBeingCast = null;
    if (owner === null) permanent.isOwnedByGoldfishOpponent = true;
    else permanent.owner = owner;
  }

  /** Cascade: from the top, the first nonland card that costs less; a permanent is cast for free (its cast triggers
   *  run), the rest (and an instant or sorcery found) go to the bottom. */
  cascade(manaValue: number): void {
    const exiled: CardDef[] = [];
    let found: CardDef | null = null;
    while (this.library.length) {
      const card = this.takeTopCardsOfLibrary(1)[0];
      if (card.land === null && card.manaValue < manaValue) {
        found = card;
        break;
      }
      exiled.push(card);
    }
    if (found && !found.isInstantOrSorcery) {
      this.say('cascade into', found);
      this.enter(found, 'library');
      permanentSpellCastTriggers(this, found, 0);
    } else if (found) exiled.push(found);
    this.putCards(exiled, 'library');
  }

  /** "You may cast a spell with mana value N or less from your hand for free" (Rishkar's Expertise): the permanent
   *  we want most on the battlefield (its cast triggers run). */
  castFreeSpellFromHand(maxManaValue: number): void {
    const choices = this.hand.filter(
      (card) => card.land === null && card.manaValue <= maxManaValue,
    );
    if (!choices.length) return;
    const chosen = this.spellToCastForFree(choices);
    if (chosen.isInstantOrSorcery) {
      this.say('cast for free:', chosen);
      this.castInstantOrSorcery(chosen, false, new Cost());
      return;
    }
    this.takeCard(chosen, 'hand');
    this.say('cast for free:', chosen);
    this.enter(chosen);
    permanentSpellCastTriggers(this, chosen, 0);
  }

  /** Reveals cards from the top of the library until a creature card and takes it out; the rest go to the bottom in a
   *  random order. Null (nothing changes) if there is no creature card. */
  revealUntilCreature(): CardDef | null {
    const index = this.library.findIndex((card) => card.isCreature);
    if (index < 0) return null;
    const revealed = this.takeTopCardsOfLibrary(index);
    const [creature] = this.takeTopCardsOfLibrary(1);
    this.rng.shuffle(revealed);
    this.putCards(revealed, 'library');
    return creature;
  }

  /** Polymorph: reveals cards until a creature card and takes it out; the other cards revealed are shuffled into the
   *  library (all of it is shuffled). Null if there is no creature card. */
  revealUntilCreatureAndShuffleIn(): CardDef | null {
    const index = this.library.findIndex((card) => card.isCreature);
    const revealed = this.takeTopCardsOfLibrary(
      index < 0 ? this.library.length : index,
    );
    const creature = index < 0 ? null : this.takeTopCardsOfLibrary(1)[0];
    this.putCards(revealed, 'library');
    this.shuffle();
    return creature;
  }

  /** Doomsday's pile: the (up to five) cards to keep from `candidates` (our library and graveyard), the card to be
   *  on top first. Anything not returned, or not a candidate, is ignored; a short pile is filled up in the default
   *  order. Default: the five we value most, the most valuable on top. */
  doomsdayPile(candidates: CardDef[]): CardDef[] {
    return candidates
      .slice()
      .sort((first, second) => this.cardValue(second) - this.cardValue(first))
      .slice(0, 5);
  }

  /** Hullbreaker Horror's trigger: the permanent of ours it returns to our hand (a deck's loop casts it again), or
   *  null to return an opponent's (a pod). Default: none. */
  ownPermanentToReturnWithHullbreaker(): Permanent | null {
    return null;
  }

  /** The creature of ours Polymorph (or Proteus Staff) targets, or null for none. Default: the creature we value
   *  least on the battlefield (a cheap one), not a commander. */
  creatureToPolymorph(): Permanent | null {
    const creatures = this.creatures();
    const others = creatures.filter(
      (creature) => !this.commanderNames.includes(creature.card.name),
    );
    const candidates = others.length ? others : creatures;
    return candidates.length
      ? firstMin(candidates, (creature) => this.battlefieldValue(creature.card))
      : null;
  }

  /** Which of the two top cards Scion of Halaster puts into the graveyard (the other stays on top, then we draw it).
   *  Default: the one we'd rather discard. */
  cardToPutInGraveyardWithScion(topTwoCards: [CardDef, CardDef]): CardDef {
    const [topCard, secondCard] = topTwoCards;
    return this.discardValue(topCard) < this.discardValue(secondCard)
      ? topCard
      : secondCard;
  }

  /** Put a creature card from our graveyard onto the battlefield. */
  reanimate(
    card: CardDef,
    options: { tapped?: boolean; counters?: number } = {},
  ): Permanent {
    this.takeCardIfThere(card, 'graveyard');
    const permanent = this.enter(card, 'graveyard', { tapped: options.tapped });
    if (options.counters) this.addCounters(permanent, options.counters);
    this.say('  reanimate', card);
    return permanent;
  }

  /** Gale's trigger: which of these instant or sorcery cards in our graveyard (the other type than the spell cast
   *  from hand, and payable) to cast now, or null for none. By default the one cardValue likes most. */
  instantOrSorceryToCastFromGraveyard(
    _spellCastFromHand: CardDef,
    options: CardDef[],
  ): CardDef | null {
    return options.length
      ? firstMax(options, (card) => this.cardValue(card))
      : null;
  }

  /** The creature card in our graveyard we'd most like back (by reanimationValue). */
  bestCreatureInGraveyard(
    isWanted: (card: CardDef) => boolean = () => true,
  ): CardDef | null {
    const cards = this.graveyard.filter(
      (card) => card.isCreature && isWanted(card),
    );
    return cards.length
      ? firstMax(cards, (card) => this.reanimationValue(card))
      : null;
  }

  /** Create n tokens (each one "enters" and triggers onEnter). */
  createTokens(
    card: CardDef,
    count = 1,
    options: { tapped?: boolean } = {},
  ): Permanent[] {
    const tokenCount = this.mayHaveStaticEffects
      ? count * multiplierFromPermanents(this, 'tokenMultiplier')
      : count;
    return this.createTokenGroup(new Array(tokenCount).fill(card), options);
  }

  /** Create these tokens at once (one event: Peregrin Took adds one Food to it, Academy Manufactor replaces its
   *  Foods, Clues and Treasures). Each one enters, then the "whenever you create a token" triggers run for it. */
  createTokenGroup(
    tokens: CardDef[],
    options: { tapped?: boolean } = {},
  ): Permanent[] {
    if (!tokens.length) return [];
    const group = this.mayHaveStaticEffects
      ? tokensWeCreate(this, tokens)
      : tokens.map((card) => ({ card, isAdded: false }));
    this.hasCreatedTokenThisTurn = true;
    const out: Permanent[] = [];
    // a token a permanent adds (Peregrin Took's Food) enters untapped, though the others enter tapped
    for (const { card, isAdded } of group) {
      const token = this.enter(card, 'token', {
        token: true,
        tapped: options.tapped && !isAdded,
      });
      out.push(token);
      if (this.mayHaveStaticEffects) tokenCreatedTriggers(this, token);
    }
    return out;
  }

  // ================================================================ creatures
  /** Our creature with the most power, or null without one. */
  biggestCreature(): Permanent | null {
    const creatures = this.creatures();
    return creatures.length
      ? creatures.reduce((biggest, creature) =>
          this.power(creature) > this.power(biggest) ? creature : biggest,
        )
      : null;
  }
  creatures(): Permanent[] {
    return this.battlefield.filter((permanent) =>
      this.isCreatureNow(permanent),
    );
  }

  /** A creature card is a creature, except a Theros god while our devotion is below what it needs ("As long as your
   *  devotion to blue is less than five, Thassa isn't a creature"). */
  isCreatureNow(permanent: Permanent): boolean {
    if (permanent.isEarthbent || permanent.untilEndOfTurn?.isCreature)
      return true;
    if (!permanent.card.isCreature) return false;
    const needed = C.devotionToBeCreature(permanent.card);
    if (needed === null) return true;
    let devotion = 0;
    for (const colour of needed.colours) devotion += this.devotion(colour);
    return devotion >= needed.atLeast;
  }

  power(permanent: Permanent): number {
    return Math.max(
      0,
      permanent.card.power +
        permanent.counters +
        permanent.powerMod +
        (permanent.untilEndOfTurn?.power ?? 0) +
        this.powerBonus(permanent),
    );
  }

  toughness(permanent: Permanent): number {
    return (
      permanent.card.toughness +
      permanent.counters +
      permanent.toughnessMod +
      (permanent.untilEndOfTurn?.toughness ?? 0) +
      this.toughnessBonus(permanent)
    );
  }

  /** An effect gives this permanent something until end of turn ("gets +2/+2 and gains menace until end of turn");
   *  it adds to what it has already. Cleanup ends it: endUntilEndOfTurnEffects. */
  giveUntilEndOfTurn(
    permanent: Permanent,
    gift: Partial<UntilEndOfTurn>,
  ): void {
    const given = (permanent.untilEndOfTurn ??= {
      power: 0,
      toughness: 0,
      keywords: [],
      firebending: 0,
    });
    given.power += gift.power ?? 0;
    if (gift.isCreature) given.isCreature = true;
    given.toughness += gift.toughness ?? 0;
    given.firebending += gift.firebending ?? 0;
    for (const keyword of gift.keywords ?? [])
      if (!given.keywords.includes(keyword)) given.keywords.push(keyword);
    if (gift.abilities)
      given.abilities = [...(given.abilities ?? []), ...gift.abilities];
  }

  /** The cleanup step of a turn (ours, or in a pod another player's): the until-end-of-turn effects end. */
  endUntilEndOfTurnEffects(): void {
    for (const permanent of this.battlefield) permanent.untilEndOfTurn = null;
    this.mayPlayFromGraveyardThisTurn = false;
  }
  /** Yawgmoth's Will resolved this turn: we may play lands and cast spells from our graveyard, and cards that would
   *  go to our graveyard are exiled instead (graveyard-casting.ts). */
  mayPlayFromGraveyardThisTurn = false;

  /** Does this permanent have the keyword itself: printed, given until end of turn, or given to it by a permanent of
   *  ours (Ardyn's Demons)? (What our cards give all our creatures is ourCreaturesHave.) */
  hasOwnKeyword(permanent: Permanent, keyword: string): boolean {
    return (
      permanent.card.keywords.has(keyword) ||
      (permanent.untilEndOfTurn?.keywords.includes(keyword) ?? false) ||
      (this.mayHaveStaticEffects &&
        isKeywordGivenByOurPermanents(this, permanent, keyword))
    );
  }

  /** A creature dies (destroyed or sacrificed): tokens are gone, cards go to the graveyard. */
  dies(permanent: Permanent): void {
    if (!this.battlefield.includes(permanent)) return;
    this.takeFromBattlefield(permanent);
    if (!permanent.token) {
      this.isPuttingDeadCardInGraveyard = true;
      this.toGraveyard(permanent.card);
      this.isPuttingDeadCardInGraveyard = false;
    }
    this.onDies(permanent);
    this.onLeave(permanent);
    this.podAnnounceDeath(permanent);
  }

  sacrifice(permanent: Permanent): void {
    const wasOnBattlefield = this.battlefield.includes(permanent);
    const wasSacrificing = this.isSacrificing;
    this.isSacrificing = true;
    this.say('sacrifice', permanent.card);
    this.dies(permanent);
    if (permanent.card === CLUE) clueSacrificed(this);
    this.isSacrificing = wasSacrificing;
    if (!wasOnBattlefield) return;
    if (permanent.card === FOOD) this.foodsSacrificedThisTurn += 1;
    if (this.mayHaveStaticEffects) sacrificeTriggers(this, permanent);
    this.podAnnounceSacrifice(permanent);
  }
  /** Land drops added for this turn only (Summer Bloom, Explore); beginNewTurn clears it. A deck that plays more than
   *  one land a turn counts it (Aesi's dropsAllowed). */
  extraLandDropsThisTurn = 0;
  /** The land a spell makes us sacrifice (Harrow, Entish Restoration): a tapped basic, else a tapped land, else any. */
  chooseLandToSacrifice(): Permanent | undefined {
    const lands = this.landsOnBattlefield();
    return (
      lands.find((permanent) => permanent.tapped && permanent.land!.basic) ??
      lands.find((permanent) => permanent.tapped) ??
      lands[0]
    );
  }
  /** The Forest a cost makes us sacrifice (Orcish Lumberjack), or null for none: a tapped one, a basic first. */
  forestToSacrifice(): Permanent | null {
    const forests = this.landsOnBattlefield().filter(
      (permanent) => permanent.land!.forest,
    );
    return (
      forests.find((permanent) => permanent.tapped && permanent.land!.basic) ??
      forests.find((permanent) => permanent.tapped) ??
      forests[0] ??
      null
    );
  }
  /** The life we keep when we pay life for mana (Treasonous Ogre). */
  lifeToKeepWhenPayingLifeForMana(): number {
    return LIFE_TO_KEEP_WHEN_PAYING_LIFE_FOR_MANA;
  }
  /** The top cards of our library into our graveyard. */
  millOurselves(count: number): CardDef[] {
    const milled = this.takeTopCardsOfLibrary(
      Math.min(count, this.library.length),
    );
    this.cardsFromLibraryToGraveyard(milled);
    return milled;
  }
  /** These cards, already taken from our library, go to our graveyard as one event: "whenever one or more creature
   *  cards are put into your graveyard from your library" triggers once (Sidisi, Colossal Grave-Reaver). */
  cardsFromLibraryToGraveyard(cards: CardDef[]): void {
    for (const card of cards) this.toGraveyard(card, true);
    const creatureCards = cards.filter((card) => card.isCreature);
    if (creatureCards.length) millTriggers(this, creatureCards);
  }
  /** Ripples of Undeath: the card among those milled we pay {1} and 3 life for, or null. Default: the one we most
   *  want in hand, while we have more than 15 life. */
  cardToTakeFromRipples(milled: CardDef[]): CardDef | null {
    if (this.myLife <= 15 || !milled.length) return null;
    return firstMax(milled, (card) => this.returnToHandValue(card));
  }
  /** The colour of the one mana a landfall card adds (Lotus Cobra). Default: our colour the pool has least of. */
  landfallManaColour(_source: Permanent): string {
    return firstMin(
      this.colors,
      (colour) => this.pool[colour as keyof typeof this.pool],
    );
  }
  /** Terastodon: up to `limit` noncreature permanents of ours to destroy for a 3/3 Elephant each. Default: our
   *  noncreature tokens, then basic lands beyond the eighth. */
  permanentsToTradeForElephants(limit: number): Permanent[] {
    const tokens = this.battlefield.filter(
      (permanent) => permanent.token && !permanent.card.isCreature,
    );
    const spareLands = this.landsOnBattlefield()
      .filter((land) => land.card.land?.basic)
      .slice(0, Math.max(0, this.landsOnBattlefield().length - 8));
    return [...tokens, ...spareLands].slice(0, limit);
  }
  /** Crackle with Power: damage `count` of the opponents' creatures and planeswalkers that it kills (a pod only). */
  podDamagePermanents(
    _count: number,
    _damage: number,
    _sourceName: string,
  ): void {}
  /** Land cards from our graveyard to the battlefield tapped: all of them, or the first few. One graveyard event. */
  returnLandsFromGraveyard(maxCount = Infinity): void {
    const lands = this.graveyard
      .filter((card) => card.land !== null)
      .slice(0, maxCount);
    this.asOneGraveyardEvent(() => {
      for (const card of lands) {
        this.takeCard(card, 'graveyard');
        const land = new Permanent(card, card.land, true);
        land.sick = isLandCreature(card);
        this.putOntoBattlefield(land);
        this.onLandEnter(land, false);
      }
    });
  }
  /** Puts counters on a permanent of ours (a doubler multiplies them). */
  /** Counters that are not +1/+1 counters (quest, oil, ribbon...): a counter doubler doubles them too. */
  addOtherCounters(permanent: Permanent, count: number): void {
    permanent.otherCounters =
      (permanent.otherCounters ?? 0) +
      (this.mayHaveStaticEffects
        ? count * multiplierFromPermanents(this, 'counterMultiplier')
        : count);
  }
  addCounters(permanent: Permanent, count: number): void {
    permanent.counters += this.mayHaveStaticEffects
      ? count * multiplierFromPermanents(this, 'counterMultiplier')
      : count;
    if (count > 0)
      rulesOf(permanent.card)?.onCountersPutOnIt?.(this, permanent);
  }
  creaturesInGraveyard(): number {
    return this.graveyard.filter((card) => card.isCreature).length;
  }
  /** "Search your library for a card, put it into your graveyard" (Vile Entomber): cardToPutInGraveyard picks it. */
  tutorToGraveyard(allowed: (card: CardDef) => boolean): void {
    if (this.avoidsSearchingLibrary()) return;
    this.searchLibrary(() => {
      const candidates = this.library.filter(
        (card) => allowed(card) && !this.graveyard.includes(card),
      );
      if (!candidates.length) return;
      const chosen = this.cardToPutInGraveyard(candidates);
      if (this.opponentTakesFoundCard(chosen)) return;
      this.takeCardIfThere(chosen, 'library');
      this.cardsFromLibraryToGraveyard([chosen]);
      this.shuffle();
    });
  }
  /** Which card a graveyard tutor puts into our graveyard: the one we most want on the battlefield (to reanimate). */
  cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    return firstMax(candidates, (card) => this.battlefieldValue(card));
  }
  /** Which card of our graveyard Noxious Revival puts on top of our library: the one we most want on the
   *  battlefield, or null for none (a deck may want a spell back). */
  cardToPutOnTopFromGraveyard(): CardDef | null {
    return this.graveyard.length
      ? firstMax(this.graveyard, (card) => this.battlefieldValue(card))
      : null;
  }
  /** Cards we leave in the library so we don't draw from an empty one (a "look at the top X" counts only the rest). */
  libraryCardsToKeep(): number {
    return 0;
  }
  /** True while a sacrifice is resolving (for "whenever you sacrifice" triggers, Mayhem Devil, Carmen). */
  isSacrificing = false;

  /** The order our triggers from these permanents resolve in, when they trigger at the same time (the controller's
   *  choice). Default: battlefield order. */
  orderSimultaneousTriggers(permanents: Permanent[]): Permanent[] {
    return permanents;
  }
  /** Do we pay this optional cost to draw now (Dawn of Hope's {2}, Well of Lost Dreams's {X}, Mentor of the Meek's
   *  {1})? Default yes, when we can. */
  paysToDraw(_sourceName: string): boolean {
    return true;
  }
  /** The creature of ours that gets a +1/+1 counter a card gives "target creature" (Rosie Cotton, Of Herbs and
   *  Stewed Rabbit), not `except`. Default: the one with the most power. */
  creatureForCounter(except: Permanent | null = null): Permanent | null {
    const creatures = this.creatures().filter(
      (creature) => creature !== except,
    );
    return creatures.length
      ? firstMax(creatures, (creature) => this.power(creature))
      : null;
  }
  /** Permanents a committed payment tapped for mana, whose "becomes tapped" trigger waits until the spell paid for
   *  has left our hand (Gran-Gran's loot must not discard it): runBecameTappedTriggers. */
  tappedForManaWaiting: Permanent[] = [];
  /** Runs the waiting "becomes tapped" triggers (casting.ts after the card leaves the hand; activateAbility). */
  runBecameTappedTriggers(): void {
    while (this.tappedForManaWaiting.length) {
      const permanent = this.tappedForManaWaiting.shift()!;
      if (this.battlefield.includes(permanent)) this.becameTapped(permanent);
    }
  }
  /** A permanent of ours became tapped (an attack, a {T} cost, Springleaf Drum's cost, mana): its own "becomes
   *  tapped" trigger, then our Backgrounds' for a commander creature (Haunted One). Every way of tapping calls it. */
  becameTapped(permanent: Permanent): void {
    rulesOfPermanent(permanent)?.onBecomesTapped?.(this, permanent);
    if (!this.isCommanderCreature(permanent)) return;
    for (const other of this.battlefield.slice())
      rulesOfPermanent(other)?.onOurCommanderBecomesTapped?.(
        this,
        other,
        permanent,
      );
  }
  /** Does tapping this permanent run a trigger (becameTapped)? A mana payment then waits to run it. */
  hasBecomesTappedTrigger(permanent: Permanent): boolean {
    if (rulesOfPermanent(permanent)?.onBecomesTapped) return true;
    return (
      this.isCommanderCreature(permanent) &&
      this.battlefield.some(
        (other) => rulesOfPermanent(other)?.onOurCommanderBecomesTapped,
      )
    );
  }
  /** Is it a creature that is one of our commanders? */
  isCommanderCreature(permanent: Permanent): boolean {
    return (
      this.isCreatureNow(permanent) &&
      this.commanderNames.includes(permanent.card.name)
    );
  }
  /** The land of ours that earthbend makes a creature (Badgermole Cub), or null for none. Default: the untapped
   *  land that makes the most mana, not already a creature. */
  landToEarthbend(): Permanent | null {
    const lands = this.battlefield.filter(
      (permanent) => permanent.land !== null && !permanent.isCreature,
    );
    return lands.length
      ? firstMax(lands, (land) => {
          const kind = this.manaSourceKind(land, true);
          const amount = kind === null ? 0 : Number(/\d+/.exec(kind)?.[0] ?? 1);
          return +!land.tapped * 10 + amount;
        })
      : null;
  }
  /** Earthbend N: a land of ours becomes a 0/0 creature with haste that is still a land, with N +1/+1 counters.
   *  (Its return to the battlefield when it dies is not modelled.) */
  earthbend(count: number): void {
    const land = this.landToEarthbend();
    if (!land) return;
    land.isEarthbent = true;
    land.sick = false;
    this.addCounters(land, count);
    this.say(`earthbend ${count}: ${land.card.name} becomes a creature`);
  }
  /** The creature card in our graveyard that Agatha's Soul Cauldron exiles (its abilities go to our creatures with
   *  +1/+1 counters), or null to leave it. Default: the first one with an activated ability. */
  creatureCardToExileWithCauldron(): CardDef | null {
    return (
      this.graveyard.find(
        (card) =>
          card.isCreature && !!rulesOf(card)?.activatedAbilities?.length,
      ) ?? null
    );
  }
  /** The other creature of ours a card makes us sacrifice for its effect (Disciple of Bolas), or null for none.
   *  Default: the one we least want on the battlefield. */
  creatureToSacrificeFor(source: Permanent): Permanent | null {
    const others = this.creatures().filter((other) => other !== source);
    return others.length
      ? firstMin(others, (other) => this.battlefieldValue(other.card))
      : null;
  }
  /** Explore's additional land drop: by default we play a land from hand now (the turn's land drop is past). A deck
   *  that plays lands in its own loop counts the drop instead (Aesi). */
  useAdditionalLandDrop(): void {
    this.extraLandDropsThisTurn += 1;
    playBestLand(this);
  }
  /** The lands we may play this turn: one, plus this turn's extra drops (Summer Bloom, Explore) and those our
   *  permanents give (Azusa). */
  landDropsAllowed(): number {
    return 1 + this.extraLandDropsThisTurn + landDropsFromPermanents(this);
  }
  /** Do we stay away from searching our library now? In a pod, while an opponent controls Ob Nixilis, Unshackled
   *  (each search costs a creature and 10 life). */
  avoidsSearchingLibrary(): boolean {
    return this.opponentControls('Ob Nixilis, Unshackled');
  }
  /** Does an opponent control a permanent with this name (a pod only: Game)? */
  opponentControls(_cardName: string): boolean {
    return false;
  }
  /** The other cards in our graveyard exiled to cast this one with escape (Woe Strider), or null when there aren't
   *  `count`. Default: noncreature cards first, then the ones we want least. */
  cardsToExileForEscape(card: CardDef, count: number): CardDef[] | null {
    const others = this.graveyard.filter((otherCard) => otherCard !== card);
    if (others.length < count) return null;
    return others
      .map((otherCard) => ({
        card: otherCard,
        score: +otherCard.isCreature * 1000 + this.cardValue(otherCard),
      }))
      .sort((first, second) => first.score - second.score)
      .slice(0, count)
      .map((scored) => scored.card);
  }
  /** The creature card a card makes us discard for its cost (Fauna Shaman), or null for none. Default: the one we
   *  want least. */
  creatureCardToDiscardFor(_source: Permanent): CardDef | null {
    const creatures = this.hand.filter((card) => card.isCreature);
    return creatures.length
      ? firstMin(creatures, (card) => this.discardValue(card))
      : null;
  }
  /** The permanent the deck picked for the spell being cast (a target: Saw in Half; a sacrifice: Eldritch
   *  Evolution), else null. */
  permanentChosenForSpell: Permanent | null = null;
  /** The mana value of the creature sacrificed to cast the spell being cast (Eldritch Evolution). */
  manaValueSacrificedForSpell = 0;
  /** Casts an instant or sorcery with this permanent of ours as its pick (permanentChosenForSpell). */
  castInstantOrSorceryChoosing(card: CardDef, permanent: Permanent): boolean {
    if (!this.battlefield.includes(permanent)) return false;
    this.permanentChosenForSpell = permanent;
    try {
      return this.castInstantOrSorcery(card);
    } finally {
      this.permanentChosenForSpell = null;
    }
  }
  /** The land from hand a card lets us put onto the battlefield (Growth Spiral), or null for none. Default the first. */
  landToPutFromHand(): CardDef | null {
    return this.hand.find((card) => card.land !== null) ?? null;
  }
  /** Puts this land from hand onto the battlefield (not a land drop). */
  putLandFromHand(card: CardDef): void {
    this.takeCard(card, 'hand');
    const permanent = new Permanent(card, card.land, this.entersTapped(card));
    permanent.sick = isLandCreature(card);
    this.putOntoBattlefield(permanent);
    this.onLandEnter(permanent, false);
  }
  /** How many cards a goldfish opponent holds (config opp_hand, else 7). */
  goldfishOpponentHandSize(): number {
    return (this.config.opp_hand as number | undefined) ?? 7;
  }
  /** Windfall: each opponent discards its hand and draws as many as the most cards discarded. Returns that number
   *  (what we draw too). A goldfish game: at least a goldfish opponent's hand. */
  opponentsWheelTheirHands(ourHandSize: number): number {
    return Math.max(ourHandSize, this.goldfishOpponentHandSize());
  }
  /** The most cards an opponent holds (Jeska's Will). */
  mostCardsInAnOpponentsHand(): number {
    return this.countOpponentsAlive() > 0 ? this.goldfishOpponentHandSize() : 0;
  }
  /** The most lands an opponent controls (Weathered Wayfarer). A goldfish game: the opponents play none. */
  mostLandsAmongOpponents(): number {
    return 0;
  }
  /** The tapped lands the opponents control in all (Mana Geyser). A goldfish game: config opp_tapped_lands, else
   *  config opp_tapped_per_turn a turn (0 without them). */
  opponentsTappedLands(): number {
    const fixed = (this.config.opp_tapped_lands as number | undefined) ?? 0;
    if (fixed > 0) return fixed;
    return Math.round(
      ((this.config.opp_tapped_per_turn as number | undefined) ?? 0) *
        this.turn,
    );
  }
  /** Opponent `slot` gets `count` poison counters; at 10 they are out. */
  giveOpponentPoison(slot: number, count: number): void {
    this.poison[slot] += count;
    if (this.poison[slot] >= 10 && this.firstOpponentDeadTurn === null)
      this.firstOpponentDeadTurn = this.turn;
  }
  /** Opponent `slot` mills `count` cards. One milled out counts as out now (they lose at their next draw). A pod's
   *  Game mills the real library too. */
  millOpponent(slot: number, count: number): void {
    this.opponentLibrarySizes[slot] = Math.max(
      0,
      this.opponentLibrarySizes[slot] - count,
    );
    if (
      this.opponentLibrarySizes[slot] === 0 &&
      this.firstOpponentDeadTurn === null
    )
      this.firstOpponentDeadTurn = this.turn;
  }
  /** Who Brain Freeze mills: 'us' or an opponent's slot. By default the living opponent with the fewest cards left; the
   *  storm copies left over once every opponent is milled out still target an opponent, never us. */
  brainFreezeTarget(): 'us' | number {
    let target = -1;
    for (let i = 0; i < this.life.length; i++)
      if (
        this.isOpponentAlive(i) &&
        (target < 0 ||
          this.opponentLibrarySizes[i] < this.opponentLibrarySizes[target])
      )
        target = i;
    return Math.max(target, 0);
  }
  /** Each opponent mills cards (Breach the Multiverse). A goldfish game counts their libraries only. */
  millEachOpponent(count: number): void {
    for (let i = 0; i < this.opponentLibrarySizes.length; i++)
      this.opponentLibrarySizes[i] = Math.max(
        0,
        this.opponentLibrarySizes[i] - count,
      );
  }
  /** Each opponent mills as many cards as their graveyard holds (Riverchurn Monument's exhaust). */
  millEachOpponentTheirGraveyard(): void {
    for (let i = 0; i < this.life.length; i++)
      if (this.isOpponentAlive(i))
        this.millOpponent(i, this.opponentGraveyardSizes[i]);
  }
  /** How many creature cards are in opponent `slot`'s graveyard (Crypt Incursion). A goldfish opponent's graveyard
   *  holds none; in a pod Game reads the real one. */
  creatureCardsInOpponentGraveyard(_slot: number): number {
    return 0;
  }
  /** Exiles every creature card in opponent `slot`'s graveyard and returns how many (Crypt Incursion). In a pod Game
   *  exiles the real cards. */
  exileCreatureCardsFromOpponentGraveyard(
    slot: number,
    _sourceName: string,
  ): number {
    return this.creatureCardsInOpponentGraveyard(slot);
  }
  /** Opponent `slot` exiles its whole graveyard and the cards are returned (Mnemonic Betrayal). A goldfish opponent
   *  keeps no graveyard: none. */
  exileOpponentGraveyard(_slot: number, _sourceName: string): CardDef[] {
    return [];
  }
  /** Opponent `slot`'s card goes back from its exile to its graveyard, if it is still there (a pod only). */
  returnCardToOpponentGraveyard(_slot: number, _card: CardDef): void {}
  /** The graveyard a card exiles the creature cards of (Crypt Incursion): ours (slot null), or an opponent's when it
   *  has more (that also hurts a graveyard deck). */
  graveyardWithMostCreatureCards(): {
    slot: number | null;
    creatureCards: number;
  } {
    let best: { slot: number | null; creatureCards: number } = {
      slot: null,
      creatureCards: this.graveyard.filter((card) => card.isCreature).length,
    };
    for (let slot = 0; slot < this.life.length; slot++) {
      if (!this.isOpponentAlive(slot)) continue;
      const creatureCards = this.creatureCardsInOpponentGraveyard(slot);
      if (creatureCards > best.creatureCards) best = { slot, creatureCards };
    }
    return best;
  }
  /** Cards from the opponents' graveyards onto our battlefield (Breach the Multiverse, Sepulchral Primordial): in a pod
   *  the real cards (Game), at most perOpponent from each graveyard and total in all. A goldfish game has no
   *  graveyards to look at: a 5/5 stand-in for each opponent (up to total). */
  stealCreatureCards(
    _perOpponent: number,
    total = Infinity,
    _allowed: (card: CardDef) => boolean = (card) => card.isCreature,
  ): Permanent[] {
    const stolen: Permanent[] = [];
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot) && stolen.length < total)
        stolen.push(this.enterFromAnotherGraveyard(STOLEN_CREATURE));
    return stolen;
  }
  /** A card from another player's graveyard enters under our control (as a token: it never goes to our graveyard). */
  enterFromAnotherGraveyard(card: CardDef): Permanent {
    return this.enter(card, 'graveyard', { token: true });
  }
  /** Is this permanent one of our commanders (not a token, not someone else's)? */
  isCommander(permanent: Permanent): boolean {
    return (
      !permanent.token &&
      permanent.owner === null &&
      this.commanderNames.includes(permanent.card.name)
    );
  }
  controlsCommander(): boolean {
    return this.battlefield.some((permanent) => this.isCommander(permanent));
  }
  /** Our first commander's first creature type (Cavern of Souls names it when the deck names none), or null. */
  commandersCreatureType(): string | null {
    const commander = this.commanderNames[0];
    if (!commander) return null;
    const typeLine = C.cardDatabase()[commander]?.type_line ?? '';
    return typeLine.split('— ')[1]?.split(' ')[0] ?? null;
  }
  /** Damage to each opponent (Syr Konrad). A deck with its own model of the opponents routes it there (Gale). */
  dealDamageToEachOpponent(amount: number): void {
    this.drainEach(amount);
  }
  /** The creature card Meren of Clan Nel Toth returns at our end step (default the best one), or null for none. */
  creatureCardForMerenToReturn(): CardDef | null {
    return this.bestCreatureInGraveyard();
  }
  /** The token we sacrifice for a card's "you may sacrifice a token" (Shire Shirriff), or null not to. Default: in a
   *  pod the first token, else none. */
  tokenToSacrificeFor(_sourceName: string): Permanent | null {
    if (!this.inArena()) return null;
    return this.battlefield.find((permanent) => permanent.token) ?? null;
  }
  /** Which of these tokens a card that offers a choice creates (Tireless Provisioner: a Food or a Treasure).
   *  Default: a Treasure while we have fewer than six mana sources, else the first other. */
  chooseTokenToCreate(choices: CardDef[]): CardDef {
    const treasure = choices.find((card) => card === TREASURE);
    if (treasure && this.manaSources() < 6) return treasure;
    return choices.find((card) => card !== TREASURE) ?? choices[0];
  }
  /** Do we take a "you may search for a land" that costs us something (Unlucky Cabbage Merchant goes to the
   *  library)? Default: below seven lands. */
  wantsLandFor(_sourceName: string): boolean {
    return this.landsOnBattlefield().length < 7;
  }
  /** A d20 (Djinni Windseer). */
  rollD20(): number {
    const roll = 1 + Math.floor(this.rng.random() * 20);
    this.say(`  d20: ${roll}`);
    return roll;
  }
  /** "If an opponent controls more lands than you" (Land Tax, Knight of the White Orchid). We don't see the
   *  opponents' lands, so the opponent with the most is taken to have played a land each turn, plus one from turn 3
   *  (at a table of four, someone ramps). */
  opponentHasMoreLands(): boolean {
    const mostLandsOfAnOpponent = this.turn + (this.turn >= 3 ? 1 : 0);
    return this.landsOnBattlefield().length < mostLandsOfAnOpponent;
  }
  /** Starts a turn's "once each turn" count afresh: each permanent's uses (Permanent.usesThisTurn). */
  clearUsesThisTurn(): void {
    for (const permanent of this.battlefield) permanent.usesThisTurn = [];
  }
  /** Is one of our permanents with this name still free to use this limited ability this turn (Twilight Diviner's
   *  copy)? */
  isLimitedAbilityLeft(cardName: string, ability: string): boolean {
    return this.battlefield.some(
      (permanent) =>
        permanent.card.name === cardName &&
        permanent.timesUsedThisTurn(ability) === 0,
    );
  }

  /** Activates an ability of our permanent by its name (activated-abilities.ts): pays its costs and resolves it.
   *  Returns false when it can't be activated now. The deck decides when. */
  activateAbility(
    permanent: Permanent,
    abilityName: string,
    chosen: Permanent[] = [],
  ): boolean {
    return activateAbility(this, permanent, abilityName, chosen);
  }
  /** Activates an ability of a card in our hand by its name (a Spirit Guide's mana). */
  activateFromHand(
    card: CardDef,
    abilityName: string,
    chosen: Permanent[] = [],
  ): boolean {
    return activateFromHand(this, card, abilityName, chosen);
  }
  /** Activates an ability of a card in our graveyard by its name (Cauldron Familiar's return). */
  activateFromGraveyard(
    card: CardDef,
    abilityName: string,
    chosen: Permanent[] = [],
  ): boolean {
    return activateFromGraveyard(this, card, abilityName, chosen);
  }
  /** What the permanent's ability of this name costs now, after our reducers (Biomancer's Familiar), or null when it
   *  has no such ability with a mana cost. */
  abilityManaCost(permanent: Permanent, abilityName: string): Cost | null {
    return abilityManaCostNow(this, permanent, abilityName);
  }
  /** The lands of ours a card returns to hand for its cost (a Moonfolk: Meloku, Uyo), `count` of them. Default:
   *  tapped ones first. */
  landsToReturnFor(_source: Permanent, count: number): Permanent[] {
    return this.landsOnBattlefield()
      .sort((first, second) => +second.tapped - +first.tapped)
      .slice(0, count);
  }
  /** The land a card untaps (Oboro Breezecaller), or null for none. Default: the first tapped land that makes
   *  mana. */
  landToUntapFor(_source: Permanent): Permanent | null {
    return (
      this.landsOnBattlefield().find(
        (land) => land.tapped && this.manaSourceKind(land) !== null,
      ) ?? null
    );
  }
  /** The opponent a card mills (Soratami Mindsweeper), or null for none. Default: the living one with the most cards
   *  in library. */
  opponentToMill(): number | null {
    let target: number | null = null;
    for (let i = 0; i < this.opponentLibrarySizes.length; i++)
      if (
        this.isOpponentAlive(i) &&
        (target === null ||
          this.opponentLibrarySizes[i] > this.opponentLibrarySizes[target])
      )
        target = i;
    return target;
  }
  /** The creature card a card puts onto the battlefield from among these (Loot's dig), or null for none. Default: the
   *  one we want most, not a second copy of a legendary one we have. */
  creatureCardToPutOntoBattlefield(cards: CardDef[]): CardDef | null {
    const allowed = cards.filter(
      (card) =>
        !(card.types.has('legendary') && this.isOnBattlefield(card.name)),
    );
    return allowed.length
      ? firstMax(allowed, (card) => this.battlefieldValue(card))
      : null;
  }
  /** The card a card makes us discard for its cost (Trading Post), or null for none. Default: the one we want least. */
  cardToDiscardFor(_source: Permanent): CardDef | null {
    return this.hand.length
      ? firstMin(this.hand, (card) => this.discardValue(card))
      : null;
  }
  /** The colour of "one mana of any color" a card adds to the pool (Phyrexian Altar). Default: our first colour. */
  colourOfAnyColourMana(): 'W' | 'U' | 'B' | 'R' | 'G' {
    return (this.colors[0] ?? 'B') as 'W' | 'U' | 'B' | 'R' | 'G';
  }
  /** The artifact of ours a card makes us sacrifice for its cost (Lobelia, Trading Post), or null for none. Default:
   *  the one we least want on the battlefield, not the card itself. */
  artifactToSacrificeFor(source: Permanent): Permanent | null {
    const artifacts = this.battlefield.filter(
      (permanent) =>
        permanent !== source && permanent.card.types.has('artifact'),
    );
    return artifacts.length
      ? firstMin(artifacts, (artifact) => this.battlefieldValue(artifact.card))
      : null;
  }
  /** Our Foods on the battlefield. */
  foodsOnBattlefield(): Permanent[] {
    return this.battlefield.filter((permanent) => permanent.card === FOOD);
  }
  /** Each of our planeswalkers uses a loyalty ability, once a turn (the turn calls it in our main phases). */
  useLoyaltyAbilities(): void {
    useOurLoyaltyAbilities(this);
  }
  /** Which loyalty ability this planeswalker uses now, by name, or null for none. Default: the card's own choice. */
  chooseLoyaltyAbility(permanent: Permanent): string | null {
    return (
      rulesOf(permanent.card)?.chooseLoyaltyAbility?.(this, permanent) ?? null
    );
  }

  /** Devotion to a colour: its pips in the mana costs of our permanents (token copies count too). */
  devotion(colour: 'W' | 'U' | 'B' | 'R' | 'G'): number {
    const pip = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' }[
      colour
    ] as 'white' | 'blue' | 'black' | 'red' | 'green';
    let totalDevotion = 0;
    for (const permanent of this.battlefield)
      totalDevotion += permanent.card.cost[pip];
    return totalDevotion;
  }

  // ================================================================ life and damage
  /** Opponent i is dealt n damage (the engine's drains come here too). Our permanents may add to it (Fated
   *  Firepower: extraDamageToAnOpponent); opponentLosesLife is life loss alone. Returns the life actually lost. */
  /** Combat damage to opponent `slot`: damage, and the slot counted for this turn (Tymna the Weaver). */
  dealCombatDamageToOpponent(slot: number, amount: number): void {
    if (!this.opponentsDealtCombatDamageThisTurn.includes(slot))
      this.opponentsDealtCombatDamageThisTurn.push(slot);
    this.damageOpponent(slot, amount);
  }

  damageOpponent(i: number, amount: number): number {
    if (amount > 0 && this.mayHaveStaticEffects)
      amount += extraDamageToAnOpponent(this);
    return this.opponentLosesLife(i, amount);
  }
  /** The card whose damage is being dealt now (withCardDealingDamage), for a deck that counts damage by source (Edgar:
   *  Evereth's explosion); null otherwise. */
  cardDealingDamage: string | null = null;
  /** Runs `deal` with `cardName` as the source of its damage. */
  withCardDealingDamage(cardName: string, deal: () => void): void {
    const before = this.cardDealingDamage;
    this.cardDealingDamage = cardName;
    try {
      deal();
    } finally {
      this.cardDealingDamage = before;
    }
  }
  /** Opponent i loses n life, not as damage (Torment of Hailfire): what adds to damage doesn't add to it. */
  opponentLosesLife(i: number, amount: number): number {
    if (this.mayHaveStaticEffects)
      amount *= multiplierFromPermanents(this, 'opponentLifeLossMultiplier');
    if (amount <= 0 || this.life[i] <= 0) return 0;
    const lost = Math.min(amount, this.life[i]);
    this.life[i] -= amount;
    this.damageDealt += lost;
    if (this.life[i] <= 0 && this.firstOpponentDeadTurn === null)
      this.firstOpponentDeadTurn = this.turn;
    if (this.mayHaveStaticEffects) opponentLifeLossTriggers(this, lost);
    if (lost > 0) raiseSpeedAsOpponentLosesLife(this);
    return lost;
  }
  /** Do we have max speed (speed.ts)? */
  hasMaxSpeed(): boolean {
    return this.speed >= MAX_SPEED;
  }
  /** Is it our turn? Not in the window at the end of a goldfish opponent's turn; in a pod Game asks the table. */
  isOurTurn(): boolean {
    return !this.isInOpponentsTurn;
  }

  /** "Target opponent loses N life": the opponent closest to dead. */
  targetOpponentLosesLife(amount: number, sourceName: string): void {
    const target = this.targetOpponentFor(sourceName, amount);
    if (target !== null) this.damageOpponent(target, amount);
  }

  /** "Target opponent loses N life and you gain N": the opponent closest to dead. */
  drainOne(amount: number, sourceName: string): void {
    const target = this.targetOpponentFor(sourceName, amount);
    if (target === null) return;
    this.damageOpponent(target, amount);
    this.gainLife(amount);
  }

  /** The target of our spell or ability `sourceName` that targets an opponent: the one closest to dead. Null if no
   *  one is alive, or the target counters it (a pod: Siren Stormtamer), so the whole spell or ability does nothing.
   *  `lifeLoss`: the life it would take from the target. */
  targetOpponentFor(sourceName: string, lifeLoss: number): number | null {
    const target = this.chooseTargetOpponent();
    if (
      target === null ||
      this.isTargetingCountered(target, sourceName, lifeLoss)
    )
      return null;
    return target;
  }
  /** A pod: does opponent `slot` counter our spell or ability `sourceName` that targets it? A goldfish game: never. */
  isTargetingCountered(
    _slot: number,
    _sourceName: string,
    _lifeLoss: number,
  ): boolean {
    return false;
  }
  /** An opponent's spell or ability targets us and would take `lifeLoss` life: counter it if we can (Siren
   *  Stormtamer)? Default: only when it would kill us (a deck keeps its Stormtamer for its win). */
  wantsToCounterTargetingUs(_sourceName: string, lifeLoss: number): boolean {
    return lifeLoss >= this.myLife;
  }

  /** "Each opponent loses N life and you gain N". */
  drainAllOpponents(amount: number, gainsLife = true): void {
    if (this.countOpponentsAlive() === 0) return;
    this.drainEach(amount);
    if (gainsLife) this.gainLife(amount);
  }

  /** Each opponent still alive loses n. Returns the total lost. */
  /** Each opponent loses `amount` life. `_sourceName` names the card (a deck may count what each card drains). */
  drainEach(amount: number, _sourceName: string | null = null): number {
    let totalLost = 0;
    for (let i = 0; i < this.life.length; i++)
      if (this.isOpponentAlive(i)) totalLost += this.damageOpponent(i, amount);
    return totalLost;
  }

  isOpponentAlive(i: number): boolean {
    return (
      this.life[i] > 0 &&
      this.opponentLibrarySizes[i] > 0 &&
      this.poison[i] < 10
    );
  }

  countOpponentsAlive(): number {
    let aliveCount = 0;
    for (let i = 0; i < this.life.length; i++)
      if (this.isOpponentAlive(i)) aliveCount++;
    return aliveCount;
  }

  /** The opponent to focus single-target damage on: the one closest to dead. */
  /** The opponent this creature of ours dealt combat damage to (Etali, Primal Sickness's poison): in a pod the one it
   *  attacked, in a goldfish game (pooled damage) the one we hit first. */
  opponentDealtCombatDamageBy(creature: Permanent): number | null {
    return creature.opponentHitInCombat ?? this.chooseTargetOpponent();
  }
  chooseTargetOpponent(): number | null {
    let best: number | null = null;
    for (let i = 0; i < this.life.length; i++)
      if (
        this.isOpponentAlive(i) &&
        (best === null || this.life[i] < this.life[best])
      )
        best = i;
    return best;
  }

  loseLife(amount: number): void {
    this.myLife -= amount;
    if (this.myLife <= 0 && !this.died) {
      this.died = true;
      this.sayEvent('out', 'we die');
    }
    if (amount > 0 && !this.died && this.mayHaveStaticEffects)
      ourLifeLossTriggers(this, amount);
  }

  gainLife(amount: number): void {
    if (
      amount > 0 &&
      this.mayBeAffectedByOtherPlayers &&
      isOurLifeGainStoppedByOtherPlayers(this)
    )
      return;
    this.myLife += amount;
    if (amount <= 0) return;
    this.lifeGainedThisTurn += amount;
    if (this.mayHaveStaticEffects) lifeGainTriggers(this, amount);
  }

  /** Do we control one of our commanders? */
  controlsACommander(): boolean {
    return this.battlefield.some((permanent) =>
      this.commanderNames.includes(permanent.card.name),
    );
  }

  /** The greatest power among our creatures (0 with none). */
  greatestPower(): number {
    return Math.max(
      0,
      ...this.creatures().map((permanent) => this.power(permanent)),
    );
  }

  gainEnergy(amount: number): void {
    this.energyCounters += amount;
  }

  /** Pays {E} (the caller checked that we have enough). */
  payEnergy(amount: number): void {
    if (amount > this.energyCounters)
      throw new Error(
        `paying ${amount} energy with only ${this.energyCounters}`,
      );
    this.energyCounters -= amount;
  }

  gainExperience(amount = 1): void {
    this.experienceCounters += amount;
  }

  // ================================================================ casting
  castInstantOrSorcery(
    card: CardDef,
    fromGraveyard = false,
    base: Cost | null = null,
    mode: string | null = null,
    triggerOptions: Record<string, unknown> = {},
  ): boolean {
    if (!this.canCastSpells()) return false;
    // a card we may play from the playable exile (Jeska's Will's) is cast from there
    const exileEntry = fromGraveyard ? null : entryToCastCard(this, card);
    if (exileEntry && !this.hand.includes(card))
      return castInstantOrSorceryOfEntry(
        this,
        exileEntry,
        base,
        mode,
        triggerOptions,
      );
    return castAndResolveInstantOrSorcery(
      this,
      card,
      fromGraveyard ? 'graveyard' : 'hand',
      base,
      mode,
      triggerOptions,
    );
  }

  /** Casts an instant or sorcery from our exile (the playable exile: playFromPlayableExile checks the permission).
   *  `base` replaces its mana cost before cost changes ('any type of mana', 'free'). It goes to the graveyard. */
  castInstantOrSorceryFromExile(
    card: CardDef,
    base: Cost | null,
    mode: string | null = null,
    triggerOptions: Record<string, unknown> = {},
  ): boolean {
    if (!this.canCastSpells()) return false;
    return castAndResolveInstantOrSorcery(
      this,
      card,
      'exile',
      base,
      mode,
      triggerOptions,
    );
  }

  /** Casts a permanent spell from our exile (the playable exile, as castInstantOrSorceryFromExile). */
  castPermanentFromExile(card: CardDef, base: Cost | null): boolean {
    if (!this.canCastSpells()) return false;
    const manaSpent = this.effectiveCost(card, base).manaValue;
    if (!castPermanentSpell(this, card, 'exile', base)) return false;
    permanentSpellCastTriggers(this, card, manaSpent);
    return true;
  }

  /** The upkeep triggers the game itself has: rebound, the epic spells' copies, and the initiative (its holder ventures into Undercity). */
  upkeepTriggersOfTheGame(): void {
    this.castReboundCards();
    removeTimeCounters(this);
    resolveEpicCopies(this);
    if (this.hasInitiative) ventureIntoDungeon(this, true);
  }

  /** We take the initiative (an enter trigger, or combat damage to its holder): it is ours alone, and we venture
   *  into Undercity. */
  takeInitiative(): void {
    this.podTakeInitiative();
    this.hasInitiative = true;
    this.say('takes the initiative');
    ventureIntoDungeon(this, true);
  }

  /** We become the monarch (an enter trigger, or combat damage to the monarch): it is ours alone (rule 724). */
  becomeMonarch(): void {
    this.podBecomeMonarch();
    this.isMonarch = true;
    this.say('becomes the monarch');
  }

  /** A delayed trigger (rule 603.7): at the beginning of the next end step, the source card's rule (its
   *  atNextEndStep) acts on this card (Avacyn returns a creature card). */
  atBeginningOfNextEndStep(source: CardDef, card: CardDef): void {
    this.delayedTriggersAtNextEndStep = [
      ...this.delayedTriggersAtNextEndStep,
      { source, card },
    ];
  }

  /** The end step triggers the game itself has: the delayed triggers waiting for it, then the monarch draws a card
   *  (rule 724.2). Entering our end step runs them (turn.ts moveToStep), before our permanents' end step triggers;
   *  another player's end step runs the delayed ones (runDelayedTriggersAtEndStep). */
  endStepTriggersOfTheGame(): void {
    this.runDelayedTriggersAtEndStep();
    if (!this.isMonarch) return;
    this.say('the monarch draws');
    this.draw(1);
  }

  /** The delayed triggers waiting for the beginning of this end step (ours, a goldfish opponent's or another pod
   *  player's). */
  runDelayedTriggersAtEndStep(): void {
    delayedTriggersAtEndStep(this);
  }

  /** Another player's turn begins (a goldfish opponent's or a pod player's): the life we gain in it counts for its end
   *  step (Ob Nixilis, the Ascended), not the life we gained in ours. */
  startOfOtherPlayersTurn(): void {
    // "once each turn" is each player's turn (Twilight Diviner, Baron Bertram)
    this.clearUsesThisTurn();
    this.creatureSpellsCastThisTurn = 0;
    this.instantsAndSorceriesCastThisTurn = 0;
    this.endThisTurnsCostEffects();
    this.redManaKeptUntilEndOfTurn = 0;
    this.lifeGainedThisTurn = 0;
    this.opponentLifeAtTurnStart = this.life.slice();
  }

  /** The beginning of another player's end step: the delayed triggers waiting for it, then our "each end step"
   *  triggers (Ob Nixilis, the Ascended). */
  otherPlayersEndStep(): void {
    this.runDelayedTriggersAtEndStep();
    otherPlayersEndStepTriggers(this);
  }

  /** Rebound: at our upkeep, the cards exiled with rebound are cast again for free, then go to the graveyard. */
  castReboundCards(): void {
    castCardsExiledWithRebound(this);
  }

  onCastInstantOrSorcery(fromGraveyard: boolean): void {
    this.instantsAndSorceriesCastThisTurn += 1;
    triggerOnInstantOrSorceryCast(this, fromGraveyard);
  }

  /** Is the instant or sorcery being cast paid with its buyback cost (rule 702.27)? It returns to hand as it resolves. */
  isCastingWithBuyback = false;
  /** Casts an instant or sorcery with buyback paid: back in hand after it resolves (not when countered). */
  castInstantOrSorceryWithBuyback(
    card: CardDef,
    mode: string | null = null,
  ): boolean {
    this.isCastingWithBuyback = true;
    try {
      return this.castInstantOrSorcery(card, false, null, mode);
    } finally {
      this.isCastingWithBuyback = false;
    }
  }

  /** The X paid for the spell being cast (castPermanentWithX, castInstantOrSorceryWithX), 0 otherwise: its rule reads it
   *  (Farmer Cotton, Fated Firepower, Blue Sun's Zenith). */
  xOfSpellBeingCast = 0;
  /** The mana spent on the permanent spell entering now (0 when it was not cast, or cast free): Mockingbird reads it. */
  manaSpentOnPermanentSpell = 0;
  /** The creature Mockingbird is cast to copy (the Thassa's Oracle combo sets it), or null for its own choice. */
  mockingbirdCopyTarget: Permanent | null = null;
  /** Casts a permanent spell with {X} in its cost, X paid with the rest of the cost. */
  castPermanentWithX(card: CardDef, x: number, fromCommand = false): boolean {
    this.xOfSpellBeingCast = x;
    try {
      return this.castPermanent(card, fromCommand);
    } finally {
      this.xOfSpellBeingCast = 0;
    }
  }
  castPermanent(card: CardDef, fromCommand = false): boolean {
    if (!this.canCastSpells()) return false;
    // a card we may play from the playable exile is cast from there
    const exileEntry = fromCommand ? null : entryToCastCard(this, card);
    if (exileEntry && !this.hand.includes(card))
      return this.playFromPlayableExile(exileEntry);
    const manaSpent = this.manaToCast(card, fromCommand);
    if (!castPermanentSpell(this, card, fromCommand ? 'command' : 'hand'))
      return false;
    permanentSpellCastTriggers(this, card, manaSpent);
    return true;
  }
  /** Casts a card from hand as its back face (C.backFaceOf: Harnfel, Horn of Bounty; a split card's other half,
   *  Death). */
  castBackFace(card: CardDef): boolean {
    const backFace = C.backFaceOf(card);
    const index = this.hand.indexOf(card);
    if (!backFace || index < 0) return false;
    this.turnCardInHand(index, backFace);
    const isCast = backFace.isInstantOrSorcery
      ? this.castInstantOrSorcery(backFace)
      : this.castPermanent(backFace);
    if (isCast) return true;
    this.turnCardInHand(index, card);
    return false;
  }
  /** The card in hand at `index` shows its other face (castBackFace), for the log too. */
  private turnCardInHand(index: number, face: CardDef): void {
    this.moveRecorder?.noteCardTurned(this.hand[index], face, 'hand');
    this.hand[index] = face;
  }
  /** The card we discard to pay a cost (Jaxis, Harnfel): the least wanted in hand (discardValue), or null when the
   *  hand is empty. */
  cardToDiscardForCost(): CardDef | null {
    return this.hand.length
      ? firstMin(this.hand, (card) => this.discardValue(card))
      : null;
  }
  /** Discards cardToDiscardForCost (the caller checked there is one). */
  discardCardForCost(): void {
    const discarded = this.cardToDiscardForCost();
    if (!discarded) return;
    this.moveCard(discarded, 'hand', 'graveyard');
    this.say('  discard', discarded);
    this.podAnnounceDiscards(1);
    this.discardedCardTriggers(discarded);
  }
  /** Casts a permanent card from our graveyard (graveyard-casting.ts checks the permission first). */
  castPermanentFromGraveyard(card: CardDef): boolean {
    const manaSpent = this.manaToCast(card);
    if (!castPermanentSpell(this, card, 'graveyard')) return false;
    permanentSpellCastTriggers(this, card, manaSpent);
    return true;
  }
  /** May we cast this card from the top of our library now (a solved Case of the Locked Hothouse:
   *  `allowsCastingFromTopOfLibrary`)? */
  mayCastFromTopOfLibrary(card: CardDef): boolean {
    return (
      this.library[0] === card &&
      this.battlefield.some((permanent) =>
        rulesOf(permanent.card)?.allowsCastingFromTopOfLibrary?.(
          this,
          permanent,
          card,
        ),
      )
    );
  }
  /** Casts the top card of our library, a permanent spell, when a permanent of ours lets us. */
  castFromTopOfLibrary(card: CardDef): boolean {
    if (!this.canCastSpells() || !this.mayCastFromTopOfLibrary(card))
      return false;
    const manaSpent = this.manaToCast(card);
    if (!castPermanentSpell(this, card, 'library')) return false;
    permanentSpellCastTriggers(this, card, manaSpent);
    return true;
  }
  /** Casts an instant or sorcery with {X} in its cost from hand, X paid with the rest of the cost; its rule reads
   *  the mode 'x=N' (Electrodominance) or xOfSpellBeingCast (Blue Sun's Zenith). */
  castInstantOrSorceryWithX(card: CardDef, x: number): boolean {
    this.xOfSpellBeingCast = x;
    try {
      return this.castInstantOrSorcery(
        card,
        false,
        card.cost.plus(new Cost(x)),
      );
    } finally {
      this.xOfSpellBeingCast = 0;
    }
  }

  /** The mana we would pay to cast this permanent now (its cost after reductions, with the commander tax). */
  manaToCast(card: CardDef, fromCommand = false): number {
    let cost = this.effectiveCost(card);
    if (fromCommand) cost = this.commanderCost(card, cost);
    return cost.manaValue;
  }

  // ================================================================ lands
  /** Does this land enter tapped right now? It checks the card's real condition: lands that always enter tapped;
   *  snarls (a Forest or Island card in hand to reveal); check lands (control a land of those types); fast lands
   *  (two or fewer other lands); slow lands (two or more other lands); battle lands and Sunken Hollow (two or
   *  more basic lands). Evaluate it before the land is on the battlefield; a land in hand doesn't count itself. */
  entersTapped(card: CardDef): boolean {
    return entersTappedByItsText(this, card);
  }
  /** A shock land (Stomping Ground): do we pay 2 life for it to enter untapped? Default: when its mana lets us cast
   *  a spell we want this turn, with life to spare. */
  paysLifeForUntappedLand(_card: CardDef): boolean {
    return this.mayPayLifeForUntappedLand() && needsManaThisTurn(this);
  }
  mayPayLifeForUntappedLand(): boolean {
    return this.myLife > LEAST_LIFE_TO_PAY_FOR_SHOCK_LAND;
  }
  /** The land choice being played or tried (land-for-this-turn.ts), else null. */
  landChoice: LandChoice | null = null;

  /** Plays the best lands from hand, as many as our land drops allow. */
  playLand(): void {
    while (playBestLand(this));
  }
  /** A land drawn after that (an attack trigger, a draw spell) is played too, while the land drop is unused. Called
   *  before each choice of a main phase; a deck that plans its land drop replaces it. */
  playLandDrawnLater(): void {
    // (a land is played only in a main phase, not in the windows of the end steps)
    if (this.isInOurEndStep || this.isInOpponentsTurn) return;
    while (playBestLand(this));
  }

  /** A land entered the battlefield under our control (landfall). gone = it was sacrificed right away (Evolving Wilds). */
  onLandEnter(permanent: Permanent, gone: boolean): void {
    landEnterTrigger(this, permanent, gone);
    landfallOfCommonCards(this);
    landfallTriggers(this, permanent);
  }

  // ================================================================ card actions
  flashback(card: CardDef): boolean {
    return castWithFlashback(this, card);
  }

  wishclaw(card: CardDef): boolean {
    return castAndActivateWishclaw(this, card);
  }

  wizardcycle(card: CardDef): boolean {
    return wizardcycleCard(this, card);
  }

  transmute(card: CardDef): boolean {
    return transmuteCard(this, card);
  }

  /** Cycling: pay its cost ("Cycling {2}" in the text; {2} if the text doesn't say), discard it, draw a card. */
  cycle(card: CardDef): boolean {
    return cycleCard(this, card);
  }

  // ================================================================ choosing what to do
  /** Use a ritual only if it lets us cast something good we otherwise can't. (Tested without Treasures: the test
   *  pays for real and restores a snapshot.) */
  /** Is a ritual also worth casting when it lets us make one more smaller play (two creatures instead of one), not only
   *  one play we couldn't pay for? A deck says yes (planner.ts). */
  ritualsEnableSeveralPlays(): boolean {
    return false;
  }

  /** Rise of the Dark Realms: the creature cards in the other players' graveyards come too (a pod; a deck decides how). */
  reanimateFromOtherGraveyards(): void {}

  ritualCandidates(candidates: Candidate[]): Candidate[] {
    return this.withoutExpendableMana(() =>
      this.whileTestingPaymentsInSnapshot(() =>
        ritualCandidatesThatHelp(this, candidates),
      ),
    );
  }

  /** Cabal Ritual: {B}{B}{B}, or five with threshold (seven or more cards in the graveyard). `cardsLeaving`: cards
   *  about to leave the graveyard (Cabal Ritual itself, cast from there). */
  cabalMana(cardsLeaving = 0): number {
    return this.graveyard.length - cardsLeaving >= 7 ? 5 : 3;
  }

  /** Rite of Flame: {R}{R}, and {R} more for each Rite of Flame in our graveyard. */
  riteOfFlameMana(): number {
    return (
      2 + this.graveyard.filter((card) => card.name === 'Rite of Flame').length
    );
  }

  /** Drain Power: a goldfish opponent has about one land per turn, and part of them (config.opp_lands_untapped,
   *  rounded down) is still untapped during our turn. */
  drainPowerMana(): number {
    return Math.floor(
      this.turn *
        ((this.config.opp_lands_per_turn as number) ?? 1) *
        ((this.config.opp_lands_untapped as number) ?? 1),
    );
  }

  /** Energy Tap: the untapped creature with the highest mana value that isn't a mana source and isn't about to
   *  attack (a deck can refine this). */
  energyTapTarget(): Permanent | null {
    const permanents = this.battlefield.filter(
      (permanent) =>
        permanent.card.isCreature &&
        !permanent.tapped &&
        !this.manaSourceKind(permanent, true) &&
        this.canTapForEnergy(permanent),
    );
    return permanents.length
      ? firstMax(permanents, (permanent) => permanent.card.manaValue)
      : null;
  }

  canTapForEnergy(permanent: Permanent): boolean {
    return true;
  }

  /** How a ritual from ritualCandidates is cast (a deck may add its cast triggers). */
  castRitual(card: CardDef, fromGraveyard = false): boolean {
    return this.castInstantOrSorcery(card, fromGraveyard);
  }

  orderedCandidates(main2: boolean): Candidate[] {
    const candidates = this.candidates(main2);
    candidates.push(...this.playableExileCandidates());
    candidates.push(...this.ritualCandidates(candidates));
    sortDesc(candidates, (candidate) => candidate.score);
    this.whileTestingPaymentsInSnapshot(() => moveRockFirst(this, candidates));
    return candidates;
  }

  // ---------------------------------------------------------------- turn planner
  /** Try each option on a copy of the game (library re-shuffled, so no peeking at draws), finish the
   *  turn greedily, and score where it ends up. Returns the best index. */
  plan(options: number[], main2: boolean): number {
    return planBestOption(this, options, main2);
  }

  /** Do the best thing we can pay for, again and again, checking for a kill before each (planner.ts). Returns true
   *  when the game is won. */
  develop(main2 = false): boolean {
    return developTurn(this, main2);
  }

  // ================================================================ turn
  /** The deck's mulligan rule (engine/game/mulligan.ts), or null for the default: keep 2 to 5 lands. */
  mulliganRule(): MulliganRule | null {
    return null;
  }

  /** Keep the 7 cards in hand on this mulligan attempt? Default: the deck's rule (mulligan.ts). A deck hook. */
  keepsOpeningHand(rule: MulliganRule, attempt: number): boolean {
    return keepsHand(rule, attempt, this.hand);
  }

  /** The card a kept hand puts on the bottom (a London mulligan). Default: the least valued. A deck hook. */
  cardToBottomOfOpeningHand(): C.CardDef {
    return firstMin(this.hand, (card) => this.cardValue(card));
  }

  /** Draws the opening hand with its mulligans (turn.ts). */
  mulligan(): void {
    drawOpeningHand(this);
  }

  startTurn(): void {
    startOurTurn(this);
    this.opponentLifeAtTurnStart = this.life.slice();
    this.creatureSpellsCastThisTurn = 0;
    this.instantsAndSorceriesCastThisTurn = 0;
    this.endThisTurnsCostEffects();
    this.redManaKeptUntilEndOfTurn = 0;
    this.lifeGainedThisTurn = 0;
    this.creaturesDiedThisTurn = 0;
    this.opponentsDealtCombatDamageThisTurn = [];
    this.hasCreatedTokenThisTurn = false;
    this.foodsSacrificedThisTurn = 0;
    this.lifeLostPerCardToOpponentGraveyardThisTurn = 0;
    this.hasSpeedRisenThisTurn = false;
    this.cardsDrawnThisTurn = 0;
    this.goldfishOpponentCardsDrawnThisTurn = this.life.map(() => 0);
    this.isDamageToUsPreventedUntilOurTurn = false;
  }
  /** The cost effects that last this turn end (World War Hulk's free creature spell, the prowl condition). */
  private endThisTurnsCostEffects(): void {
    this.isNextRedOrGreenCreatureSpellFree = false;
    this.hasDinosaurDealtCombatDamageThisTurn = false;
  }
  /** "Until your next turn, prevent all damage that would be dealt to you" (Morningtide's Light): startTurn ends it;
   *  a pod's combat reads it (Game.fogPrevent). */
  isDamageToUsPreventedUntilOurTurn = false;

  /** Our next turn begins: the turn number moves on, the opponents have each drawn a card, everything untaps, the
   *  pool empties and this turn's flags reset (a new land drop, no spells cast yet). startTurn does it, and so does
   *  copyAtNextTurn for a search. A deck with per-turn state of its own that a search reads resets it here. */
  beginNewTurn(): void {
    beginNextTurn(this);
  }

  /** A quiet copy of the game for a search to play moves on: no log, and it never plays kill lines of its own. */
  copyForSearch(): this {
    const copy = this.clone();
    copy.verbose = false;
    copy.inRollout = true;
    copy.log = [];
    return copy;
  }

  /** copyForSearch at the start of our next turn (beginNewTurn; no upkeep or draw yet). */
  copyAtNextTurn(): this {
    const copy = this.copyForSearch();
    copy.beginNewTurn();
    return copy;
  }

  /** Moves the turn on to `step`. Mana left in the pool is lost (rule 106.4: it empties at the end of each step
   *  and phase). Lost mana usually means the AI wasted it, so the log says so. */
  enterStep(step: TurnStep): void {
    if (step === 'draw') this.hasDrawnInThisDrawStep = false;
    moveToStep(this, step);
  }

  /** Deck hook: something happens at the start of a step (e.g. mana added to the pool). */
  onEnterStep(_step: TurnStep): void {}

  /** The pod calls this at the end of another player's turn (blink.ts). */
  returnBlinkedCardsAtOpponentEndStep(): void {
    returnCardsBlinkedInOpponentTurn(this);
  }

  /** Exiles a group of cards we may play on these terms (playable-exile.ts) and returns the group's number. Our own
   *  cards must already be taken out of their zone. */
  exileAsPlayable(cards: CardDef[], terms: PlayableExileTerms): number {
    return exileAsPlayable(this, cards, terms);
  }

  /** Exiles a group of cards of several owners (Etali: ours and each opponent's) we may play on the same terms, and
   *  returns the group's number. */
  exileGroupAsPlayable(
    exiled: ExiledCardOfPlayer[],
    terms: Omit<PlayableExileTerms, 'owner'>,
  ): number {
    return exileGroupAsPlayable(this, exiled, terms);
  }

  /** The playable exile's entries we may play now. */
  entriesPlayableFromExile(): PlayableExileEntry[] {
    return entriesPlayableFromExile(this);
  }

  /** Takes an entry off the playable exile as its card is played. */
  removePlayableExileEntry(entry: PlayableExileEntry): void {
    removePlayableExileEntry(this, entry);
  }

  /** The effect that exiled this group has finished: its 'now' cards stay exiled for good. */
  endPlayableExileGroup(group: number): void {
    endPlayableExileGroup(this, group);
  }

  /** Our turn's cleanup: the playable exile's counters go down, and the entries that ran out end. */
  expirePlayableExileAtEndOfOurTurn(): void {
    expirePlayableExileAtEndOfOurTurn(this);
  }

  /** The deck's choice: which of these playable exile entries to play now, in order. Default: the ones we can play
   *  now (canPlayFromExileNow: payable, no counterspell or answer), the card cardValue likes most first. */
  chooseEntriesToPlayFromExile(
    entries: readonly PlayableExileEntry[],
  ): PlayableExileEntry[] {
    return entriesWorthPlayingNow(this, entries);
  }

  /** What playing an entry's card is worth as a candidate of our turn (0 or less: not played). Default: a land's and
   *  an instant's or sorcery's cardValue, a permanent's battlefieldValue. */
  scoreToPlayFromExile(entry: PlayableExileEntry): number {
    const card = entry.card;
    return card.land === null && !card.isInstantOrSorcery
      ? this.battlefieldValue(card)
      : this.cardValue(card);
  }

  /** Plays an entry's card (a land with our land drop, a spell cast from exile at its cost). False when it can't. */
  playFromPlayableExile(entry: PlayableExileEntry): boolean {
    return playFromPlayableExile(this, entry);
  }

  /** An effect lets us cast its group now (Etali): the choice is played in order, then the rest is skipped. */
  playPlayableExileGroupNow(group: number): void {
    playPlayableExileGroupNow(this, group);
  }

  /** The candidates of our turn for the playable exile's entries (orderedCandidates adds them for every deck). */
  playableExileCandidates(): Candidate[] {
    return playableExileCandidates(this);
  }

  endTurn(): void {
    this.redManaKeptUntilEndOfTurn = 0;
    returnBlinkedCards(this);
    this.endStep();
    this.hasWonInOurEndStep = playOurEndStep(this);
    if (this.hasWonInOurEndStep) return;
    castExtraTurnSpellIfItWins(this, true);
    if (this.isCast >= 4 && this.isOnBattlefield('Case of the Ransacked Lab'))
      this.caseSolved = true;
    this.discardToMaximumHandSize();
  }

  /** The cleanup's discard down to our maximum hand size. */
  discardToMaximumHandSize(): void {
    const maximumHandSize = this.maximumHandSize();
    if (this.hand.length > maximumHandSize)
      this.discard(this.hand.length - maximumHandSize);
  }

  /** The turn number the results count: an extra turn counts as the turn it follows. */
  turnForResults(): number {
    return this.turn - this.extraTurnsTaken;
  }

  /** Our maximum hand size at cleanup: none, twenty (Twenty-Toed Toad) or seven. */
  maximumHandSize(): number {
    if (this.hasNoMaximumHandSize()) return Infinity;
    if (this.isOnBattlefield('Necrodominance')) return NECRODOMINANCE_HAND_SIZE;
    return this.isOnBattlefield('Twenty-Toed Toad') ? 20 : 7;
  }

  /** Do we skip the discard to seven at the end of the turn? (A deck adds its own cards.) */
  hasNoMaximumHandSize(): boolean {
    return (
      this.hasNoMaximumHandSizeForTheGame ||
      this.isOnBattlefield('Reliquary Tower') ||
      this.isOnBattlefield('Thought Vessel') ||
      this.isOnBattlefield('Decanter of Endless Water') ||
      this.isOnBattlefield('Graceful Adept') ||
      this.isOnBattlefield('Vnwxt, Verbose Host') ||
      this.isOnBattlefield('Body of Knowledge') ||
      this.isOnBattlefield('Wizard Class') ||
      this.isOnBattlefield('Folio of Fancies') ||
      this.isOnBattlefield('Nerd Rage') // (its creature has it)
    );
  }

  /** A counterspell of ours countered this spell (a pod): the counterspell's own rule runs (Mana Drain). */
  weCounteredSpell(counterspell: CardDef, countered: CardDef): void {
    rulesOf(counterspell)?.whenItCountersSpell?.(this, countered);
    weCounterSpellTriggers(this, countered);
  }
  /** A permanent's ability of ours (Glen Elendra Archmage) countered this spell. */
  weCounteredSpellWithAbility(countered: CardDef): void {
    weCounterSpellTriggers(this, countered);
  }

  /** We countered a spell of our own (we paid manaSpent for it) with this counterspell: what it gives us (Gale's
   *  self-counter). */
  weCounteredOurOwnSpell(
    counterspell: CardDef,
    countered: CardDef,
    manaSpent: number,
  ): void {
    rulesOf(counterspell)?.whenItCountersOurSpell?.(this, countered, manaSpent);
    weCounterSpellTriggers(this, countered);
  }

  /** Do we control a Wizard (Mana Sculpt)? */
  controlsWizard(): boolean {
    return this.creatures().some((creature) =>
      C.hasCreatureType(this.effectiveCard(creature), 'Wizard'),
    );
  }

  /** A pod: every player's permanents of this colour return to their owners' hands (Wash Out). False in a goldfish
   *  game, where the rule returns only ours. */
  podBounceEveryPermanentOfColour(
    _colour: 'W' | 'U' | 'B' | 'R' | 'G',
    _sourceName: string,
  ): boolean {
    return false;
  }

  /** Do we take the first turn of the game? The pod says so for each player; a goldfish game always starts. */
  isStartingPlayer = true;

  /** Before the first turn: the opening hand and mulligans. */
  setup(): void {
    this.isEnergybendingActive = false;
    this.highTidesThisTurn = this.muck = 0;
    this.spellsCast = 0;
    this.mulligan();
    this.say('opening hand', formatList(this.hand.map((card) => card.name)));
    putOpeningHandLeylineOntoBattlefield(this);
    putOpeningHandGemstoneCavernsOntoBattlefield(this);
  }

  /** One full turn of ours. Returns true when the game ended in it (a win, or we lost). A pod plays the decks' turns in seat order. */
  takeTurn(): boolean {
    return playTurn(this);
  }

  /** develop(), but in a pod a declared win may be answered: then the turn goes on without the card it was stopped at. */
  developWin(main2 = false): boolean {
    return developUntilTheWinStands(this, main2);
  }

  /** The win stands: the copy the kill line was played on becomes the game, with its log and card moves. */
  adoptKillLineCopy(): void {
    adoptKillLineCopyAsTheGame(this);
  }

  /** Play the game. Returns [first turn with any kill, first turn with a kill + counter backup]. */
  play(): [number | null, number | null] {
    this.setup();
    const maxTurn = this.config.max_turn as number;
    while (this.turnForResults() < maxTurn || this.pendingExtraTurns.length)
      if (this.takeTurn()) break;
    this.logCardMovesSoFar();
    return [this.unprotectedKillTurn, this.protectedKillTurn];
  }

  // ================================================================ deck hooks
  /** The snapshot of this game that the deck's kill search works on. */
  abstract buildKillSearchState(
    nextTurn?: boolean,
    add?: string[],
    remove?: string[],
  ): S;
  /** A de-duplication key of a snapshot (the main kill check skips a search if nothing changed). */
  abstract killSearchStateKey(state: S): string;
  /** The snapshot's mana pool (for the verbose log). */
  killSearchStatePool(_state: S): Record<string, number> {
    return {};
  }
  /** Cheap pre-filter: is a kill conceivable at all? */
  killReachable(_state: S): boolean {
    return true;
  }
  abstract killSearch(): KillSearcher<S>;
  /** Everything the AI may do now. */
  abstract candidates(main2: boolean): Candidate[];
  /** What the AI may cast at instant speed at the end of the opponents' turns (engine/game/instant-speed.ts). */
  opponentsEndStepCandidates(): Candidate[] {
    return [];
  }

  /** How much we want this card in hand (used for discards, scry, tutors, mulligans). */
  cardValue(card: CardDef): number {
    return card.land !== null ? 60 : 30;
  }
  discardValue(card: CardDef): number {
    return this.cardValue(card);
  }
  /** The creature sacrificed to cast a spell (Eldritch Evolution, Diabolic Intent), when the deck picked none:
   *  default the one we'd miss least; null when none may go. */
  creatureToSacrificeForSpell(_spell: CardDef): Permanent | null {
    const creatures = this.creatures();
    return creatures.length
      ? firstMin(creatures, (creature) => this.battlefieldValue(creature.card))
      : null;
  }
  /** Can this deck use another player's card that most decks skip (stolen-cards.ts SKIPPED_STOLEN_CARDS)? */
  canUseSkippedStolenCard(_card: CardDef): boolean {
    return false;
  }
  /** The card we name for Demonic Consultation; null names one that is not in the library, so all of it is exiled (the
   *  Oracle decks, library-combo.ts). */
  cardToNameForConsultation(): string | null {
    return null;
  }
  /** Tainted Pact: do we put this exiled card into our hand (and stop)? Default no: the Oracle decks exile the whole
   *  library (library-combo.ts). */
  keepsCardFromTaintedPact(_card: CardDef): boolean {
    return false;
  }
  instantOrSorceryDevelopmentValue(
    _card: CardDef,
    _fromGraveyard = false,
  ): number {
    return 0;
  }
  tutorTarget(
    allowed: (card: CardDef) => boolean,
    _toTop: boolean,
    _spent: string | null = null,
    _rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : null;
  }
  /** Which card a search that puts a card onto the battlefield takes (Sisay, Green Sun's Zenith, Chord of Calling):
   *  by default the one we want most on the battlefield. `source` is the card searching. */
  cardToPutOntoBattlefieldFromLibrary(
    candidates: CardDef[],
    _source: CardDef,
  ): CardDef {
    return firstMax(candidates, (card) => this.battlefieldValue(card));
  }
  /** What an untap effect untaps (Ioreth, Derevi, Tyvar; engine/card-rules/untappers.ts): up to `count` of our
   *  permanents that pass `allowed`. By default the tapped ones we want most on the battlefield. */
  permanentsToUntap(
    _source: Permanent,
    count: number,
    allowed: (permanent: Permanent) => boolean,
  ): Permanent[] {
    return sortDesc(
      this.battlefield.filter(
        (permanent) =>
          permanent.tapped && permanent.owner === null && allowed(permanent),
      ),
      (permanent) => this.battlefieldValue(permanent.card),
    ).slice(0, count);
  }
  /** May we activate our creatures' abilities as though they had haste (Tyvar, Shang-Chi)? */
  mayActivateAsThoughHaste(): boolean {
    return (
      this.mayHaveStaticEffects &&
      this.battlefield.some(
        (permanent) =>
          rulesOf(permanent.card)?.letsOurCreaturesActivateAsThoughHaste,
      )
    );
  }
  /** Did ascend give us the city's blessing (Twilight Prophet)? It lasts the rest of the game. */
  hasCitysBlessing = false;
  /** Black Market Connections' modes this turn (engine/card-rules/anthems.ts). Default: a card (2 life) above 12
   *  life, a Treasure (1 life) up to turn 8 above 8 life, a 3/2 (3 life) above 25 life. */
  blackMarketModes(): string[] {
    const modes: string[] = [];
    if (this.myLife > 12) modes.push(BUY_INFORMATION);
    if (this.turn <= 8 && this.myLife > 8) modes.push(SELL_CONTRABAND);
    if (this.myLife > 25) modes.push(HIRE_A_MERCENARY);
    return modes;
  }
  /** A land from our library onto the battlefield (Into the Wilds), untapped: `how` names the card. A deck with its
   *  own land play puts it its way (Aesi). */
  putLandFromLibrary(land: CardDef, how: string): void {
    this.takeCard(land, 'library');
    const permanent = new Permanent(land, land.land, this.entersTapped(land));
    permanent.sick = isLandCreature(land);
    this.putOntoBattlefield(permanent);
    this.say(how, '->', land);
    this.onLandEnter(permanent, false);
  }
  /** Jace, Wielder of Mysteries' +1 ("target player mills two"): do we mill ourselves? Default: no. */
  millsOurselves(_source: CardDef): boolean {
    return false;
  }
  /** Ormos, Archive Keeper: three cards with different names to discard for its draw five, or null to keep them.
   *  Default: the three we want least, each worth 50 or less. */
  cardsToDiscardForOrmos(): CardDef[] | null {
    const names = new Set<string>();
    const picks: CardDef[] = [];
    for (const card of this.hand
      .slice()
      .sort(
        (first, second) => this.cardValue(first) - this.cardValue(second),
      )) {
      if (names.has(card.name) || this.cardValue(card) > 50) continue;
      names.add(card.name);
      picks.push(card);
      if (picks.length === 3) return picks;
    }
    return null;
  }
  /** Folio of Fancies' X ({X}{X}, {T}: each player draws X). Default: the largest X we can pay. */
  xForFolio(): number {
    let x = 0;
    while (x < 30 && this.canPay(new Cost(2 * (x + 1)))) x++;
    return x;
  }
  /** Each opponent draws `count` (Folio of Fancies): only in a pod (Game). */
  /** Each opponent draws cards (Faerie Mastermind, Folio of Fancies): see opponentDraws. */
  eachOpponentDraws(count: number): void {
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot)) this.opponentDraws(slot, count);
  }
  /** Casts a spell with delve (Treasure Cruise): `delveCount` cards from our graveyard are exiled and each pays {1}
   *  of its generic cost. False (and nothing exiled) when the rest can't be paid. */
  castWithDelve(card: CardDef, delveCount: number): boolean {
    const base = this.effectiveCost(card);
    const exiledCount = Math.min(
      delveCount,
      base.generic,
      this.graveyard.length,
    );
    const cost = base.withGeneric(base.generic - exiledCount);
    if (!this.canPay(cost, true)) return false;
    for (let i = 0; i < exiledCount; i++)
      this.putCard(
        this.takeCardAt('graveyard', this.graveyard.length - 1),
        'exile',
      );
    return this.castInstantOrSorcery(card, false, cost);
  }
  /** Burning-Rune Demon: up to two different cards (not the Demon) from our library, the one an opponent gives us
   *  first, the one it bins second. The deck picks them (tutorTarget); by default the opponent bins the better. */
  twoCardsForOpponentToChoose(source: CardDef): (CardDef | null)[] {
    const first = this.tutorTarget((card) => card.name !== source.name, false);
    const second =
      first &&
      this.tutorTarget(
        (card) => card.name !== source.name && card.name !== first.name,
        false,
      );
    if (!first || !second) return [first, null];
    return this.cardValue(first) <= this.cardValue(second)
      ? [first, second]
      : [second, first];
  }
  /** An opponent's trigger asks us to pay for the spell we just cast (Rhystic Study, Esper Sentinel, Mystic Remora,
   *  Wandering Archaic): pays if we want to and can. */
  paysForOpponentsTrigger(amount: number): boolean {
    return (
      this.wantsToPayOpponentsTax(amount) && this.pay(new Cost(amount), false)
    );
  }
  /** Do we pay that when we can? By default always. */
  wantsToPayOpponentsTax(_amount: number): boolean {
    return true;
  }
  /** A pod: do we pay Mystic Remora's cumulative upkeep while it is small? A deck says no when it needs that mana. */
  wantsToPayForRemora(): boolean {
    return true;
  }
  /** Do we draw a card for 1 life (Taborax)? By default while we have more than 5 life. */
  wantsToPayLifeForCard(_source: CardDef): boolean {
    return this.myLife > 5;
  }
  /** Gifts Ungiven: the cards we search for (up to four with different names, already taken from the library) and
   *  the two of them the opponent puts into our graveyard. By default the best card of each name, and the opponent
   *  bins the two we value most. */
  giftsUngivenPile(): { searched: CardDef[]; toGraveyard: CardDef[] } {
    const searched: CardDef[] = [];
    for (let i = 0; i < 4; i++) {
      const pickedNames = new Set(searched.map((card) => card.name));
      const target = this.tutorTarget(
        (card) => !pickedNames.has(card.name),
        false,
      );
      if (target === null) break;
      searched.push(target);
      this.takeCard(target, 'library');
    }
    sortDesc(searched, (card) => this.cardValue(card));
    return { searched, toGraveyard: searched.slice(0, 2) };
  }
  /** Intuition: the three cards we search for (already taken from the library) and the one the opponent gives us (the
   *  rest go to our graveyard). By default the cards tutorTarget wants, and the opponent gives us the one we value
   *  least. */
  intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const searched: CardDef[] = [];
    for (let i = 0; i < 3; i++) {
      const target = this.tutorTarget(
        (card) => !searched.includes(card),
        false,
      );
      if (target === null) break;
      searched.push(target);
      this.takeCard(target, 'library');
    }
    const toHand = searched.length
      ? searched.reduce((least, card) =>
          this.cardValue(card) < this.cardValue(least) ? card : least,
        )
      : null;
    return { searched, toHand };
  }
  /** Does a card that would go to our graveyard go to exile instead (Necrodominance, Yawgmoth's Will, an
   *  opponent's Dauthi Voidwalker)? */
  isGraveyardReplacedByExile(): boolean {
    return (
      this.mayPlayFromGraveyardThisTurn ||
      this.isOnBattlefield('Necrodominance') ||
      (this.mayFaceStax && isOurGraveyardExiledByOpponent(this))
    );
  }
  /** Rough value of a position when no kill is in sight (higher is better). */
  positionValue(): number {
    return 0;
  }
  /** Attack (the default goldfish deals no combat damage). */
  combat(): void {}
  /** Something entered the battlefield (ETB triggers, "whenever a creature enters"). */
  onEnter(permanent: Permanent, from: Zone): void {
    replacementsAsAnotherOfOursEnters(this, permanent);
    triggersOfOthersOnEnter(this, permanent, from);
    enterTriggerOfCommonCard(this, permanent);
    if (this.isCreatureNow(permanent))
      this.hasCreatureEnteredSinceLastUpkeep = true;
  }
  /** A permanent of ours left the battlefield: it died, was blinked, or an opponent removed it ("leaves the
   *  battlefield" triggers). It's already off the battlefield. */
  onLeave(permanent: Permanent): void {
    leaveTriggers(this, permanent);
  }
  /** Which dungeon "venture into the dungeon" enters when we are in none. */
  chooseDungeon(_dungeons: Dungeon[]): string {
    return 'Lost Mine of Phandelver';
  }
  /** Which room to move to (the rooms the current one leads to). Default: the one worth the most. */
  chooseDungeonRoom(rooms: DungeonRoom[]): DungeonRoom {
    return bestRoom(rooms);
  }
  /** The cards we exile from our graveyard when a card lets us exile `count` of them (Emeritus of Ideation), or null
   *  to exile none. Default: the ones that went there first, when there are enough. */
  cardsToExileFromGraveyard(count: number): CardDef[] | null {
    return this.graveyard.length >= count
      ? this.graveyard.slice(0, count)
      : null;
  }
  /** The creature of ours a wipe spares ("choose up to one target creature": Avatar's Wrath), or null. Default: our
   *  strongest. */
  creatureToSpareFromWipe(_wipe: CardDef): Permanent | null {
    const creatures = this.creatures();
    return creatures.length
      ? firstMax(creatures, (creature) => this.power(creature))
      : null;
  }
  /** Kykar's choice: another creature of ours to exile until the next end step (else it makes a Spirit). Default:
   *  the one most worth blinking; before combat only one that can't attack anyway (it would miss the attack). */
  creatureToBlinkUntilNextEndStep(source: Permanent): Permanent | null {
    const isBeforeCombat = this.step === 'main1' && !this.attacked;
    return bestCreatureToBlink(
      this,
      (other) =>
        other !== source && (!isBeforeCombat || !this.canAttack(other)),
    );
  }
  /** How much we want this permanent blinked (its enter trigger again). Only one above 0 is chosen by a blink
   *  spell that picks; a token is never worth it (it would be gone). Decks override it for their own cards. */
  blinkValue(permanent: Permanent): number {
    if (permanent.token) return -1;
    return permanent.card.isCreature ? permanent.card.manaValue : 0;
  }
  /** A creature died (death triggers). It's already off the battlefield (and in the graveyard if a card). */
  onDies(permanent: Permanent): void {
    if (permanent.card.isCreature) this.creaturesDiedThisTurn += 1;
    triggersOnDeath(this, permanent);
    deathTriggerOfCommonCard(this, permanent);
    if (permanent.card.isCreature) drawWhenCreatureDies(this, permanent);
    this.returnWithPersist(permanent);
    this.returnWithUndying(permanent);
  }
  /** Extra power / toughness from static effects (e.g. +1/+1 per creature card in the graveyard). */
  powerBonus(permanent: Permanent): number {
    return (
      (this.mayHaveStaticEffects
        ? bonusFromPermanents(this, permanent, 'power')
        : 0) + this.bonusFromOtherPlayers(permanent)
    );
  }
  toughnessBonus(permanent: Permanent): number {
    return (
      (this.mayHaveStaticEffects
        ? bonusFromPermanents(this, permanent, 'toughness')
        : 0) + this.bonusFromOtherPlayers(permanent)
    );
  }
  /** The power and toughness the other players' permanents give this creature of ours (Gauntlet of Power). */
  private bonusFromOtherPlayers(permanent: Permanent): number {
    return this.mayBeAffectedByOtherPlayers
      ? bonusFromOtherPlayersPermanents(this, permanent)
      : 0;
  }
  /** The other players' permanents that do something to our creatures or lands (a pod: Game asks the table). */
  otherPlayersPermanentsAffectingUs(): PermanentOfAnotherPlayer[] {
    return [];
  }
  /** The stax pieces that may touch our spells and searches (engine/game/stax-effects.ts), with their controllers'
   *  games: ours, and in a pod the other players'. */
  staxPermanents(): PermanentOfAnotherPlayer[] {
    if (!this.mayFaceStax) return [];
    const ours = this.battlefield
      .filter((permanent) => isStaxPiece(permanent.card))
      .map((permanent) => ({ controller: this as GameCore, permanent }));
    return [...ours, ...this.otherPlayersStaxPermanents()];
  }
  /** The other players' creatures (a pod: Game asks the table; none in a goldfish game). */
  opponentsCreatures(): PermanentOfAnotherPlayer[] {
    return [];
  }
  /** The other players' stax pieces (a pod: Game asks the table). */
  otherPlayersStaxPermanents(): PermanentOfAnotherPlayer[] {
    return [];
  }
  /** May we cast spells from anywhere but our hand now (not while an opponent controls Drannith Magistrate)? */
  mayCastFromOutsideHand(): boolean {
    return !this.mayFaceStax || !isCastingOnlyFromHand(this);
  }
  /** Do the stax pieces (and an opponent's Silence) let us cast this spell, costing this much, from this zone now? Not
   *  from outside our hand under an opponent's Drannith Magistrate, nor with no mana spent while a Vexing Bauble or an
   *  opponent's Lavinia would counter it, nor a noncreature spell dearer than our land count under Lavinia, nor a tutor
   *  while an opponent's Opposition Agent would take what it finds: the AI keeps the card instead. */
  isSpellAllowedByStax(
    card: CardDef,
    cost: Cost,
    isFromHand: boolean,
  ): boolean {
    if (this.turnWeCantCastSpells === this.turn) return false;
    if (this.turnWeCantCastNoncreatureSpells === this.turn && !card.isCreature)
      return false;
    if (!this.mayFaceStax) return true;
    if (isDearerThanOurLandsAllow(this, card)) return false;
    if (!isFromHand && isCastingOnlyFromHand(this)) return false;
    if (isTutor(card) && this.isSearchTakenByOpponent()) return false;
    return (
      cost.manaValue > 0 ||
      card === this.spellPaidForInAdvance ||
      !areSpellsWithoutManaCountered(this)
    );
  }
  /** A spell cast for {0} now because its mana was already paid (Thassa's Oracle's library exiler). */
  spellPaidForInAdvance: CardDef | null = null;
  /** Would an opponent's Opposition Agent take what we find in our library now? */
  isSearchTakenByOpponent(): boolean {
    return this.mayFaceStax && opponentTakingOurSearches(this) !== null;
  }
  /** At the beginning of our end step (before cleanup). */
  endStep(): void {
    endStepTriggers(this);
  }
  /** At the beginning of our upkeep (before the draw). */
  upkeep(): void {
    upkeepOfCommonCards(this);
  }
  /** At the beginning of opponent `slot`'s upkeep (for "each upkeep" triggers). Goldfish opponents take their turns
   *  between ours; a pod calls this for real turns. */
  opponentUpkeep(slot = 0): void {
    opponentUpkeepTriggers(this, slot);
  }
  /** At the end step of another player's turn: what we do at instant speed there (sacrifice outlets, "once each turn"
   *  abilities that are fresh again). Goldfish opponents take their turns between ours; a pod calls this for real turns. */
  opponentEndStep(): void {}

  // ================================================================ goldfish combat for creature decks
  /** Can this creature attack now? (A deck may keep some home, e.g. Spore Frog.) */
  canAttack(permanent: Permanent): boolean {
    return (
      permanent.card.isCreature &&
      !permanent.tapped &&
      (!permanent.sick ||
        this.hasOwnKeyword(permanent, 'haste') ||
        this.ourCreaturesHave('haste')) &&
      this.power(permanent) > 0
    );
  }

  /** A creature that stays home and stops all combat damage to us (Spore Frog), or null. */
  fogBlocker(): Permanent | null {
    return null;
  }

  /** Would this much extra damage win the game? (Default: every opponent dead.) */
  winsWith(damage: number): boolean {
    let left = damage;
    for (let i = 0; i < this.life.length; i++)
      if (this.isOpponentAlive(i)) left -= this.life[i];
    return left >= 0;
  }

  /** Attack triggers, called with the attackers before damage. Returns creatures that join the attack
   *  (e.g. tokens put onto the battlefield tapped and attacking); they count for blocking too. */
  onAttack(attackers: Permanent[]): Permanent[] {
    return attackTriggers(this, attackers);
  }

  /** Goldfish combat for creature decks (goldfish-combat.ts): fliers connect, opponents block half of the others,
   *  and the biggest attack that keeps us above config.combat_safety life after crackback; in a pod, arenaCombat. */
  creatureCombat(): void {
    playGoldfishCombat(this);
  }

  /** Can this attacker not be blocked by a goldfish opponent (flying, shadow, "can't be blocked")? With Midnight
   *  Pathlighter only legendary creatures block: most opponents have a legendary commander, so one of them blocks
   *  our biggest ground creature and the rest get through. Decks override it. */
  evasive(permanent: Permanent): boolean {
    if (
      this.fliesNow(permanent) ||
      this.hasOwnKeyword(permanent, 'unblockable')
    )
      return true;
    if (!this.areOurCreaturesBlockedOnlyByLegendary()) return false;
    const groundCreatures = this.creatures().filter(
      (creature) => !this.fliesNow(creature),
    );
    return (
      firstMax(groundCreatures, (creature) => this.power(creature)) !==
      permanent
    );
  }
  /** Does it fly now (its card, or a keyword from our cards: Akroma's Memorial, Cloister Gargoyle)? */
  fliesNow(permanent: Permanent): boolean {
    return (
      permanent.card.flying ||
      this.ourCreaturesHave('flying') ||
      this.hasOwnKeyword(permanent, 'flying')
    );
  }
  /** Can our creatures be blocked only by legendary creatures (Midnight Pathlighter)? */
  areOurCreaturesBlockedOnlyByLegendary(): boolean {
    return this.battlefield.some(
      (permanent) =>
        rulesOf(permanent.card)?.ourCreaturesBlockedOnlyByLegendary,
    );
  }
  /** Do our creatures have this keyword from a card of ours (Lavaleaper's haste, Wonder's flying from the
   *  graveyard)? A creature's own keywords are on its card. */
  ourCreaturesHave(keyword: string): boolean {
    return (
      (this.mayHaveStaticEffects &&
        ourCreaturesHaveKeywordFromCards(this, keyword)) ||
      (this.mayBeAffectedByOtherPlayers &&
        ourCreaturesHaveKeywordFromOtherPlayers(this, keyword))
    );
  }
  /** After combat damage: the attackers that connected and the total damage dealt. */
  onCombatDamage(connected: Permanent[], _damage: number): void {
    for (const permanent of connected) combatDamageTriggerOf(this, permanent);
    creaturesDealtCombatDamageTriggers(this, connected);
  }

  // ================================================================ hooks for pod games (game.ts fills them in)
  // A goldfish game has no other players, so these do nothing. Game (game.ts) overrides them with the pod rules.
  /** Are we the real game of a player in a pod (not a planner copy, not a goldfish game)? */
  inArena(): boolean {
    return false;
  }
  /** The colours the opponents' lands could make (Exotic Orchard), or null in a goldfish game, which has none: any. */
  coloursOfOpponentsLands(): Set<string> | null {
    return null;
  }
  /** Is this a pod game, the real one or a planner's copy of it (Game)? */
  isPodGame(): boolean {
    return false;
  }
  /** We found a kill without counter backup: go for it now? (a pod's policy may say wait) */
  podAllowsKill(): boolean {
    return true;
  }
  /** We cast this spell: does an opponent counter it? */
  podCounters(_card: CardDef): boolean {
    return false;
  }
  /** We take the initiative: in a pod, every other player loses it. */
  podTakeInitiative(): void {}
  /** We become the monarch: in a pod, every other player stops being it. */
  podBecomeMonarch(): void {}
  /** Dungeon rooms that only hit an opponent's creature (a pod only: a goldfish game has no one to target). */
  podGoadBestCreature(): void {}
  podWeakenBestCreature(_powerLoss: number): void {}
  podStopBestCreatureAttackingUs(): void {}
  /** -X/-X until end of turn to the opponents' creatures (ours too if `includeOwn`), a pod only. */
  podShrinkCreatures(
    _amount: number,
    _includeOwn: boolean,
    _except: Permanent | null,
    _sourceName: string,
  ): void {}
  /** Removal on an enter or cast trigger: up to `count` of the opponents' permanents this answer hits, each worth at
   *  least `minimumValue` (a pod only: in a goldfish game they have none worth taking). Returns how many it took. */
  podSnipeUpTo(
    _answer: Answer,
    _sourceName: string,
    _count: number,
    _minimumValue: number,
  ): number {
    return 0;
  }
  /** Goad the creatures of every opponent until our next turn (a pod only: Kardur). */
  podGoadEachOpponentsCreatures(): void {}
  /** Goad the creatures of the opponent with the most power on the board (a pod only: Geode Rager). */
  podGoadStrongestOpponentsCreatures(): void {}
  /** Each opponent sacrifices a creature (a pod only; nontoken: Accursed Marauder; greatestPower: one with the
   *  greatest power, Will of the Abzan). */
  podEdict(_nontoken: boolean, _greatestPower = false): void {}
  /** An enter trigger's removal takes the biggest threat's best legal target (a pod only: Shriekmaw). */
  podSnipe(_answer: Answer, _sourceName: string): void {}
  /** Has this removal a target among the opponents' permanents, worth at least `minimumValue` to its owner (a pod
   *  only: in a goldfish game they have none)? */
  podHasRemovalTarget(_answer: Answer, _minimumValue = 0): boolean {
    return false;
  }
  /** Every creature of every living opponent goes back to its owner's hand (a pod only: Avatar's Wrath). */
  podBounceEveryOpponentsCreatures(_sourceName: string): void {}
  /** Our creature fights the opponents' best creature it can kill (a pod only: Bushwhack). */
  podFightBestCreature(_fighter: Permanent, _sourceName: string): void {}
  /** How many opposing creatures a -X/-X would kill now (0 in a goldfish game). */
  podCreaturesShrinkWouldKill(_amount: number): number {
    return 0;
  }
  /** We cast this spell: tell the opponents, so their "whenever an opponent casts a spell" cards trigger (before
   *  any counterspell, as the trigger goes on the stack above the spell). */
  podAnnounceCast(_card: CardDef): void {}
  /** We cast a spell (any spell, a copy we cast too): the opponents hear of it (podAnnounceCast), then our
   *  permanents' "whenever you cast a spell" triggers run (Pensive Professor). Every way of casting calls it. */
  weCastSpell(card: CardDef): void {
    if (this.spellNamesCastTurn !== this.turn) {
      this.spellNamesCastTurn = this.turn;
      this.spellNamesCast = [];
    }
    this.spellNamesCast.push(card.name);
    this.lastSpellCast = { card, mode: null };
    this.podAnnounceCast(card);
    spellCastTriggers(this, card);
  }
  /** The spells we cast this turn (their names): a counterspell could have met them (a win's winAttempt). */
  spellNamesCastThisTurn(): string[] {
    return this.spellNamesCastTurn === this.turn ? this.spellNamesCast : [];
  }
  private spellNamesCast: string[] = [];
  private spellNamesCastTurn = 0;
  /** The mana spent on the instant or sorcery whose cast triggers run now (weCastSpellSpending), else null: Ancient
   *  Cellarspawn reads it. */
  manaSpentOnSpellBeingCast: number | null = null;
  /** weCastSpell for an instant or sorcery we paid this much mana for. */
  weCastSpellSpending(card: CardDef, manaSpent: number): void {
    if (card.isCreature && isRedOrGreen(card))
      this.isNextRedOrGreenCreatureSpellFree = false;
    this.manaSpentOnSpellBeingCast = manaSpent;
    this.onSpellCast(card);
    try {
      this.weCastSpell(card);
    } finally {
      this.manaSpentOnSpellBeingCast = null;
    }
  }
  /** Can we cast spells? Not after an epic spell (epic.ts), nor in a turn an opponent's Silence stops us. */
  canCastSpells(): boolean {
    return (
      this.epicSpells.length === 0 && this.turnWeCantCastSpells !== this.turn
    );
  }
  /** Are all lands creatures (Nature's Revolt, Natural Affinity)? */
  areAllLandsCreatures(): boolean {
    return (
      this.areAllLandsCreaturesThisTurn ||
      (this.mayHaveStaticEffects && makesAllLandsCreatures(this))
    );
  }
  /** Are our lands creatures (all lands, or ours with Sylvan Awakening)? A land that is a creature can't tap for
   *  mana the turn it entered unless it has haste (mana-payment.ts). */
  areOurLandsCreatures(): boolean {
    return (
      this.areOurLandsCreaturesWithHasteUntilOurTurn ||
      this.areAllLandsCreatures()
    );
  }
  /** Do our lands have haste (Sylvan Awakening)? */
  doOurLandsHaveHaste(): boolean {
    return this.areOurLandsCreaturesWithHasteUntilOurTurn;
  }
  /** Eternal Dominion: a card from an opponent's library onto the battlefield under our control. A goldfish
   *  opponent's library is a stand-in: a land that taps for any colour. */
  // CHECK WHEN ANOTHER DECK PLAYS IT: a pod doesn't search the real library (the stand-in land there too)
  putCardFromOpponentLibrary(): void {
    const permanent = new Permanent(STOLEN_LAND, STOLEN_LAND.land);
    permanent.sick = false;
    this.putOntoBattlefield(permanent);
    this.say('Eternal Dominion takes a land');
    this.onLandEnter(permanent, false);
  }
  /** The creature cards in opponent `slot`'s graveyard: none in a goldfish game, the real ones in a pod (Game). */
  creatureCardsOfOpponentGraveyard(_slot: number): CardDef[] {
    return [];
  }
  /** Exiles this creature card from opponent `slot`'s graveyard (The Scarab God; a pod only). */
  exileCreatureCardFromOpponentGraveyard(_slot: number, _card: CardDef): void {}
  /** A creature card from opponent `slot`'s graveyard onto our battlefield (in a pod Game takes it from there). */
  stealCardFromGraveyard(_slot: number, card: CardDef): Permanent | null {
    return this.enterFromAnotherGraveyard(card);
  }
  /** How many creatures opponent `slot` has: none in a goldfish game, the real board in a pod (Game). */
  opponentCreatureCount(_slot: number): number {
    return 0;
  }
  /** The total power of opponent `slot`'s creatures: none in a goldfish game, the real board in a pod (Game). */
  opponentCreaturePower(_slot: number): number {
    return 0;
  }
  /** The cards in opponent `slot`'s hand that a discard can take: none counted in a goldfish game (its opponents do
   *  nothing with them), the real hand in a pod (Game). */
  /** The cards in opponent `slot`'s graveyard: none in a goldfish game, the real ones in a pod (Game). */
  cardsOfOpponentGraveyard(_slot: number): CardDef[] {
    return [];
  }
  cardsInOpponentHand(_slot: number): number {
    return 0;
  }
  /** Opponent `slot` sacrifices a creature (a pod only: Game). */
  opponentSacrificesCreature(_slot: number, _sourceName: string): void {}
  /** Opponent `slot` discards `count` cards (a pod only: Game). Returns the cards discarded. */
  opponentDiscards(
    _slot: number,
    _count: number,
    _sourceName: string,
  ): CardDef[] {
    return [];
  }
  /** Opponent `slot` reveals its hand and discards the card we choose among those `isAllowed` accepts (Thoughtseize,
   *  Duress, Grief). Returns it, or null when there is none. Game does it: a pod's real hand, or the interactive
   *  goldfish's held answers. */
  opponentDiscardsCardWeChoose(
    _slot: number,
    _isAllowed: (card: CardDef) => boolean,
    _sourceName: string,
  ): CardDef | null {
    return null;
  }
  /** Which card we take from a revealed hand: the most expensive (a pod's Game prefers an answer to our win). */
  cardToTakeFromOpponentHand(candidates: CardDef[]): CardDef {
    return firstMax(candidates, (card) => card.manaValue);
  }
  /** Who a spell that says "target player" mills (Thought Scour): 'us' or an opponent's slot. Default: ourselves. */
  chooseMillTarget(_sourceName: string): 'us' | number {
    return 'us';
  }
  /** Each opponent shuffles their hand and graveyard into their library and draws `count` cards (Timetwister). A
   *  goldfish opponent keeps a library count only: its graveyard (as far as the game tracks it) goes back into it
   *  and the hand it holds is redrawn. In a pod Game does it for the real players. */
  opponentsShuffleHandsAndGraveyardsAndDraw(count: number): void {
    for (let slot = 0; slot < this.opponentLibrarySizes.length; slot++) {
      if (!this.isOpponentAlive(slot)) continue;
      this.opponentLibrarySizes[slot] = Math.max(
        0,
        this.opponentLibrarySizes[slot] +
          this.opponentGraveyardSizes[slot] +
          this.goldfishOpponentHandSize() -
          count,
      );
      this.opponentGraveyardSizes[slot] = 0;
    }
  }
  /** Shuffles our hand and graveyard into our library (Timetwister). */
  shuffleHandAndGraveyardIntoLibrary(): void {
    for (const card of this.takeAllCards('hand')) this.putCard(card, 'library');
    this.asOneGraveyardEvent(() => {
      for (const card of this.graveyard.slice()) {
        this.takeCard(card, 'graveyard');
        this.putCard(card, 'library');
      }
    });
    this.shuffle();
  }
  /** The mode a modal card takes (Junji's death trigger: modal-death-triggers.ts). Default: the first. */
  chooseMode(_source: CardDef, modes: string[]): string {
    return modes[0];
  }
  /** Our creatures fought or became blocked: Neyith of the Dire Hunt, Stormsurge Kraken. */
  onOurCreaturesFightOrBecomeBlocked(
    creatures: Permanent[],
    isFight = false,
  ): void {
    if (this.mayHaveStaticEffects)
      fightOrBecomeBlockedTriggers(this, creatures, isFight);
  }
  /** Opponent `slot` exiles the top `count` cards of its library (a pod only: the Ulamogs). */
  podExileTopCards(_slot: number, _count: number): void {}
  /** How many cards opponent `slot`'s library has: a goldfish opponent's is a stand-in count. */
  opponentLibrarySize(slot: number): number {
    return this.opponentLibrarySizes[slot] ?? 0;
  }
  /** The other living players' libraries (a pod only; a goldfish opponent's library is not kept). */
  opponentLibraries(): OpponentLibrary[] {
    return [];
  }
  /** Takes this card from opponent `slot`'s library, to play it while it stays exiled (a pod only: Game). */
  takeFromOpponentsLibrary(
    _slot: number,
    _card: CardDef,
    _source: string,
  ): void {}
  /** The card Praetor's Grasp takes, or null for none: a card that works with us (opponentsCardThatWorksWithUs),
   *  else a combo piece of the most dangerous opponent that still has one in its library (Pontus 2026-12-20). */
  cardToTakeFromOpponentsLibrary(): { slot: number; card: CardDef } | null {
    const libraries = this.opponentLibraries();
    for (const library of libraries) {
      const card = this.opponentsCardThatWorksWithUs(library.cards);
      if (card) return { slot: library.slot, card };
    }
    const byThreat = libraries
      .slice()
      .sort((first, second) => second.threat - first.threat);
    for (const library of byThreat)
      for (const piece of library.comboPieces) {
        const card = library.cards.find((each) => each.name === piece);
        if (card) return { slot: library.slot, card };
      }
    return null;
  }
  /** A card in an opponent's library that works with us, for Praetor's Grasp to take (the deck's choice), or null. */
  opponentsCardThatWorksWithUs(_cards: readonly CardDef[]): CardDef | null {
    return null;
  }
  /** The greatest mana value among cards in exile: ours, and in a pod every player's (Ulamog, the Defiler). */
  greatestManaValueInExile(): number {
    return Math.max(0, ...this.exile.map((card) => card.manaValue));
  }
  /** Opponent `slot` manifests up to `count` cards from its hand (a pod only). Returns how many it did. */
  podManifestFromHand(_slot: number, count: number): number {
    return count;
  }
  /** Destroys the opponents' tapped creatures (a pod only). Returns how many were destroyed. */
  podDestroyTappedCreatures(): number {
    return 0;
  }
  /** Destroys every opponent's nonland permanent with at most this mana value (a pod only). Returns how many. */
  podDestroySmallPermanents(_maximumManaValue: number): number {
    return 0;
  }
  /** Each opponent may put a permanent card from its hand onto the battlefield (a pod only: Show and Tell). Returns how
   *  many did. A goldfish opponent has no hand. */
  podEachOpponentPutsPermanentFromHand(_sourceName: string): number {
    return 0;
  }
  /** Each opponent puts a creature card from its graveyard onto the battlefield (a pod only: Exhume). Returns how many.
   *  A goldfish opponent has no graveyard. */
  podEachOpponentReanimates(_sourceName: string): number {
    return 0;
  }
  /** Which card Rishkar's Expertise casts for free: by default the one we value most. */
  spellToCastForFree(choices: CardDef[]): CardDef {
    return firstMax(choices, (card) =>
      card.isInstantOrSorcery
        ? this.cardValue(card)
        : this.battlefieldValue(card),
    );
  }
  /** Neyith of the Dire Hunt: the creature whose power we double at combat for {2}{R/G}, or null for none. By default
   *  the attack-ready creature with the greatest power. */
  creatureToDoublePower(): Permanent | null {
    const attackers = this.creatures().filter((creature) =>
      this.canAttack(creature),
    );
    return attackers.length
      ? firstMax(attackers, (creature) => this.power(creature))
      : null;
  }
  /** The creature card a card returns from a graveyard (Junji), or null. Default: the one we want most on the
   *  battlefield. */
  creatureCardToReturn(
    _source: CardDef,
    targets: GraveyardCreatureCard[],
  ): GraveyardCreatureCard | null {
    return targets.length
      ? firstMax(targets, (target) => this.battlefieldValue(target.card))
      : null;
  }
  /** Vindictive Lich's targets, each mode on a different opponent. Default: the 5 life to the one closest to dead, the
   *  sacrifice to the one with the biggest board, the discard of two to the one with the most cards in hand (a goldfish
   *  game: the life only). */
  chooseVindictiveLichTargets(): VindictiveLichTargets {
    const loseLife = this.chooseTargetOpponent();
    const otherSlots = this.life
      .map((_life, slot) => slot)
      .filter((slot) => slot !== loseLife && this.isOpponentAlive(slot));
    const slotsWithCreatures = otherSlots.filter(
      (slot) => this.opponentCreaturePower(slot) > 0,
    );
    const sacrifice = slotsWithCreatures.length
      ? firstMax(slotsWithCreatures, (slot) => this.opponentCreaturePower(slot))
      : null;
    const discardSlots = otherSlots.filter(
      (slot) => slot !== sacrifice && this.cardsInOpponentHand(slot) > 0,
    );
    const discard = discardSlots.length
      ? firstMax(discardSlots, (slot) => this.cardsInOpponentHand(slot))
      : null;
    return { loseLife, sacrifice, discard };
  }
  /** Our creature we sacrifice to an edict ("each player sacrifices a creature": edicts.ts; nontoken only: Accursed
   *  Marauder), or null when we have none. Default: the one we want least on the battlefield, the edict's source too. */
  creatureToSacrificeToEdict(
    _source: Permanent | null,
    isNontokenOnly: boolean,
  ): Permanent | null {
    const creatures = this.creatures().filter(
      (creature) => !isNontokenOnly || !creature.token,
    );
    return creatures.length
      ? firstMin(creatures, (creature) => this.battlefieldValue(creature.card))
      : null;
  }
  /** D'Ghor Bloodletter's mode: all other creatures get -1/-1 (true) or each player sacrifices a creature. Default:
   *  the sacrifice (a goldfish opponent has no creatures to shrink). */
  shouldShrinkAllOtherCreatures(_source: Permanent): boolean {
    return false;
  }
  /** Haru-Onna's and Kiri-Onna's "you may return this creature to its owner's hand" when we cast a Spirit or Arcane
   *  spell. Default: it stays. */
  wantsToReturnToHand(_permanent: Permanent, _spellCast: CardDef): boolean {
    return false;
  }
  /** The card we return from our graveyard to hand (Deadly Brew), or null. Default: the one returnToHandValue likes
   *  most. */
  cardToReturnToHand(cards: CardDef[]): CardDef | null {
    return cards.length
      ? firstMax(cards, (card) => this.returnToHandValue(card))
      : null;
  }
  /** Sevinne's Reclamation: the permanent card of our graveyard that returns. Default: the one we most want on the
   *  battlefield. */
  permanentCardToReturn(cards: CardDef[]): CardDef {
    return firstMax(cards, (card) => this.battlefieldValue(card));
  }
  /** Snapcaster Mage: the instant or sorcery card of our graveyard that gains flashback until end of turn (the deck
   *  casts it with castWithGrantedFlashback). Default: the one returnToHandValue likes most; null for none. */
  cardToGiveFlashback(cards: CardDef[]): CardDef | null {
    return this.cardToReturnToHand(cards);
  }
  /** The cards of our graveyard that have flashback until end of turn (Snapcaster Mage; beginNextTurn clears it). */
  cardsWithGrantedFlashback: CardDef[] = [];
  /** A "you may draw a card, then discard a card" trigger (Windrider Wizard): do we take it? Default yes. */
  wantsToLootFor(_sourceName: string): boolean {
    return true;
  }
  /** How many times Griselbrand's "pay 7 life: draw seven" is activated now (the deck overrides it, e.g. to empty its
   *  library for Thassa's Oracle). Default: as many times as we survive and the library lasts. */
  timesToPayLifeForGriselbrand(): number {
    const timesLifeLasts = Math.floor(
      (this.myLife - 1) / GRISELBRAND_LIFE_COST,
    );
    const timesLibraryLasts = Math.floor(
      this.library.length / GRISELBRAND_CARDS_DRAWN,
    );
    return Math.max(0, Math.min(timesLifeLasts, timesLibraryLasts));
  }
  /** The black card we exile from our hand to evoke Grief (not the card itself). Default: the one we want least. */
  cardToExileToEvoke(candidates: CardDef[]): CardDef {
    return firstMin(candidates, (card) => this.discardValue(card));
  }
  /** Persist: a creature card that died with no -1/-1 counter comes back with one. */
  returnWithPersist(permanent: Permanent): void {
    if (
      permanent.token ||
      !permanent.card.keywords.has('persist') ||
      permanent.counters < 0 ||
      !this.graveyard.includes(permanent.card)
    )
      return;
    const returned = this.reanimate(permanent.card);
    this.addCounters(returned, -1);
  }
  /** Undying (printed, or given until end of turn: Haunted One): a creature that died with no +1/+1 counter on it
   *  comes back with one. */
  returnWithUndying(permanent: Permanent): void {
    if (
      permanent.token ||
      !this.hasOwnKeyword(permanent, 'undying') ||
      permanent.counters > 0 ||
      !this.graveyard.includes(permanent.card)
    )
      return;
    this.addCounters(this.reanimate(permanent.card), 1);
  }
  /** The permanent card a card lets us put from hand onto the battlefield (Kodama of the East Tree), or null. Default:
   *  the nonland card we want most on the battlefield, else a land. */
  permanentCardToPutFromHand(cards: CardDef[]): CardDef | null {
    const nonlandCards = cards.filter((card) => card.land === null);
    if (nonlandCards.length)
      return firstMax(nonlandCards, (card) => this.battlefieldValue(card));
    return cards[0] ?? null;
  }
  /** The creature a landfall trigger untaps (Retreat to Coralhelm, Elven Raft-Steerer), or null for none (Retreat
   *  then scries 1). Default: none. */
  creatureToUntapOnLandfall(_source: Permanent): Permanent | null {
    return null;
  }
  /** Casts a copy of a prepared creature's spell (prepared.ts). False when it can't. */
  castPreparedSpell(permanent: Permanent): boolean {
    return castPreparedSpell(this, permanent);
  }
  /** Casts a copy of a card without paying (spell-copies.ts). `source` names the card that casts it. */
  castCopyWithoutPaying(card: CardDef, source: string | null = null): void {
    castCopyWithoutPaying(this, card, source);
  }
  /** How many times opponent `slot` can sacrifice a nonland permanent or discard instead of losing life (Torment of
   *  Hailfire): a goldfish opponent none (a deck may set it); in a pod its hand and its permanents (Game). */
  cardsAndPermanentsOfOpponent(_slot: number): number {
    return 0;
  }
  /** A permanent of ours died: tell the other players, so their "whenever another creature dies" cards trigger (the
   *  table passes on creatures only). */
  podAnnounceDeath(_permanent: Permanent): void {}
  /** We sacrificed a permanent: tell the other players ("whenever a player sacrifices a permanent"). */
  podAnnounceSacrifice(_permanent: Permanent): void {}
  /** We discarded `count` cards: tell the other players ("whenever an opponent discards a card": Sangromancer). */
  podAnnounceDiscards(_count: number): void {}
  /** Opponent discarded `count` cards (a pod only). */
  onOpponentDiscards(count: number): void {
    opponentDiscardTriggers(this, count);
  }
  /** A creature of ours entered and a deck at the table watches that (a pod only: Selvala). */
  podAnnounceCreatureEnters(_permanent: Permanent): void {}
  /** A creature entered under another player's control, whose game is `controller` (a pod only). */
  onOtherPlayersCreatureEnters(entered: Permanent, controller: GameCore): void {
    otherPlayersCreatureEntersTriggers(this, entered, controller);
  }
  /** The greatest power among the other players' creatures: -Infinity with none (always in a goldfish game; a pod's
   *  Game reads the table). Selvala compares with it. */
  greatestPowerAmongOtherPlayersCreatures(): number {
    return -Infinity;
  }
  /** We searched our library (searchLibrary): tell the other players ("whenever an opponent searches their library"). */
  podAnnounceLibrarySearch(): void {}
  /** Opponent `searcherSlot` searched its library (a pod only): Ob Nixilis, Unshackled. */
  onOpponentSearchesLibrary(searcherSlot: number): void {
    opponentSearchTriggers(this, searcherSlot);
  }
  /** A creature of another player died (a pod only): Syr Konrad, Sangromancer, Massacre Wurm. ownerSlot: that
   *  player's opponent slot. A deck overrides it. */
  onOtherPlayersCreatureDies(permanent: Permanent, ownerSlot: number): void {
    triggersOnOtherPlayersCreatureDeath(this, permanent, ownerSlot);
  }
  /** Another player sacrificed a permanent (a pod only): Carmen, Mayhem Devil. */
  onOtherPlayerSacrifices(permanent: Permanent, ownerSlot: number): void {
    triggersOnOtherPlayersSacrifice(this, permanent, ownerSlot);
  }
  /** Creatures attack us (a pod, after the attacker's removal answers): "whenever a creature attacks you" (Thantis). */
  onAttackedBy(attackerCount: number): void {
    attackedByTriggers(this, attackerCount);
  }
  /** An opponent cast this spell: run our triggers for it (see opponent-cast-triggers.ts). A deck may add its own. */
  onOpponentCast(
    spell: CardDef,
    caster: GameCore<unknown>,
    casterSlot = 0,
  ): void {
    triggerOnOpponentCast(this, caster, spell);
    opponentCastTriggers(this, spell, caster, casterSlot);
  }
  /** A cycle of the goldfish opponents' turns: the interactive goldfish draws their answers (Game). */
  drawGoldfishOpponentsAnswers(): void {}
  /** We declared a win: do the others answer it (true = it was stopped)? */
  podAnswersWin(): boolean {
    return false;
  }
  /** Mana to leave untapped on our own turn for an instant-speed answer. */
  podReserve(): number {
    return 0;
  }
  /** A pod, after our second main phase: cast creatures as blockers if needed. */
  podDefence(): void {}
  /** After our combat: creatures that must attack and weren't sent attack now (a pod; goldfish games have none). */
  attackWithForcedCreatures(): void {}
  /** Pod combat for a group of our creatures: choose the opponent and the attackers, attack, deal the damage. */
  arenaCombat(
    _pool: Permanent[],
    _power?: (permanent: Permanent) => number,
    _toughness?: (permanent: Permanent) => number,
  ): void {}
  /** The steps of the kill the search found (Gale), for winAttempt(). */
  lastKillLine: string[] = [];
  /** The copy of the game the found kill line was played on, waiting to become the game when the win stands. */
  killLineCopy: this | null = null;
  /** The log's length when that copy was made (the copy's own lines come after it). */
  killLineLogLength = 0;
  /** Kill lines the search found that the real game could not play (a step could not be paid, or the end fell short). */
  killMisses = 0;
  /** Kill lines that only win on average and fell short with the real cards. */
  killChanceFails = 0;
  /** True while a found kill line is played (kill-line.ts): a deck may then choose the way its search chose. */
  isPlayingKillLine = false;
  /** While a kill line is played: which of the deck's tapping orders is tried (0 = the first). */
  killLineTappingOrder = 0;
  /** How many tapping orders a failed kill line is tried with (a deck reads killLineTappingOrder in avoidsSource
   *  and rankAdjust). */
  killLineTappingOrders(): number {
    return 1;
  }
  /** While a kill line is played: the cards it names. A discard (Frantic Search draws and discards) keeps them. */
  cardsTheKillLineNeeds = new Set<string>();
  /** Does this deck play its kill lines for real (playKillStep)? Otherwise the search's answer is the win. */
  playsKillLines(): boolean {
    return false;
  }
  /** Plays one step of a found kill line in this game. Returns null when done, or why it could not be done. */
  playKillStep(step: KillStep): string | null {
    return `the deck cannot play a "${step.kind}" step`;
  }
  /** Times we found a kill and didn't go for it (no counter backup, the deck's policy said wait). */
  podWaits = 0;
  /** Untapped mana sources. */
  openMana(): number {
    let count = 0;
    for (const permanent of this.battlefield)
      if (!permanent.tapped && this.manaSourceKind(permanent)) count++;
    return count;
  }

  /** Combat damage we'll take on the opponents' turns (applied at our next upkeep). */
  pendingCrackback = 0;
  /** We attacked relying on the fog blocker: it must be used (sacrificed) before our next turn. */
  fogUsed = false;
  onToGraveyard(_card: CardDef): void {}
  /** A land taken from the library enters the battlefield, and the library is shuffled (engine/game/land-search.ts).
   *  By default shuffled first, so landfall draws come from the shuffled library. */
  putSearchedLand(land: CardDef, tapped: boolean): void {
    this.shuffle();
    const permanent = new Permanent(land, land.land, tapped);
    permanent.sick = isLandCreature(land);
    this.putOntoBattlefield(permanent);
    this.onLandEnter(permanent, false);
  }
  /** Which land a search for any land card takes (Sylvan Scrying, Crop Rotation): by default the same as a search
   *  for a basic. Aesi overrides it (the land with the most landfall). */
  chooseAnyLandToFetch(candidates: CardDef[], toHand: boolean): CardDef {
    return this.chooseLandToFetch(candidates, toHand);
  }
  /** Which land a land-search spell takes from these (engine/game/land-search.ts; the card says which lands may be
   *  taken and whether they enter tapped). By default the one that makes the colours we are shortest of: for each of
   *  the deck's colours, the most pips of it one card in hand (or a commander not cast yet) needs, minus our lands
   *  that make it. With no card waiting for a colour, that is the colour we have the fewest lands for. */
  chooseLandToFetch(candidates: CardDef[], _toHand: boolean): CardDef {
    const shortfall = (colour: string) => this.colourShortfall(colour);
    const biggestShortfall = Math.max(...this.colors.map(shortfall));
    const shortColours = this.colors.filter(
      (colour) => shortfall(colour) === biggestShortfall,
    );
    return firstMax(
      candidates,
      (card) =>
        shortColours.filter((colour) => C.landMakes(card, colour)).length,
    );
  }
  /** How short we are of a colour: the most pips of it one card in hand (or a commander not cast yet) needs, minus our
   *  lands that make it. */
  colourShortfall(colour: string): number {
    const landsMaking = this.landsOnBattlefield().filter((permanent) =>
      C.landMakes(permanent.card, colour),
    ).length;
    const waitingCards = [...this.hand, ...this.command].filter(
      (card) => card.land === null,
    );
    const mostPipsOneCardNeeds = Math.max(
      0,
      ...waitingCards.map((card) => C.colouredPips(card.cost, colour)),
    );
    return mostPipsOneCardNeeds - landsMaking;
  }
  /** The colours of mana a spell that adds "mana in any combination of colours" makes (Manamorphose): by default
   *  the colours we are shortest of. */
  manaColoursToAdd(count: number): string[] {
    const ranked = sortDesc(this.colors.slice(), (colour) =>
      this.colourShortfall(colour),
    );
    return Array.from({ length: count }, (_, i) => ranked[i % ranked.length]);
  }
  /** Flux: the cards in hand we discard to draw as many again (by default none). */
  handCardsToDiscardAndRedraw(_spell: CardDef): CardDef[] {
    return [];
  }
  /** Mystic Sanctuary: the instant or sorcery in our graveyard we put on top of the library (default the one worth
   *  most), or null for none. */
  instantOrSorceryToPutOnTop(): CardDef | null {
    const spells = this.graveyard.filter((card) => card.isInstantOrSorcery);
    return spells.length
      ? firstMax(spells, (card) => this.cardValue(card))
      : null;
  }
  /** Valakut Awakening: the cards in hand we put on the bottom to draw as many again (by default none). */
  handCardsToRedraw(_spell: CardDef): CardDef[] {
    return [];
  }
  /** Ad Nauseam: do we reveal this next card (and lose life equal to its mana value)? By default while we stay
   *  above 10 life. */
  keepsRevealingForAdNauseam(card: CardDef): boolean {
    return this.myLife - card.manaValue > 10;
  }
  /** Lim-Dûl's Vault: how many times we pay 1 life to look at the next five instead (by default none). */
  limDulsVaultWindow(): number {
    return 0;
  }
  /** The order to put these cards on top of the library in, the first on top (by default the best first). */
  orderForTopOfLibrary(cards: CardDef[]): CardDef[] {
    return sortDesc(cards, (card) => this.cardValue(card));
  }
  /** The creature type we name for this card as it enters (Roaming Throne, Urza's Incubator), or null for none. */
  chosenCreatureType(_card: CardDef): string | null {
    return null;
  }
  /** Riot: does this creature take haste (true) or a +1/+1 counter? By default haste for one with power 4 or more. */
  riotTakesHaste(permanent: Permanent): boolean {
    return this.power(permanent) >= 4;
  }
  /** A revealed card that we may put on the bottom of the library (Lurking Predators): do we? By default a land once
   *  we have seven mana sources. */
  putsRevealedCardOnBottom(card: CardDef): boolean {
    return card.land !== null && this.manaSources() >= 7;
  }
  /** The colour we choose for this card as it enters (Caged Sun, Gauntlet of Power): by default our first colour. */
  chosenColour(_card: CardDef): string {
    return this.colors[0];
  }
  /** How much we want this card back from the graveyard to the hand (Eternal Witness). */
  returnToHandValue(card: CardDef): number {
    return this.cardValue(card);
  }
  /** Do we cast this free copy (Mizzix's Mastery: "you may cast the copy")? A deck says no to a copy that would hurt
   *  it (a Windfall that throws away the hand). */
  wantsToCastCopy(_card: CardDef): boolean {
    return true;
  }
  /** How much we want this card on the battlefield (a card a rule puts there from the graveyard: Carmen). */
  battlefieldValue(card: CardDef): number {
    return this.cardValue(card);
  }
  /** How much we want this creature back from the graveyard (reanimation spells). */
  reanimationValue(card: CardDef): number {
    return this.cardValue(card);
  }
  /** Effects of cards the engine doesn't know. */
  resolveOther(
    _card: CardDef,
    _fromGraveyard: boolean,
    _mode: string | null,
  ): void {}
  /** "Whenever you cast" triggers that resolve before the spell (e.g. Gale's recast). */
  castTriggers(
    _card: CardDef,
    _fromGraveyard: boolean,
    _trig: Record<string, unknown>,
  ): void {}
  /** Commander tax: {2} more for each earlier cast from the command zone. */
  commanderCost(card: CardDef, cost: Cost): Cost {
    const castCount = this.commandCasts.filter((x) => x === card.name).length;
    return castCount ? cost.withGeneric(cost.generic + 2 * castCount) : cost;
  }
  /** We cast a commander from the command zone (castPermanent has already added it to commandCasts). */
  onCommanderCast(_card: CardDef): void {}
  /** The commanders we cast from the command zone this game, one entry per cast (castPermanent adds them). */
  commandCasts: string[] = [];
  /** [how much we want to cast c, its cost], to decide if a tapped land costs us mana now. */
  landWant(card: CardDef): [number, Cost] {
    return [30, this.effectiveCost(card)];
  }
  landBias(_card: CardDef): number {
    return 0;
  }

  /** The game is won for the first time now (its first kill turn). Every place that finds a win comes here, so the
   *  cEDH measures see the moment (Game.onFirstWin). A deck that sets the kill turn itself calls this instead. */
  recordFirstWin(): void {
    if (this.unprotectedKillTurn !== null) return;
    this.unprotectedKillTurn = this.turnForResults();
    this.onFirstWin();
  }
  /** Hooks for the cEDH measures (Game, engine/game/cedh-measures.ts): the first win, the end of our turn before the
   *  opponents' end step window, a spell we cast. */
  onFirstWin(): void {}
  onOurTurnEnds(): void {}
  onSpellCast(_card: CardDef): void {}

  /** Per-game numbers a deck wants to report next to the win turn (see Deck.diagMetrics); read after play(). */
  diag(): Record<string, number | null> {
    return {};
  }

  // hooks for the log analyzer
  /** How the analyzer names a line that only wins with some probability. */
  chanceName = 'chain';
  syncFromLog(_board: LogBoardView): void {}
  /** What a token in an Archidekt log is (its name as the player typed it), or null to leave it out. */
  logToken(_name: string): CardDef | null {
    return null;
  }
  addManaToKillSearchState(_state: S, _n: number): void {}
  addLandToKillSearchState(_state: S): void {}
}
