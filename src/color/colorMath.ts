/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

export type ColorSpace = 'rgb' | 'hsl' | 'hsv';
export type ColorChannel =
  | 'red'
  | 'green'
  | 'blue'
  | 'hue'
  | 'saturation'
  | 'lightness'
  | 'brightness'
  | 'alpha';

/** Serialization formats understood by `colorToString`. `hsb` is an alias for the `hsv` space. */
export type ColorFormat = 'hex' | 'hexa' | 'rgb' | 'rgba' | 'hsl' | 'hsla' | 'hsb' | 'hsba' | 'css';

export interface ColorValue {
  space: ColorSpace;
  channels: Partial<Record<ColorChannel, number>>;
  alpha?: number;
}

export interface ColorChannelRange {
  minValue: number;
  maxValue: number;
  step: number;
  /** The amount PageUp/PageDown (and Shift+Arrow) moves the channel. */
  pageSize: number;
}

const SPACE_CHANNELS: Record<ColorSpace, [ColorChannel, ColorChannel, ColorChannel]> = {
  rgb: ['red', 'green', 'blue'],
  hsl: ['hue', 'saturation', 'lightness'],
  hsv: ['hue', 'saturation', 'brightness'],
};

const CHANNEL_NAMES: Record<ColorChannel, string> = {
  red: 'Red',
  green: 'Green',
  blue: 'Blue',
  hue: 'Hue',
  saturation: 'Saturation',
  lightness: 'Lightness',
  brightness: 'Brightness',
  alpha: 'Alpha',
};

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function toFixedNumber(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Snaps a value to the nearest step, avoiding floating point noise (e.g. 0.30000000000000004). */
export function snapToStep(value: number, range: ColorChannelRange) {
  const decimals = String(range.step).split('.')[1]?.length ?? 0;
  const snapped = Math.round((value - range.minValue) / range.step) * range.step + range.minValue;
  return clampNumber(toFixedNumber(snapped, decimals), range.minValue, range.maxValue);
}

/** Returns the hue normalized to 0–360 (360 itself is preserved, matching React Stately). */
export function normalizeHue(hue: number) {
  if (hue === 360) return hue;
  return ((hue % 360) + 360) % 360;
}

/** Returns the three color channels of a color space, in display order. */
export function getColorChannels(space: ColorSpace): [ColorChannel, ColorChannel, ColorChannel] {
  return [...SPACE_CHANNELS[space]];
}

/** Returns the value range, step, and page size for a color channel. */
export function getColorChannelRange(channel: ColorChannel): ColorChannelRange {
  if (channel === 'hue') return { minValue: 0, maxValue: 360, step: 1, pageSize: 15 };
  if (channel === 'red' || channel === 'green' || channel === 'blue') {
    return { minValue: 0, maxValue: 255, step: 1, pageSize: 17 };
  }
  if (channel === 'alpha') return { minValue: 0, maxValue: 1, step: 0.01, pageSize: 0.1 };
  return { minValue: 0, maxValue: 100, step: 1, pageSize: 10 };
}

/** Returns the English display name of a color channel, e.g. `Saturation`. */
export function getColorChannelName(channel: ColorChannel): string {
  return CHANNEL_NAMES[channel];
}

function rgbOf(color: ColorValue): [number, number, number] {
  const { channels } = color;
  if (color.space === 'rgb') return [channels.red ?? 0, channels.green ?? 0, channels.blue ?? 0];
  const hue = channels.hue ?? 0;
  const saturation = (channels.saturation ?? 0) / 100;
  if (color.space === 'hsl') {
    const lightness = (channels.lightness ?? 0) / 100;
    const a = saturation * Math.min(lightness, 1 - lightness);
    const fn = (n: number, k = (n + hue / 30) % 12) =>
      lightness - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return [Math.round(fn(0) * 255), Math.round(fn(8) * 255), Math.round(fn(4) * 255)];
  }
  const brightness = (channels.brightness ?? 0) / 100;
  const fn = (n: number, k = (n + hue / 60) % 6) =>
    brightness - saturation * brightness * Math.max(Math.min(k, 4 - k, 1), 0);
  return [Math.round(fn(5) * 255), Math.round(fn(3) * 255), Math.round(fn(1) * 255)];
}

function rgbHue(red: number, green: number, blue: number, max: number, chroma: number) {
  if (chroma === 0) return 0;
  let hue: number;
  if (max === red) hue = (green - blue) / chroma + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / chroma + 2;
  else hue = (red - green) / chroma + 4;
  return hue / 6;
}

/** Converts a color into another color space. Returns the same object when already in it. */
export function convertColor(color: ColorValue, space: ColorSpace): ColorValue {
  if (color.space === space) return color;
  const alpha = color.alpha ?? 1;
  if (space === 'rgb') {
    const [red, green, blue] = rgbOf(color);
    return { space, channels: { red, green, blue }, alpha };
  }

  // HSL <-> HSV keeps the hue unchanged rather than round-tripping through RGB.
  if (color.space === 'hsv' && space === 'hsl') {
    const saturation = (color.channels.saturation ?? 0) / 100;
    const brightness = (color.channels.brightness ?? 0) / 100;
    const lightness = brightness * (1 - saturation / 2);
    const hslSaturation =
      lightness === 0 || lightness === 1
        ? 0
        : (brightness - lightness) / Math.min(lightness, 1 - lightness);
    return {
      space,
      channels: {
        hue: toFixedNumber(color.channels.hue ?? 0, 2),
        saturation: toFixedNumber(hslSaturation * 100, 2),
        lightness: toFixedNumber(lightness * 100, 2),
      },
      alpha,
    };
  }
  if (color.space === 'hsl' && space === 'hsv') {
    const saturation = (color.channels.saturation ?? 0) / 100;
    const lightness = (color.channels.lightness ?? 0) / 100;
    const brightness = lightness + saturation * Math.min(lightness, 1 - lightness);
    const hsvSaturation = brightness === 0 ? 0 : 2 * (1 - lightness / brightness);
    return {
      space,
      channels: {
        hue: toFixedNumber(color.channels.hue ?? 0, 2),
        saturation: toFixedNumber(hsvSaturation * 100, 2),
        brightness: toFixedNumber(brightness * 100, 2),
      },
      alpha,
    };
  }

  const [r, g, b] = rgbOf(color).map((value) => value / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const hue = toFixedNumber(rgbHue(r, g, b, max, chroma) * 360, 2);
  if (space === 'hsv') {
    return {
      space,
      channels: {
        hue,
        saturation: toFixedNumber((max === 0 ? 0 : chroma / max) * 100, 2),
        brightness: toFixedNumber(max * 100, 2),
      },
      alpha,
    };
  }
  const lightness = (max + min) / 2;
  const saturation = chroma === 0 ? 0 : chroma / (lightness < 0.5 ? max + min : 2 - max - min);
  return {
    space,
    channels: {
      hue,
      saturation: toFixedNumber(saturation * 100, 2),
      lightness: toFixedNumber(lightness * 100, 2),
    },
    alpha,
  };
}

/** Returns the color space used to read or write a channel that a color may not contain. */
export function colorSpaceForChannel(color: ColorValue, channel: ColorChannel): ColorSpace {
  if (channel === 'alpha' || SPACE_CHANNELS[color.space].includes(channel)) return color.space;
  if (channel === 'red' || channel === 'green' || channel === 'blue') return 'rgb';
  if (channel === 'lightness') return 'hsl';
  return 'hsv';
}

/** Reads a channel value, converting the color when the channel is not part of its space. */
export function getColorChannelValue(color: ColorValue, channel: ColorChannel): number {
  if (channel === 'alpha') return color.alpha ?? 1;
  const converted = convertColor(color, colorSpaceForChannel(color, channel));
  return converted.channels[channel] ?? 0;
}

/**
 * Returns a copy of the color with one channel changed and clamped to its range. When the
 * channel is not part of the color's space, the result is converted back to the original space.
 */
export function withColorChannelValue(
  color: ColorValue,
  channel: ColorChannel,
  value: number,
): ColorValue {
  if (Number.isNaN(value)) return color;
  const range = getColorChannelRange(channel);
  const next = clampNumber(value, range.minValue, range.maxValue);
  if (channel === 'alpha') return { ...color, alpha: next };
  const space = colorSpaceForChannel(color, channel);
  const converted = convertColor(color, space);
  const updated: ColorValue = {
    ...converted,
    channels: { ...converted.channels, [channel]: next },
  };
  return space === color.space ? updated : convertColor(updated, color.space);
}

const HEX = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const FUNCTIONAL = /^(rgba?|hsla?|hsba?|hsva?)\((.*)\)$/i;

function parseHex(value: string): ColorValue | null {
  const match = HEX.exec(value);
  if (!match) return null;
  let hex = match[1]!;
  if (hex.length <= 4) hex = [...hex].map((character) => character + character).join('');
  const red = Number.parseInt(hex.slice(0, 2), 16);
  const green = Number.parseInt(hex.slice(2, 4), 16);
  const blue = Number.parseInt(hex.slice(4, 6), 16);
  const alpha = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return { space: 'rgb', channels: { red, green, blue }, alpha };
}

function parseComponent(part: string): number | null {
  const trimmed = part.trim().replace(/%$/, '');
  const number = Number(trimmed);
  if (trimmed === '' || !Number.isFinite(number)) return null;
  return number;
}

function parseAlpha(part: string | undefined): number | null {
  if (part == null) return 1;
  const trimmed = part.trim();
  const isPercent = trimmed.endsWith('%');
  const number = Number(isPercent ? trimmed.slice(0, -1) : trimmed);
  if (trimmed === '' || !Number.isFinite(number)) return null;
  return clampNumber(isPercent ? number / 100 : number, 0, 1);
}

function parseFunctional(value: string): ColorValue | null {
  const match = FUNCTIONAL.exec(value);
  if (!match) return null;
  const name = match[1]!.toLowerCase();
  // Accept both legacy comma syntax and modern space syntax with an optional `/ alpha`.
  const body = match[2]!.trim();
  let parts: string[];
  let alphaPart: string | undefined;
  if (body.includes(',')) {
    parts = body.split(',');
    if (parts.length === 4) alphaPart = parts.pop();
  } else {
    const [main, alpha, ...rest] = body.split('/');
    if (rest.length) return null;
    parts = main!.trim().split(/\s+/);
    alphaPart = alpha;
  }
  if (parts.length !== 3) return null;
  const alpha = parseAlpha(alphaPart);
  if (alpha == null) return null;

  if (name.startsWith('rgb')) {
    const values = parts.map((part) => {
      const number = parseComponent(part);
      return number != null && part.trim().endsWith('%') ? (number / 100) * 255 : number;
    });
    if (values.some((part) => part == null)) return null;
    const [red, green, blue] = values.map((part) =>
      Math.round(clampNumber(part!, 0, 255)),
    ) as number[];
    return { space: 'rgb', channels: { red, green, blue }, alpha };
  }

  const hue = parseComponent(parts[0]!.trim().replace(/deg$/i, ''));
  const saturation = parseComponent(parts[1]!);
  const third = parseComponent(parts[2]!);
  if (hue == null || saturation == null || third == null) return null;
  const hsl = name.startsWith('hsl');
  return {
    space: hsl ? 'hsl' : 'hsv',
    channels: {
      hue: normalizeHue(hue),
      saturation: clampNumber(saturation, 0, 100),
      [hsl ? 'lightness' : 'brightness']: clampNumber(third, 0, 100),
    },
    alpha,
  };
}

/** Parses a color string, returning `null` instead of throwing when it is invalid. */
export function tryParseColor(value: string): ColorValue | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return parseHex(trimmed) ?? parseFunctional(trimmed);
}

/**
 * Parses `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`, `hsl()`/`hsla()`, and
 * `hsb()`/`hsba()` strings. Throws when the value cannot be parsed, like React Stately.
 */
export function parseColor(value: string): ColorValue {
  const color = tryParseColor(value);
  if (!color) throw new Error(`Invalid color value: ${value}`);
  return color;
}

function hexPair(value: number) {
  return Math.round(value).toString(16).padStart(2, '0');
}

function percent(value: number | undefined) {
  return `${toFixedNumber(value ?? 0, 2)}%`;
}

/**
 * Serializes a color. `css` keeps the color's own space; other formats convert first.
 * Hex formats are uppercase, matching React Stately.
 */
export function colorToString(color: ColorValue, format: ColorFormat = 'css'): string {
  const alpha = color.alpha ?? 1;
  switch (format) {
    case 'hex':
    case 'hexa': {
      const [red, green, blue] = rgbOf(color);
      const suffix = format === 'hexa' ? hexPair(alpha * 255) : '';
      return `#${hexPair(red)}${hexPair(green)}${hexPair(blue)}${suffix}`.toUpperCase();
    }
    case 'rgb':
    case 'rgba': {
      const [red, green, blue] = rgbOf(color);
      return format === 'rgb'
        ? `rgb(${red}, ${green}, ${blue})`
        : `rgba(${red}, ${green}, ${blue}, ${alpha})`;
    }
    case 'hsl':
    case 'hsla': {
      const { channels } = convertColor(color, 'hsl');
      const body = `${channels.hue ?? 0}, ${percent(channels.saturation)}, ${percent(channels.lightness)}`;
      return format === 'hsl' ? `hsl(${body})` : `hsla(${body}, ${alpha})`;
    }
    case 'hsb':
    case 'hsba': {
      const { channels } = convertColor(color, 'hsv');
      const body = `${channels.hue ?? 0}, ${percent(channels.saturation)}, ${percent(channels.brightness)}`;
      return format === 'hsb' ? `hsb(${body})` : `hsba(${body}, ${alpha})`;
    }
    default:
      return colorToString(color, color.space === 'rgb' ? 'rgba' : 'hsla');
  }
}

/** Returns the RGB value packed into an integer (alpha excluded), e.g. `0xff0000` for red. */
export function colorToHexInt(color: ColorValue) {
  const [red, green, blue] = rgbOf(color);
  return (red << 16) | (green << 8) | blue;
}

/** Formats one channel for display, e.g. `120°`, `50%`, or `255`. */
export function formatColorChannelValue(
  color: ColorValue,
  channel: ColorChannel,
  locale = 'en-US',
): string {
  const value = getColorChannelValue(color, channel);
  if (channel === 'hue') {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'degree',
      unitDisplay: 'narrow',
    }).format(value);
  }
  if (channel === 'red' || channel === 'green' || channel === 'blue') {
    return new Intl.NumberFormat(locale).format(value);
  }
  return new Intl.NumberFormat(locale, { style: 'percent' }).format(
    channel === 'alpha' ? value : value / 100,
  );
}

// OKLCH-based color naming, adapted from React Stately.
const ORANGE_LIGHTNESS_THRESHOLD = 0.68;
const YELLOW_GREEN_LIGHTNESS_THRESHOLD = 0.85;
const MAX_DARK_LIGHTNESS = 0.55;
const GRAY_THRESHOLD = 0.001;
const OKLCH_HUES: Array<[number, string]> = [
  [0, 'pink'],
  [15, 'red'],
  [48, 'orange'],
  [94, 'yellow'],
  [135, 'green'],
  [175, 'cyan'],
  [264, 'blue'],
  [284, 'purple'],
  [320, 'magenta'],
  [349, 'pink'],
];

function linearize(value: number) {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  return abs <= 0.04045 ? value / 12.92 : sign * ((abs + 0.055) / 1.055) ** 2.4;
}

function multiply(m: number[], x: number, y: number, z: number): [number, number, number] {
  return [
    m[0]! * x + m[1]! * y + m[2]! * z,
    m[3]! * x + m[4]! * y + m[5]! * z,
    m[6]! * x + m[7]! * y + m[8]! * z,
  ];
}

function toOKLCH(color: ColorValue): [number, number, number] {
  const [red, green, blue] = rgbOf(color).map((value) => linearize(value / 255)) as [
    number,
    number,
    number,
  ];
  const [x, y, z] = multiply(
    [
      506752 / 1228815,
      87881 / 245763,
      12673 / 70218,
      87098 / 409605,
      175762 / 245763,
      12673 / 175545,
      7918 / 409605,
      87881 / 737289,
      1001167 / 1053270,
    ],
    red,
    green,
    blue,
  );
  const [lmsL, lmsM, lmsS] = multiply(
    [
      0.819022437996703, 0.3619062600528904, -0.1288737815209879, 0.0329836539323885,
      0.9292868615863434, 0.0361446663506424, 0.0481771893596242, 0.2642395317527308,
      0.6335478284694309,
    ],
    x,
    y,
    z,
  );
  const [l, a, b] = multiply(
    [
      0.210454268309314, 0.7936177747023054, -0.0040720430116193, 1.9779985324311684,
      -2.4285922420485799, 0.450593709617411, 0.0259040424655478, 0.7827717124575296,
      -0.8086757549230774,
    ],
    Math.cbrt(lmsL),
    Math.cbrt(lmsM),
    Math.cbrt(lmsS),
  );
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return [l, Math.sqrt(a ** 2 + b ** 2), hue >= 0 ? hue : hue + 360];
}

function oklchHueName(l: number, c: number, h: number): [string, number] {
  if (c < GRAY_THRESHOLD) return ['gray', l];
  for (let index = 0; index < OKLCH_HUES.length; index++) {
    const [hue, name] = OKLCH_HUES[index]!;
    const [nextHue, nextName] = OKLCH_HUES[index + 1] ?? [360, 'pink'];
    if (h >= hue && h < nextHue) {
      let hueName = name;
      if (hueName === 'orange') {
        if (l < ORANGE_LIGHTNESS_THRESHOLD) hueName = 'brown';
        else l = l - ORANGE_LIGHTNESS_THRESHOLD + MAX_DARK_LIGHTNESS;
      }
      if (h > hue + (nextHue - hue) / 2 && hueName !== nextName) {
        hueName = `${hueName} ${nextName}`;
      } else if (hueName === 'yellow' && l < YELLOW_GREEN_LIGHTNESS_THRESHOLD) {
        hueName = 'yellow green';
      }
      return [hueName, l];
    }
  }
  /* c8 ignore next */
  return ['gray', l];
}

/** Returns an English description of the hue, e.g. `green` or `cyan blue`. */
export function getColorHueName(color: ColorValue): string {
  const [l, c, h] = toOKLCH(color);
  return oklchHueName(l, c, h)[0];
}

/**
 * Returns an English, human-readable color description such as `dark vibrant blue` or
 * `red, 50% transparent`, using the same perceptual (OKLCH) buckets as React Stately.
 */
export function getColorName(color: ColorValue, locale = 'en-US'): string {
  const [rawL, c, h] = toOKLCH(color);
  if (rawL > 0.999) return 'white';
  if (rawL < 0.001) return 'black';
  const [hue, l] = oklchHueName(rawL, c, h);
  let chroma = '';
  if (c <= 0.1 && c >= GRAY_THRESHOLD) chroma = l >= 0.7 ? 'pale' : 'grayish';
  else if (c >= 0.15) chroma = 'vibrant';
  let lightness = '';
  if (l < 0.3) lightness = 'very dark';
  else if (l < MAX_DARK_LIGHTNESS) lightness = 'dark';
  else if (l >= 0.85) lightness = 'very light';
  else if (l >= 0.7) lightness = 'light';
  const name = `${lightness} ${chroma} ${hue}`.replace(/\s+/g, ' ').trim();
  const alpha = color.alpha ?? 1;
  if (alpha < 1) {
    const transparent = new Intl.NumberFormat(locale, { style: 'percent' }).format(1 - alpha);
    return `${name}, ${transparent} transparent`;
  }
  return name;
}
