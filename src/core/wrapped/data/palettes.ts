// The ten palettes of the story and which language families lean to which. Data only: change values here.
// Every text colour (`ink`, `muted`, `accent`, `accent2`) is at least 4.5:1 on both `bg` and `surface` (tested).

export interface Palette {
  id: string;
  name: string;
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
}

export const PALETTES: Palette[] = [
  { id: 'deep-sea', name: 'Deep Sea', bg: '#06141f', surface: '#0d2436', ink: '#f2fbff', muted: '#9dbccc', accent: '#3ee6c1', accent2: '#66b3ff' },
  { id: 'ultraviolet', name: 'Ultraviolet', bg: '#140a24', surface: '#24133d', ink: '#faf5ff', muted: '#bda9d9', accent: '#c792ff', accent2: '#ff7ac8' },
  { id: 'ember', name: 'Ember', bg: '#1a0b07', surface: '#2c150e', ink: '#fff6f0', muted: '#d3ab9b', accent: '#ff8a4c', accent2: '#ffd166' },
  { id: 'moss', name: 'Moss', bg: '#08150d', surface: '#10251a', ink: '#f3fdf5', muted: '#9fc2a9', accent: '#9be564', accent2: '#4fe0a0' },
  { id: 'midnight', name: 'Midnight', bg: '#070a1a', surface: '#111735', ink: '#f4f6ff', muted: '#a3acd6', accent: '#8ea2ff', accent2: '#5fe1ff' },
  { id: 'sherbet', name: 'Sherbet', bg: '#1f0b17', surface: '#341527', ink: '#fff4f9', muted: '#d7a9c0', accent: '#ff85a8', accent2: '#ffc46b' },
  { id: 'citrus', name: 'Citrus', bg: '#13140a', surface: '#222413', ink: '#fdfee8', muted: '#bdc095', accent: '#e8f051', accent2: '#ffb03a' },
  { id: 'paper', name: 'Paper', bg: '#f7f1e3', surface: '#fffaf0', ink: '#1d1a14', muted: '#5c5547', accent: '#a3341f', accent2: '#1f5c8a' },
  { id: 'arctic', name: 'Arctic', bg: '#eaf4f8', surface: '#f8fcfe', ink: '#0b1f2a', muted: '#465d6a', accent: '#0a6275', accent2: '#5b3fb0' },
  { id: 'graphite', name: 'Graphite', bg: '#101113', surface: '#1c1e22', ink: '#f5f6f7', muted: '#a9adb5', accent: '#5cffb0', accent2: '#ff9f6e' },
];

export type LanguageFamily = 'web' | 'systems' | 'data' | 'jvm' | 'cloud' | 'scripting' | 'apple' | 'other';

export const FAMILY_OF: Record<string, LanguageFamily> = {
  JavaScript: 'web', TypeScript: 'web', HTML: 'web', CSS: 'web', SCSS: 'web', Vue: 'web', Svelte: 'web', Astro: 'web', MDX: 'web',
  C: 'systems', 'C++': 'systems', Rust: 'systems', Zig: 'systems', Assembly: 'systems', 'C#': 'systems',
  Python: 'data', R: 'data', Julia: 'data', 'Jupyter Notebook': 'data', MATLAB: 'data',
  Java: 'jvm', Kotlin: 'jvm', Scala: 'jvm', Groovy: 'jvm', Clojure: 'jvm',
  Go: 'cloud', Shell: 'cloud', Dockerfile: 'cloud', HCL: 'cloud', PowerShell: 'cloud', Nix: 'cloud',
  Ruby: 'scripting', PHP: 'scripting', Lua: 'scripting', Perl: 'scripting', Elixir: 'scripting',
  Swift: 'apple', 'Objective-C': 'apple', Dart: 'apple',
};

/** Palettes that suit each family; the seed picks one. Together they cover all ten. */
export const FAMILY_PALETTES: Record<LanguageFamily, string[]> = {
  web: ['ultraviolet', 'sherbet', 'midnight'],
  systems: ['ember', 'graphite', 'midnight'],
  data: ['deep-sea', 'citrus', 'arctic'],
  jvm: ['ember', 'paper', 'citrus'],
  cloud: ['deep-sea', 'arctic', 'graphite'],
  scripting: ['sherbet', 'paper', 'ultraviolet'],
  apple: ['arctic', 'sherbet', 'midnight'],
  other: ['moss', 'graphite', 'paper'],
};
