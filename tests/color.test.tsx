import { fireEvent, render, screen } from '@testing-library/preact';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../src';
import {
  colorToCSS,
  colorToHexInt,
  colorToString,
  convertColor,
  formatColorChannelValue,
  getColorChannelName,
  getColorChannelRange,
  getColorChannels,
  getColorChannelValue,
  getColorHueName,
  getColorName,
  normalizeHue,
  parseColor,
  tryParseColor,
  useColorArea,
  useColorChannelField,
  useColorField,
  useColorSlider,
  useColorSwatch,
  useColorWheel,
  withColorChannelValue,
  type AriaColorAreaProps,
  type AriaColorFieldProps,
  type AriaColorSliderProps,
  type AriaColorWheelProps,
  type ColorChannel,
  type ColorState,
  type ColorValue,
} from '../src/color/color';

const rect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  right: 100,
  bottom: 100,
  width: 100,
  height: 100,
  toJSON: () => ({}),
};

function ColorFixture() {
  const [value, setValue] = useState<ColorValue>({
    space: 'hsv',
    channels: { hue: 120, saturation: 50, brightness: 50 },
  });
  const state: ColorState = { value, setValue };
  const areaRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const area = useColorArea(
    {
      xChannel: 'saturation',
      yChannel: 'brightness',
      xChannelLabel: 'Saturation area',
      yChannelLabel: 'Brightness area',
    },
    state,
    areaRef,
  );
  const slider = useColorSlider({ channel: 'hue', label: 'Hue slider' }, state, sliderRef);
  const wheel = useColorWheel({ label: 'Hue wheel' }, state, wheelRef);
  const channel = useColorChannelField(
    { channel: 'brightness', label: 'Brightness' },
    state,
    inputRef,
  );
  const field = useColorField({ label: 'Hex color' }, state, inputRef);
  const swatch = useColorSwatch({ color: value, 'aria-label': 'Current color' });
  return (
    <>
      <div {...area.colorAreaProps} data-testid="area" ref={areaRef}>
        <div {...area.thumbProps} />
        <input {...area.xInputProps} />
        <input {...area.yInputProps} />
      </div>
      <span {...slider.labelProps}>Hue</span>
      <div {...slider.trackProps} data-testid="track" ref={sliderRef}>
        <div {...slider.thumbProps} />
        <input {...slider.inputProps} />
      </div>
      <div {...wheel.trackProps} data-testid="wheel" ref={wheelRef}>
        <div {...wheel.thumbProps} />
        <input {...wheel.inputProps} />
      </div>
      <label {...channel.labelProps}>Brightness</label>
      <input {...channel.inputProps} data-testid="brightness" ref={inputRef} />
      <label {...field.labelProps}>Hex color</label>
      <input {...field.inputProps} data-testid="hex" />
      <div {...swatch.colorSwatchProps} />
      <output data-testid="value">
        {Math.round(value.channels.hue ?? 0)}:{Math.round(value.channels.saturation ?? 0)}:
        {Math.round(value.channels.brightness ?? 0)}
      </output>
    </>
  );
}

function useColor(initial: ColorValue | string) {
  const [value, setValue] = useState<ColorValue>(() =>
    typeof initial === 'string' ? parseColor(initial) : initial,
  );
  return { value, setValue } satisfies ColorState;
}

function Area({
  initial = 'hsb(0, 50%, 50%)',
  ...props
}: Partial<AriaColorAreaProps> & { initial?: string }) {
  const state = useColor(initial);
  const ref = useRef<HTMLDivElement>(null);
  const area = useColorArea(
    { xChannel: 'saturation', yChannel: 'brightness', ...props },
    state,
    ref,
  );
  return (
    <>
      <div {...area.colorAreaProps} data-testid="area" ref={ref}>
        <div {...area.thumbProps} data-testid="thumb" />
        <input {...area.xInputProps} data-testid="x" />
        <input {...area.yInputProps} data-testid="y" />
      </div>
      <output data-testid="out">{colorToString(state.value, 'hsb')}</output>
      <output data-testid="dragging">{String(area.isDragging)}</output>
    </>
  );
}

function Slider({
  initial = 'hsl(0, 100%, 50%)',
  ...props
}: Partial<AriaColorSliderProps> & { initial?: string }) {
  const state = useColor(initial);
  const ref = useRef<HTMLDivElement>(null);
  const slider = useColorSlider({ channel: 'hue', ...props }, state, ref);
  return (
    <>
      <label {...slider.labelProps}>Label</label>
      <div {...slider.trackProps} data-testid="track" ref={ref}>
        <div {...slider.thumbProps} data-testid="thumb" />
        <input {...slider.inputProps} />
      </div>
      <output {...slider.outputProps} data-testid="out">
        {colorToString(state.value, 'css')}
      </output>
    </>
  );
}

function Wheel({
  initial = 'hsl(0, 100%, 50%)',
  ...props
}: Partial<AriaColorWheelProps> & { initial?: string }) {
  const state = useColor(initial);
  const ref = useRef<HTMLDivElement>(null);
  const wheel = useColorWheel(props, state, ref);
  return (
    <>
      <div {...wheel.trackProps} data-testid="wheel" ref={ref}>
        <div {...wheel.thumbProps} data-testid="thumb" />
        <input {...wheel.inputProps} />
      </div>
      <output data-testid="out">{getColorChannelValue(state.value, 'hue')}</output>
    </>
  );
}

function Field(props: Partial<AriaColorFieldProps> & { initial?: string }) {
  const state = useColor(props.initial ?? '#AABBCC');
  const field = useColorField({ label: 'Color', ...props }, state);
  return (
    <>
      <label {...field.labelProps}>Color</label>
      <input {...field.inputProps} />
      {field.isInvalid && <span {...field.errorMessageProps}>{props.errorMessage}</span>}
      <output data-testid="out">{colorToString(state.value, 'hexa')}</output>
    </>
  );
}

function ChannelField({
  channel,
  initial = 'rgb(10, 20, 30)',
  ...props
}: {
  channel: ColorChannel;
  initial?: string;
  isReadOnly?: boolean;
  label?: string;
}) {
  const state = useColor(initial);
  const field = useColorChannelField({ channel, ...props }, state);
  return (
    <>
      {props.label && <label {...field.labelProps}>{props.label}</label>}
      <input {...field.inputProps} />
      <output data-testid="out">{colorToString(state.value, 'rgba')}</output>
    </>
  );
}

function Swatch(props: Parameters<typeof useColorSwatch>[0]) {
  const { colorSwatchProps, color } = useColorSwatch(props);
  return (
    <>
      <div {...colorSwatchProps} />
      <output data-testid="space">{color.space}</output>
    </>
  );
}

function mockRect(element: HTMLElement) {
  element.getBoundingClientRect = () => rect;
}

describe('color primitives', () => {
  it('updates channels from sliders, fields, areas, and wheels', () => {
    render(<ColorFixture />);
    const area = screen.getByTestId('area');
    const track = screen.getByTestId('track');
    const wheel = screen.getByTestId('wheel');
    mockRect(area);
    mockRect(track);
    mockRect(wheel);

    fireEvent.pointerDown(area, { clientX: 25, clientY: 25, pointerId: 1 });
    expect(screen.getByTestId('value')).toHaveTextContent('120:25:75');
    fireEvent.pointerUp(area, { pointerId: 1 });

    fireEvent.pointerDown(track, { clientX: 50, clientY: 0, pointerId: 2 });
    expect(screen.getByTestId('value')).toHaveTextContent('180:25:75');
    fireEvent.pointerUp(track, { pointerId: 2 });

    fireEvent.pointerDown(wheel, { clientX: 100, clientY: 50, pointerId: 3 });
    expect(screen.getByTestId('value')).toHaveTextContent('90:25:75');
    fireEvent.pointerUp(wheel, { pointerId: 3 });

    const brightness = screen.getByTestId('brightness');
    fireEvent.keyDown(brightness, { key: 'PageDown' });
    expect(screen.getByTestId('value')).toHaveTextContent('90:25:65');
  });

  it('parses hex colors, reports invalid input, and exposes a labeled swatch', () => {
    render(<ColorFixture />);
    const input = screen.getByTestId('hex');
    fireEvent.input(input, { target: { value: 'invalid' } });
    fireEvent.blur(input);
    expect(input).toHaveAttribute('aria-invalid', 'true');

    fireEvent.input(input, { target: { value: '#ff000080' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).not.toHaveAttribute('aria-invalid');
    const swatch = screen.getByRole('img', { name: 'vibrant red, 50% transparent, Current color' });
    expect(swatch).toHaveStyle({ backgroundColor: 'rgba(255, 0, 0, 0.502)' });
    expect(swatch).toHaveAttribute('aria-roledescription', 'color swatch');
  });

  it('serializes RGB, HSL, and HSV colors to CSS', () => {
    expect(colorToCSS({ space: 'rgb', channels: { red: 1, green: 2, blue: 3 } })).toBe(
      'rgb(1 2 3 / 1)',
    );
    expect(colorToCSS({ space: 'hsl', channels: { hue: 20, saturation: 50, lightness: 40 } })).toBe(
      'hsl(20 50% 40% / 1)',
    );
    expect(
      colorToCSS({ space: 'hsv', channels: { hue: 0, saturation: 100, brightness: 100 } }),
    ).toBe('rgb(255 0 0 / 1)');
  });
});

describe('parseColor and color math', () => {
  it('parses short and long hex colors with and without alpha', () => {
    const short = parseColor('#abc');
    expect(short.channels).toEqual({ red: 170, green: 187, blue: 204 });
    expect(short.alpha).toBe(1);
    expect(colorToString(short, 'hex')).toBe('#AABBCC');
    expect(colorToString(short, 'rgb')).toBe('rgb(170, 187, 204)');
    expect(colorToString(short, 'rgba')).toBe('rgba(170, 187, 204, 1)');
    expect(colorToString(short, 'css')).toBe('rgba(170, 187, 204, 1)');

    const shortAlpha = parseColor('#abc9');
    expect(shortAlpha.alpha).toBe(0.6);
    expect(colorToString(shortAlpha, 'hex')).toBe('#AABBCC');
    expect(colorToString(shortAlpha, 'hexa')).toBe('#AABBCC99');
    expect(colorToString(shortAlpha)).toBe('rgba(170, 187, 204, 0.6)');

    const long = parseColor('#abcdef');
    expect(long.channels).toEqual({ red: 171, green: 205, blue: 239 });
    expect(colorToHexInt(long)).toBe(0xabcdef);
    expect(parseColor('#abcdef99').alpha).toBe(0.6);
    expect(parseColor('ABCDEF').channels.red).toBe(171);
  });

  it('throws or returns null on invalid values', () => {
    expect(() => parseColor('#ggg')).toThrow('Invalid color value: #ggg');
    expect(() => parseColor('rgb(a, b, c)')).toThrow('Invalid color value: rgb(a, b, c)');
    expect(() => parseColor('rgba(0, 0, 0, abc)')).toThrow();
    expect(() => parseColor('rgb(, , )')).toThrow();
    expect(() => parseColor('hsl(1, 2%)')).toThrow();
    expect(() => parseColor('rgb(1 2 3 / 4 / 5)')).toThrow();
    expect(tryParseColor('')).toBeNull();
    expect(tryParseColor('banana')).toBeNull();
    expect(tryParseColor('hsl(x, 1%, 1%)')).toBeNull();
  });

  it('parses functional rgb, hsl, and hsb syntax and clamps channels', () => {
    expect(parseColor('rgb(128, 128, 0)').channels).toEqual({ red: 128, green: 128, blue: 0 });
    expect(parseColor('rgba(128, 128, 0, 0.5)').alpha).toBe(0.5);
    const clamped = parseColor('rgba(300, -10, 0, 4)');
    expect(colorToString(clamped, 'rgba')).toBe('rgba(255, 0, 0, 1)');
    expect(parseColor('rgb(100% 0% 50% / 25%)')).toEqual({
      space: 'rgb',
      channels: { red: 255, green: 0, blue: 128 },
      alpha: 0.25,
    });

    const hsl = parseColor('hsl(120, 100%, 50%)');
    expect(hsl.space).toBe('hsl');
    expect(colorToString(hsl, 'hsl')).toBe('hsl(120, 100%, 50%)');
    expect(colorToString(hsl, 'hsla')).toBe('hsla(120, 100%, 50%, 1)');
    expect(colorToString(hsl, 'css')).toBe('hsla(120, 100%, 50%, 1)');
    expect(colorToString(parseColor('hsla(120, 100%, 50%, 0.5)'), 'hsla')).toBe(
      'hsla(120, 100%, 50%, 0.5)',
    );
    expect(colorToString(parseColor('hsla(-400, 120%, -4%, -1)'), 'hsla')).toBe(
      'hsla(320, 100%, 0%, 0)',
    );
    expect(colorToString(parseColor('hsl(360, 100%, 50%)'), 'hsl')).toBe('hsl(360, 100%, 50%)');
    expect(parseColor('hsl(90deg 50% 50%)').channels.hue).toBe(90);

    const hsb = parseColor('hsb(120, 100%, 50%)');
    expect(hsb.space).toBe('hsv');
    expect(colorToString(hsb, 'hsb')).toBe('hsb(120, 100%, 50%)');
    expect(colorToString(parseColor('hsba(120, 100%, 50%, 0.5)'), 'hsba')).toBe(
      'hsba(120, 100%, 50%, 0.5)',
    );
    expect(colorToString(parseColor('hsba(-400, 120%, -4%, -1)'), 'hsba')).toBe(
      'hsba(320, 100%, 0%, 0)',
    );
    expect(parseColor('hsv(10, 20%, 30%)').space).toBe('hsv');
    expect(colorToString(hsb, 'css')).toBe('hsla(120, 100%, 25%, 1)');
  });

  it('converts between color spaces like React Stately', () => {
    expect(colorToString(parseColor('hsl(0, 0%, 0%)'), 'rgb')).toBe('rgb(0, 0, 0)');
    expect(colorToString(parseColor('hsl(0, 1%, 0%)'), 'rgb')).toBe('rgb(0, 0, 0)');
    expect(colorToString(parseColor('hsl(0, 0%, 100%)'), 'rgb')).toBe('rgb(255, 255, 255)');
    expect(colorToString(parseColor('hsb(0, 0%, 100%)'), 'rgb')).toBe('rgb(255, 255, 255)');
    expect(colorToString(parseColor('rgb(0, 1, 0)'), 'hsl')).toBe('hsl(120, 100%, 0.2%)');
    expect(colorToString(parseColor('rgb(20, 40, 60)'), 'hsl')).toBe('hsl(210, 50%, 15.69%)');
    expect(colorToString(parseColor('rgb(0, 1, 0)'), 'hsb')).toBe('hsb(120, 100%, 0.39%)');
    expect(colorToString(parseColor('rgb(20, 40, 60)'), 'hsb')).toBe('hsb(210, 66.67%, 23.53%)');
    expect(colorToString(parseColor('rgb(200, 40, 60)'), 'hsb')).toBe('hsb(352.5, 80%, 78.43%)');
    expect(colorToString(parseColor('rgb(40, 60, 200)'), 'hsl')).toBe('hsl(232.5, 66.67%, 47.06%)');
    expect(colorToString(parseColor('hsl(0, 1%, 0%)'), 'hsb')).toBe('hsb(0, 0%, 0%)');
    expect(colorToString(parseColor('hsb(0, 1%, 0%)'), 'hsl')).toBe('hsl(0, 0%, 0%)');
    expect(colorToString(parseColor('hsb(0, 0%, 100%)'), 'hsl')).toBe('hsl(0, 0%, 100%)');
    expect(convertColor(parseColor('hsl(30, 50%, 50%)'), 'hsv').channels).toEqual({
      hue: 30,
      saturation: 66.67,
      brightness: 75,
    });
    const red = parseColor('#f00');
    expect(convertColor(red, 'rgb')).toBe(red);
  });

  it('reads and writes channels across color spaces', () => {
    const rgb = parseColor('#ff0000');
    expect(getColorChannelValue(rgb, 'hue')).toBe(0);
    expect(getColorChannelValue(rgb, 'lightness')).toBe(50);
    expect(getColorChannelValue(rgb, 'alpha')).toBe(1);
    const shifted = withColorChannelValue(rgb, 'hue', 120);
    expect(shifted.space).toBe('rgb');
    expect(colorToString(shifted, 'hex')).toBe('#00FF00');
    expect(withColorChannelValue(rgb, 'red', 999).channels.red).toBe(255);
    expect(withColorChannelValue(rgb, 'alpha', -1).alpha).toBe(0);
    expect(withColorChannelValue(rgb, 'red', Number.NaN)).toBe(rgb);
    const hsl = parseColor('hsl(10, 20%, 30%)');
    expect(withColorChannelValue(hsl, 'hue', 200).channels).toEqual({
      hue: 200,
      saturation: 20,
      lightness: 30,
    });
  });

  it('exposes channel metadata and formatted values', () => {
    expect(getColorChannels('rgb')).toEqual(['red', 'green', 'blue']);
    expect(getColorChannels('hsl')).toEqual(['hue', 'saturation', 'lightness']);
    expect(getColorChannels('hsv')).toEqual(['hue', 'saturation', 'brightness']);
    expect(getColorChannelRange('hue')).toEqual({
      minValue: 0,
      maxValue: 360,
      step: 1,
      pageSize: 15,
    });
    expect(getColorChannelRange('red').pageSize).toBe(17);
    expect(getColorChannelRange('alpha')).toMatchObject({ maxValue: 1, step: 0.01 });
    expect(getColorChannelRange('lightness').maxValue).toBe(100);
    expect(getColorChannelName('brightness')).toBe('Brightness');
    const color = parseColor('hsla(120, 50%, 25%, 0.4)');
    expect(formatColorChannelValue(color, 'hue')).toBe('120°');
    expect(formatColorChannelValue(color, 'saturation')).toBe('50%');
    expect(formatColorChannelValue(color, 'alpha')).toBe('40%');
    expect(formatColorChannelValue(parseColor('#ff0000'), 'red')).toBe('255');
    expect(normalizeHue(-30)).toBe(330);
    expect(normalizeHue(360)).toBe(360);
    expect(normalizeHue(720)).toBe(0);
  });

  it('describes colors with perceptual names', () => {
    expect(getColorName(parseColor('hsl(30, 0%, 22.5%)'))).toBe('dark gray');
    expect(getColorName(parseColor('hsl(30, 50%, 100%)'))).toBe('white');
    expect(getColorName(parseColor('hsl(30, 100%, 0%)'))).toBe('black');
    expect(getColorName(parseColor('#E78B8B'))).toBe('light red');
    expect(getColorName(parseColor('#E7E7B8'))).toBe('very light pale yellow');
    expect(getColorName(parseColor('hsl(30, 39%, 25%)'))).toBe('dark grayish brown');
    expect(getColorName(parseColor('hsl(30, 100%, 50%)'))).toBe('vibrant orange');
    expect(getColorName(parseColor('hsl(30, 100%, 80%)'))).toBe('light pale orange');
    expect(getColorName(parseColor('hsb(200, 60%, 62%)'))).toBe('grayish cyan blue');
    expect(getColorName(parseColor('hsb(0, 100%, 100%)'))).toBe('vibrant red');
    expect(getColorName(parseColor('hsba(0, 100%, 100%, 0.2)'))).toBe(
      'vibrant red, 80% transparent',
    );
    expect(getColorName(parseColor('#FFFF00'))).toBe('very light vibrant yellow');
    expect(getColorName(parseColor('#800080'))).toBe('dark vibrant magenta');
    expect(getColorName(parseColor('#808000'))).toBe('yellow green');
    expect(getColorName(parseColor('#000080'))).toBe('very dark vibrant blue');
    expect(getColorName(parseColor('#008080'))).toBe('dark grayish cyan');
    expect(getColorName(parseColor('#7fffd4'))).toBe('very light green cyan');
    expect(getColorName(parseColor('#d2691e'))).toBe('vibrant brown');
    expect(getColorName(parseColor('#ff7f50'))).toBe('light vibrant red orange');
    expect(getColorName(parseColor('#b8860b'))).toBe('brown yellow');
    expect(getColorName(parseColor('#a9a9a9'))).toBe('light gray');
    expect(getColorName(parseColor('#9932cc'))).toBe('dark vibrant purple magenta');
    expect(getColorHueName(parseColor('#00ff00'))).toBe('green');
    expect(getColorHueName(parseColor('#808080'))).toBe('gray');
  });
});

describe('useColorArea', () => {
  it('exposes a single labeled 2D slider tab stop', () => {
    render(<Area />);
    const x = screen.getByTestId('x');
    const y = screen.getByTestId('y');
    expect(screen.getByTestId('area')).toHaveAttribute('role', 'group');
    expect(screen.getByTestId('area')).not.toHaveAttribute('aria-label');
    expect(x).toHaveAttribute('aria-label', 'Color picker');
    expect(x).toHaveAttribute('aria-roledescription', '2D slider');
    expect(x).toHaveAttribute('aria-orientation', 'horizontal');
    expect(y).toHaveAttribute('aria-orientation', 'vertical');
    expect(x).not.toHaveAttribute('tabindex');
    expect(y).toHaveAttribute('tabindex', '-1');
    expect(y).toHaveAttribute('aria-hidden', 'true');
    expect(x).toHaveAttribute(
      'aria-valuetext',
      'Saturation: 50%, Brightness: 50%, Hue: 0°, dark grayish red',
    );
    expect(y.getAttribute('aria-valuetext')).toMatch(/^Brightness: 50%, Saturation: 50%/);
    expect(x).toHaveAttribute('min', '0');
    expect(x).toHaveAttribute('max', '100');
  });

  it('combines a provided aria-label and form names', () => {
    render(<Area aria-label="Fill" xName="sat" yName="bri" form="f" />);
    expect(screen.getByRole('group', { name: 'Fill, Color picker' })).toBeInTheDocument();
    expect(screen.getByTestId('x')).toHaveAttribute('aria-label', 'Fill, Color picker');
    expect(screen.getByTestId('x')).toHaveAttribute('name', 'sat');
    expect(screen.getByTestId('y')).toHaveAttribute('name', 'bri');
    expect(screen.getByTestId('y')).toHaveAttribute('form', 'f');
  });

  it('defers to aria-labelledby', () => {
    render(<Area aria-labelledby="ext" />);
    expect(screen.getByTestId('x')).not.toHaveAttribute('aria-label');
    expect(screen.getByTestId('x')).toHaveAttribute('aria-labelledby', 'ext');
  });

  it('moves x with Left/Right and y with Up/Down, including page steps', () => {
    render(<Area />);
    const x = screen.getByTestId('x');
    const y = screen.getByTestId('y');
    const out = screen.getByTestId('out');
    x.focus();
    fireEvent.keyDown(x, { key: 'ArrowRight' });
    expect(out).toHaveTextContent('hsb(0, 51%, 50%)');
    fireEvent.keyDown(x, { key: 'ArrowLeft', shiftKey: true });
    expect(out).toHaveTextContent('hsb(0, 41%, 50%)');
    fireEvent.keyDown(x, { key: 'ArrowUp' });
    expect(out).toHaveTextContent('hsb(0, 41%, 51%)');
    expect(y).toHaveFocus();
    expect(y).not.toHaveAttribute('tabindex');
    expect(x).toHaveAttribute('tabindex', '-1');
    // After keyboard changes, only the changed channel is described.
    expect(y).toHaveAttribute('aria-valuetext', 'Brightness: 51%, dark grayish red');
    fireEvent.keyDown(y, { key: 'ArrowDown', shiftKey: true });
    expect(out).toHaveTextContent('hsb(0, 41%, 41%)');
    fireEvent.keyDown(y, { key: 'PageUp' });
    expect(out).toHaveTextContent('hsb(0, 41%, 51%)');
    fireEvent.keyDown(y, { key: 'PageDown' });
    expect(out).toHaveTextContent('hsb(0, 41%, 41%)');
    fireEvent.keyDown(y, { key: 'End' });
    expect(out).toHaveTextContent('hsb(0, 51%, 41%)');
    expect(x).toHaveFocus();
    fireEvent.keyDown(x, { key: 'Home' });
    expect(out).toHaveTextContent('hsb(0, 41%, 41%)');
    fireEvent.keyDown(x, { key: 'Tab' });
    expect(out).toHaveTextContent('hsb(0, 41%, 41%)');
  });

  it('clamps at the channel bounds', () => {
    render(<Area initial="hsb(0, 100%, 0%)" />);
    const x = screen.getByTestId('x');
    fireEvent.keyDown(x, { key: 'ArrowRight' });
    fireEvent.keyDown(x, { key: 'ArrowDown' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 100%, 0%)');
  });

  it('flips the horizontal axis in RTL locales', () => {
    render(
      <I18nProvider locale="ar-AE">
        <Area />
      </I18nProvider>,
    );
    const x = screen.getByTestId('x');
    fireEvent.keyDown(x, { key: 'ArrowRight' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 49%, 50%)');
    fireEvent.keyDown(x, { key: 'Home' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 59%, 50%)');
    expect(screen.getByTestId('thumb').style.left).toBe('41%');
    const area = screen.getByTestId('area');
    mockRect(area);
    fireEvent.pointerDown(area, { clientX: 20, clientY: 10, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 80%, 90%)');
  });

  it('drags with the pointer, focuses the input, and ignores secondary buttons', () => {
    render(<Area />);
    const area = screen.getByTestId('area');
    mockRect(area);
    fireEvent.pointerDown(area, {
      clientX: 10,
      clientY: 10,
      pointerId: 1,
      button: 2,
      pointerType: 'mouse',
    });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 50%, 50%)');

    fireEvent.pointerDown(area, { clientX: 10, clientY: 20, pointerId: 1, pointerType: 'mouse' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 10%, 80%)');
    expect(screen.getByTestId('dragging')).toHaveTextContent('true');
    expect(screen.getByTestId('x')).toHaveFocus();
    fireEvent.pointerMove(area, { clientX: 150, clientY: -20, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 100%, 100%)');
    fireEvent.pointerMove(area, { clientX: 0, clientY: 0, pointerId: 7 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 100%, 100%)');
    fireEvent.pointerUp(area, { pointerId: 1 });
    expect(screen.getByTestId('dragging')).toHaveTextContent('false');
    fireEvent.pointerMove(area, { clientX: 0, clientY: 0, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 100%, 100%)');
    expect(screen.getByTestId('thumb')).toHaveStyle({ left: '100%', top: '0%' });
  });

  it('updates channels from native input changes and ignores disabled interaction', () => {
    const { unmount } = render(<Area />);
    fireEvent.input(screen.getByTestId('y'), { target: { value: '70' } });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 50%, 70%)');
    unmount();

    render(<Area isDisabled />);
    const area = screen.getByTestId('area');
    mockRect(area);
    expect(area).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('x')).toBeDisabled();
    fireEvent.pointerDown(area, { clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.keyDown(screen.getByTestId('x'), { key: 'ArrowRight' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsb(0, 50%, 50%)');
  });

  it('works on colors outside the channel space', () => {
    render(<Area initial="#ff0000" xChannel="red" yChannel="green" />);
    fireEvent.keyDown(screen.getByTestId('x'), { key: 'ArrowLeft', shiftKey: true });
    expect(screen.getByTestId('x')).toHaveAttribute('aria-valuetext', 'Red: 238, vibrant red');
  });
});

describe('useColorSlider', () => {
  it('labels the input with the channel and describes hue values', () => {
    render(<Slider />);
    const input = screen.getByRole('slider', { name: 'Hue' });
    expect(input).toHaveAttribute('aria-valuetext', '0°, red');
    expect(input).toHaveAttribute('aria-orientation', 'horizontal');
    expect(input).toHaveAttribute('max', '360');
    expect(screen.getByText('Label')).toHaveAttribute('for', input.id);
    expect(screen.getByTestId('out')).toHaveAttribute('for', input.id);
    expect(screen.getByTestId('out')).toHaveAttribute('aria-live', 'off');
  });

  it('uses unique label ids per slider instance', () => {
    render(
      <>
        <Slider />
        <Slider />
      </>,
    );
    const [first, second] = screen.getAllByText('Label');
    expect(first!.id).not.toBe(second!.id);
  });

  it('steps with arrows, pages, and Home/End', () => {
    render(<Slider />);
    const input = screen.getByRole('slider');
    const out = screen.getByTestId('out');
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(out).toHaveTextContent('hsla(1, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'ArrowUp', shiftKey: true });
    expect(out).toHaveTextContent('hsla(16, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(out).toHaveTextContent('hsla(14, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(out).toHaveTextContent('hsla(29, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'PageDown' });
    expect(out).toHaveTextContent('hsla(14, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'End' });
    expect(out).toHaveTextContent('hsla(360, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'Home' });
    expect(out).toHaveTextContent('hsla(0, 100%, 50%, 1)');
    fireEvent.keyDown(input, { key: 'a' });
    expect(out).toHaveTextContent('hsla(0, 100%, 50%, 1)');
  });

  it('describes non-hue channels with the color name and alpha as a percentage', () => {
    const { unmount } = render(<Slider channel="lightness" />);
    expect(screen.getByRole('slider', { name: 'Lightness' })).toHaveAttribute(
      'aria-valuetext',
      '50%, vibrant red',
    );
    unmount();
    render(<Slider channel="alpha" aria-label="Opacity" />);
    const alpha = screen.getByRole('slider', { name: 'Opacity' });
    expect(alpha).toHaveAttribute('aria-valuetext', '100%');
    expect(alpha).toHaveAttribute('step', '0.01');
    fireEvent.keyDown(alpha, { key: 'ArrowLeft' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsla(0, 100%, 50%, 0.99)');
  });

  it('converts colors from other spaces and keeps their space', () => {
    render(<Slider initial="#ff0000" channel="hue" />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' });
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' });
    fireEvent.input(screen.getByRole('slider'), { target: { value: '120' } });
    expect(screen.getByTestId('out')).toHaveTextContent('rgba(0, 255, 0, 1)');
  });

  it('maps pointer positions for vertical and RTL sliders', () => {
    const { unmount } = render(<Slider orientation="vertical" channel="saturation" />);
    const track = screen.getByTestId('track');
    mockRect(track);
    fireEvent.pointerDown(track, { clientX: 0, clientY: 25, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsla(0, 75%, 50%, 1)');
    expect(screen.getByRole('slider')).toHaveFocus();
    fireEvent.pointerMove(track, { clientX: 0, clientY: 75, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsla(0, 25%, 50%, 1)');
    fireEvent.pointerUp(track, { pointerId: 1 });
    expect(screen.getByTestId('thumb').style.bottom).toBe('25%');
    unmount();

    render(
      <I18nProvider locale="he-IL">
        <Slider channel="saturation" />
      </I18nProvider>,
    );
    const rtlTrack = screen.getByTestId('track');
    mockRect(rtlTrack);
    fireEvent.pointerDown(rtlTrack, { clientX: 20, clientY: 0, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('hsla(0, 80%, 50%, 1)');
    expect(screen.getByTestId('thumb').style.left).toBe('20%');
    fireEvent.pointerUp(rtlTrack, { pointerId: 1 });
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsla(0, 79%, 50%, 1)');
  });

  it('ignores pointer and keyboard input while disabled', () => {
    render(<Slider isDisabled name="hue" />);
    const track = screen.getByTestId('track');
    mockRect(track);
    fireEvent.pointerDown(track, { clientX: 50, clientY: 0, pointerId: 1 });
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(screen.getByTestId('out')).toHaveTextContent('hsla(0, 100%, 50%, 1)');
    expect(screen.getByRole('slider')).toBeDisabled();
    expect(screen.getByRole('slider')).toHaveAttribute('name', 'hue');
  });
});

describe('useColorWheel', () => {
  it('labels the hue input and describes the hue name', () => {
    render(<Wheel initial="hsl(120, 100%, 50%)" />);
    const input = screen.getByRole('slider', { name: 'Hue' });
    expect(input).toHaveAttribute('aria-valuetext', '120°, green');
    expect(screen.getByTestId('thumb').style.transform).toBe('rotate(120deg)');
  });

  it('wraps around when stepping with the keyboard', () => {
    render(<Wheel />);
    const input = screen.getByRole('slider');
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(screen.getByTestId('out')).toHaveTextContent('359');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(screen.getByTestId('out')).toHaveTextContent('0');
    fireEvent.keyDown(input, { key: 'PageDown' });
    expect(screen.getByTestId('out')).toHaveTextContent('345');
    fireEvent.keyDown(input, { key: 'ArrowRight', shiftKey: true });
    expect(screen.getByTestId('out')).toHaveTextContent('0');
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(screen.getByTestId('out')).toHaveTextContent('15');
    fireEvent.keyDown(input, { key: 'ArrowDown', shiftKey: true });
    expect(screen.getByTestId('out')).toHaveTextContent('0');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.input(input, { target: { value: '200' } });
    expect(screen.getByTestId('out')).toHaveTextContent('200');
  });

  it('computes hue from the pointer angle and honors the ring radius', () => {
    render(<Wheel innerRadius={30} outerRadius={50} />);
    const wheel = screen.getByTestId('wheel');
    mockRect(wheel);
    expect(wheel).toHaveStyle({ width: '100px', height: '100px' });
    // Center is ignored: it is inside the inner radius.
    fireEvent.pointerDown(wheel, { clientX: 50, clientY: 50, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('0');
    // Bottom of the ring.
    fireEvent.pointerDown(wheel, { clientX: 50, clientY: 90, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('180');
    expect(screen.getByRole('slider')).toHaveFocus();
    // Drag to the left side.
    fireEvent.pointerMove(wheel, { clientX: 10, clientY: 50, pointerId: 1 });
    expect(screen.getByTestId('out')).toHaveTextContent('270');
    fireEvent.pointerUp(wheel, { pointerId: 1 });
    const thumb = screen.getByTestId('thumb');
    expect(thumb.style.left).toBe('10px');
    expect(thumb.style.top).toBe('50px');
    // Outside the outer radius is ignored.
    fireEvent.pointerDown(wheel, { clientX: 100, clientY: 100, pointerId: 2 });
    expect(screen.getByTestId('out')).toHaveTextContent('270');
  });

  it('ignores input while disabled', () => {
    render(<Wheel isDisabled />);
    const wheel = screen.getByTestId('wheel');
    mockRect(wheel);
    fireEvent.pointerDown(wheel, { clientX: 100, clientY: 50, pointerId: 1 });
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(screen.getByTestId('out')).toHaveTextContent('0');
  });
});

describe('useColorField', () => {
  it('commits hex values with or without a hash and normalizes the display', () => {
    render(<Field />);
    const input = screen.getByRole('textbox', { name: 'Color' });
    expect(input).toHaveValue('#AABBCC');
    fireEvent.input(input, { target: { value: 'f00' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('#FF0000');
    expect(screen.getByTestId('out')).toHaveTextContent('#FF0000FF');
    fireEvent.input(input, { target: { value: 'rgb(0, 0, 255)' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('#0000FF');
  });

  it('marks invalid input and links the error message', () => {
    render(<Field errorMessage="Enter a color" />);
    const input = screen.getByRole('textbox');
    fireEvent.input(input, { target: { value: 'nope' } });
    fireEvent.blur(input);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a color');
    expect(screen.getByTestId('out')).toHaveTextContent('#AABBCCFF');
  });

  it('restores the committed value when cleared', () => {
    render(<Field />);
    const input = screen.getByRole('textbox');
    fireEvent.input(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('#AABBCC');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('steps the hex value with arrow keys and clamps', () => {
    render(<Field initial="#FFFFFE" />);
    const input = screen.getByRole('textbox');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveValue('#FFFFFF');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveValue('#FFFFFF');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveValue('#FFFFFD');
  });

  it('keeps alpha in the display and exposes form props', () => {
    render(<Field initial="#11223380" name="brand" form="f" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('#11223380');
    expect(input).toHaveAttribute('name', 'brand');
    expect(input).toHaveAttribute('form', 'f');
    expect(input).toHaveAttribute('autocomplete', 'off');
  });

  it('does not commit while read only', () => {
    render(<Field isReadOnly />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('readonly');
    fireEvent.input(input, { target: { value: '#000' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.blur(input);
    expect(screen.getByTestId('out')).toHaveTextContent('#AABBCCFF');
  });
});

describe('useColorChannelField', () => {
  it('defaults the label to the channel name and exposes spinbutton values', () => {
    render(<ChannelField channel="green" />);
    const input = screen.getByRole('spinbutton', { name: 'Green' });
    expect(input).toHaveAttribute('aria-valuenow', '20');
    expect(input).toHaveAttribute('aria-valuemax', '255');
    expect(input).toHaveAttribute('aria-valuetext', '20');
  });

  it('prefers a visible label', () => {
    render(<ChannelField channel="green" label="G" />);
    expect(screen.getByRole('spinbutton', { name: 'G' })).not.toHaveAttribute('aria-label');
  });

  it('steps and clamps with the keyboard', () => {
    render(<ChannelField channel="red" />);
    const input = screen.getByRole('spinbutton');
    const out = screen.getByTestId('out');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(out).toHaveTextContent('rgba(11, 20, 30, 1)');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(out).toHaveTextContent('rgba(27, 20, 30, 1)');
    fireEvent.keyDown(input, { key: 'PageDown' });
    expect(out).toHaveTextContent('rgba(10, 20, 30, 1)');
    fireEvent.keyDown(input, { key: 'End' });
    expect(out).toHaveTextContent('rgba(255, 20, 30, 1)');
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(out).toHaveTextContent('rgba(255, 20, 30, 1)');
    fireEvent.keyDown(input, { key: 'Home' });
    expect(out).toHaveTextContent('rgba(0, 20, 30, 1)');
    fireEvent.keyDown(input, { key: 'x' });
    expect(out).toHaveTextContent('rgba(0, 20, 30, 1)');
  });

  it('ignores cleared input and restores the value on blur', () => {
    render(<ChannelField channel="blue" />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    fireEvent.input(input, { target: { value: '' } });
    expect(screen.getByTestId('out')).toHaveTextContent('rgba(10, 20, 30, 1)');
    fireEvent.blur(input);
    expect(input.value).toBe('30');
    fireEvent.input(input, { target: { value: '99' } });
    expect(screen.getByTestId('out')).toHaveTextContent('rgba(10, 20, 99, 1)');
  });

  it('steps alpha without floating point noise and edits converted channels', () => {
    const { unmount } = render(<ChannelField channel="alpha" initial="rgba(0, 0, 0, 0.3)" />);
    const alpha = screen.getByRole('spinbutton', { name: 'Alpha' });
    expect(alpha).toHaveAttribute('aria-valuetext', '30%');
    fireEvent.keyDown(alpha, { key: 'ArrowUp' });
    expect(screen.getByTestId('out')).toHaveTextContent('rgba(0, 0, 0, 0.31)');
    unmount();
    render(<ChannelField channel="hue" initial="#ff0000" />);
    fireEvent.input(screen.getByRole('spinbutton', { name: 'Hue' }), {
      target: { value: '240' },
    });
    expect(screen.getByTestId('out')).toHaveTextContent('rgba(0, 0, 255, 1)');
  });

  it('does not edit while read only', () => {
    render(<ChannelField channel="red" isReadOnly />);
    const input = screen.getByRole('spinbutton');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.input(input, { target: { value: '200' } });
    expect(screen.getByTestId('out')).toHaveTextContent('rgba(10, 20, 30, 1)');
  });
});

describe('useColorSwatch', () => {
  it('names the swatch from the color', () => {
    render(<Swatch color="#ff0000" />);
    const swatch = screen.getByRole('img', { name: 'vibrant red' });
    expect(swatch).toHaveStyle({ backgroundColor: 'rgb(255, 0, 0)' });
    expect(swatch).toHaveAttribute('aria-roledescription', 'color swatch');
  });

  it('supports custom color names, aria-label, and aria-labelledby', () => {
    render(
      <>
        <span id="ext">Brand</span>
        <Swatch
          color="hsl(0, 100%, 50%)"
          colorName="Fire"
          aria-label="Primary"
          aria-labelledby="ext"
          id="sw"
        />
      </>,
    );
    const swatch = screen.getByRole('img');
    expect(swatch).toHaveAttribute('aria-label', 'Fire, Primary');
    expect(swatch).toHaveAttribute('aria-labelledby', 'sw ext');
    expect(screen.getByTestId('space')).toHaveTextContent('hsl');
  });

  it('describes missing, invalid, and fully transparent colors as transparent', () => {
    render(
      <>
        <Swatch />
        <Swatch color="nope" />
        <Swatch color="rgba(0, 0, 0, 0)" />
      </>,
    );
    expect(screen.getAllByRole('img', { name: 'transparent' })).toHaveLength(3);
  });
});
