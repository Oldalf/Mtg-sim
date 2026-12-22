/** Settings of the Griselbrand deck: the shared ones, with the window at the end of the opponents' turns on (Wizards
 *  of Thay and Valley Floodcaller give Polymorph and Show and Tell flash, so Griselbrand comes in there). */
import { Config } from '../../../engine/game/game-types';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';

export const GRISELBRAND_CONFIG: Config = {
  ...GALE_CONFIG,
  opponents_end_step: true,
};

export const GRISELBRAND_SETTING_DESCRIPTIONS: Record<string, string> = {
  ...GALE_SETTING_DESCRIPTIONS,
  opponents_end_step:
    "On: with Wizards of Thay or Valley Floodcaller out, Polymorph, Show and Tell and the reanimation spells are cast at the end of the opponents' turns.",
};
