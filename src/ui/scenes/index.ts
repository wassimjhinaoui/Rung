import type { LevelId } from '../../sim/levels';
import type { Label, Scene } from './svg';
import { garageScene } from './garage';
import { tankScene } from './tank';
import { crossingScene } from './crossing';
import { packerScene } from './packer';
import { carwashScene } from './carwash';
import { mixerScene } from './mixer';
import { starterScene } from './starter';
import { sumpScene } from './sump';
import { sorterScene } from './sorter';
import { compressorScene } from './compressor';

export type { Scene } from './svg';

export const SCENES: Record<LevelId, (host: HTMLElement, label: Label, aria: string) => Scene> = {
  garage: garageScene,
  tank: tankScene,
  crossing: crossingScene,
  packer: packerScene,
  carwash: carwashScene,
  mixer: mixerScene,
  starter: starterScene,
  sump: sumpScene,
  sorter: sorterScene,
  compressor: compressorScene,
};
