/** The pictures in a theme's `art/` folder and the card names in their file names. */
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface Picture {
  filePath: string;
  /** The card name as Scryfall can look it up, such as "thassas oracle" */
  cardName: string;
  /** 1 or 2 when the file name ends with _1 or _2 (a side of a two-sided card), otherwise null */
  side: 1 | 2 | null;
}

const PICTURE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

/** Reads the card name and side from a file name: "sink_into_stupor_2.png" is side 2 of "sink into stupor". */
export function readPictureName(filePath: string): Picture {
  const fileName = path.parse(filePath).name.toLowerCase();
  const sideEnding = fileName.match(/_([12])$/);
  return {
    filePath,
    cardName: fileName
      .replace(/_[12]$/, '')
      .replace(/_+/g, ' ')
      .trim(),
    side: sideEnding ? (Number(sideEnding[1]) as 1 | 2) : null,
  };
}

export function listPictures(artFolder: string): Picture[] {
  if (!fs.existsSync(artFolder)) throw new Error(`No folder ${artFolder}`);
  return fs
    .readdirSync(artFolder)
    .filter((file) =>
      PICTURE_EXTENSIONS.includes(path.extname(file).toLowerCase()),
    )
    .map((file) => readPictureName(path.join(artFolder, file)));
}
