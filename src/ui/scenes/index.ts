import type { LevelId } from '../../sim/levels';
import type { Label, Scene } from './svg';
import { garageScene } from './garage';
import { tankScene } from './tank';
import { crossingScene } from './crossing';
import { packerScene } from './packer';

export type { Scene } from './svg';

export const SCENES: Record<LevelId, (host: HTMLElement, label: Label, aria: string) => Scene> = {
  garage: garageScene,
  tank: tankScene,
  crossing: crossingScene,
  packer: packerScene,
};
