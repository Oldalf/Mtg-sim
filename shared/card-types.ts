/** Card prints and what an update of the card data found, as plain types. */

export interface CardDataResult {
  action: 'update' | 'refresh';
  /** Cards of data/cards.json whose played fields (cost, type, text, ...) differ from the bulk data. An update
   *  only finds them; a refresh has written them. */
  changedCards: { name: string; changedFields: string[] }[];
  /** Cards of data/cards.json the bulk data has not (kept as they were). */
  notFound: string[];
}

/** A print as a decklist line names it, in Archidekt's form: "1x Sisay, Weatherlight Captain (sld) 2778". */
export interface CardPrintRef {
  /** Lower case. */
  set: string;
  collectorNumber: string;
}

export interface CardPrint extends CardPrintRef {
  scryfallId: string;
  setName: string;
  releasedAt: string;
}
