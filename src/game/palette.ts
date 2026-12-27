import { MonsterColorId } from './types';

export interface MonsterPalette {
  id: MonsterColorId;
  name: string;
  top: string;
  topLight: string;
  topDark: string;
  side: string;
  outline: string;
  blood: string;
  bloodDark: string;
  cheek: string;
  arm: string;
  grain: string;
}

export const MONSTER_PALETTES: Record<MonsterColorId, MonsterPalette> = {
  yellow: {
    id: 'yellow',
    name: 'Kuning',
    top: '#ffd447',
    topLight: '#ffe885',
    topDark: '#f2b71d',
    side: '#c98e0e',
    outline: '#6e4c06',
    blood: '#f7be1e',
    bloodDark: '#b88205',
    cheek: '#ff9673',
    arm: '#f4bc24',
    grain: 'rgba(155, 102, 0, 0.14)',
  },
  coral: {
    id: 'coral',
    name: 'Merah',
    top: '#f4675c',
    topLight: '#ff948b',
    topDark: '#df4a3f',
    side: '#a82f27',
    outline: '#5e1a15',
    blood: '#e64236',
    bloodDark: '#941e16',
    cheek: '#ffb2aa',
    arm: '#ea5549',
    grain: 'rgba(120, 26, 20, 0.15)',
  },
  sky: {
    id: 'sky',
    name: 'Biru',
    top: '#49b6f0',
    topLight: '#85d6ff',
    topDark: '#2e98d4',
    side: '#1c6d9c',
    outline: '#103e5c',
    blood: '#269ee0',
    bloodDark: '#13628f',
    cheek: '#ff9eb0',
    arm: '#39a8e6',
    grain: 'rgba(16, 72, 108, 0.14)',
  },
  mint: {
    id: 'mint',
    name: 'Toska',
    top: '#32c5ab',
    topLight: '#73e3cf',
    topDark: '#1fa68e',
    side: '#147564',
    outline: '#0d473d',
    blood: '#1ea890',
    bloodDark: '#0f6657',
    cheek: '#ff9cb1',
    arm: '#26b89e',
    grain: 'rgba(10, 78, 66, 0.16)',
  },
  emerald: {
    id: 'emerald',
    name: 'Hijau',
    top: '#4ecf78',
    topLight: '#8ae8a7',
    topDark: '#36b25e',
    side: '#217c3f',
    outline: '#124a24',
    blood: '#34b55f',
    bloodDark: '#1b7037',
    cheek: '#ff9fa6',
    arm: '#41c26b',
    grain: 'rgba(18, 92, 42, 0.14)',
  },
  orange: {
    id: 'orange',
    name: 'Oranye',
    top: '#fb9d46',
    topLight: '#ffc180',
    topDark: '#e68025',
    side: '#b05910',
    outline: '#633006',
    blood: '#eb7d1c',
    bloodDark: '#9e4d08',
    cheek: '#ff7d87',
    arm: '#f28e33',
    grain: 'rgba(130, 62, 6, 0.14)',
  },
  purple: {
    id: 'purple',
    name: 'Ungu',
    top: '#b17de8',
    topLight: '#d2b0f7',
    topDark: '#945ccf',
    side: '#6a3b9c',
    outline: '#3e205e',
    blood: '#9a5ce0',
    bloodDark: '#5e2c94',
    cheek: '#ff9fd0',
    arm: '#a26ede',
    grain: 'rgba(72, 34, 110, 0.14)',
  },
  pink: {
    id: 'pink',
    name: 'Pink',
    top: '#f46ca8',
    topLight: '#ff9dc9',
    topDark: '#dd4c8b',
    side: '#a32b60',
    outline: '#5e1435',
    blood: '#e6478d',
    bloodDark: '#911e51',
    cheek: '#ffd1e3',
    arm: '#ec5b9b',
    grain: 'rgba(120, 20, 68, 0.14)',
  },
  lime: {
    id: 'lime',
    name: 'Limau',
    top: '#9ed94c',
    topLight: '#c4f081',
    topDark: '#82be32',
    side: '#57871a',
    outline: '#314f0b',
    blood: '#7fc227',
    bloodDark: '#4a7a0e',
    cheek: '#ff9a9e',
    arm: '#90cf3e',
    grain: 'rgba(62, 102, 12, 0.14)',
  },
};

export const COLOR_ORDER: MonsterColorId[] = [
  'yellow',
  'coral',
  'sky',
  'mint',
  'emerald',
  'orange',
  'purple',
  'pink',
  'lime',
];
