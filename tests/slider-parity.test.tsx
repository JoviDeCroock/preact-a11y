import { fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { Slider } from '../src/components/Slider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import {
  snapValueToStep,
  useSlider,
  type AriaSliderProps,
  type SliderState,
} from '../src/slider/useSlider';
import { useSliderThumb } from '../src/slider/useSliderThumb';

function mockRect(element: Element, rect: Partial<DOMRect> = {}) {
  const value = { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, ...rect };
  element.getBoundingClientRect = () => value as DOMRect;
}

function track(container: Element) {
  const element = container.querySelector<HTMLElement>('[data-slider-track]')!;
  mockRect(element);
  return element;
}

function thumbOf(input: HTMLElement) {
  return input.closest<HTMLElement>('[data-slider-thumb]')!;
}

describe('snapValueToStep', () => {
  it('snaps relative to the minimum and clamps to the bounds', () => {
    expect(snapValueToStep(23, 0, 100, 5)).toBe(25);
    expect(snapValueToStep(22, 0, 100, 5)).toBe(20);
    expect(snapValueToStep(10, 3, 100, 5)).toBe(8);
    expect(snapValueToStep(-5, 0, 100, 5)).toBe(0);
    expect(snapValueToStep(99, 0, 98, 5)).toBe(95);
    expect(snapValueToStep(0.30000000000000004, 0, 1, 0.1)).toBe(0.3);
    expect(snapValueToStep(7, undefined, undefined, 2)).toBe(8);
  });
});

describe('Slider labelling and ARIA', () => {
  it('labels the group and thumb without a native label association on the group', async () => {
    const user = userEvent.setup();
    render(<Slider defaultValue={30} label="Volume" />);
    const group = screen.getByRole('group', { name: 'Volume' });
    const slider = screen.getByRole('slider', { name: 'Volume' });
    const label = screen.getByText('Volume', { selector: 'label' });
    expect(label).not.toHaveAttribute('for');
    expect(slider.getAttribute('aria-labelledby')).toBe(label.id);
    expect(group).toHaveAttribute('aria-labelledby', label.id);

    await user.click(label);
    expect(slider).toHaveFocus();
  });

  it('names thumbs from the group aria-label when there is no visible label', () => {
    render(<Slider aria-label="Opacity" defaultValue={10} />);
    const group = screen.getByRole('group', { name: 'Opacity' });
    expect(screen.getByRole('slider', { name: 'Opacity' })).toHaveAttribute(
      'aria-labelledby',
      group.id,
    );
  });

  it('combines range thumb names with the slider label and supports full thumb names', () => {
    const { unmount } = render(<Slider defaultValue={[20, 50, 80]} label="Price" />);
    expect(screen.getByRole('slider', { name: 'Minimum Price' })).toHaveValue('20');
    expect(screen.getByRole('slider', { name: 'Value 2 Price' })).toHaveValue('50');
    expect(screen.getByRole('slider', { name: 'Maximum Price' })).toHaveValue('80');
    unmount();

    render(<Slider defaultValue={[20, 80]} label="Price" thumbLabels={['From', 'To']} />);
    expect(screen.getByRole('slider', { name: 'From' })).not.toHaveAttribute('aria-labelledby');
    expect(screen.getByRole('slider', { name: 'To' })).toBeInTheDocument();
  });

  it('exposes orientation, bounds between thumbs, and formatted value text', () => {
    render(
      <Slider
        defaultValue={[0.2, 0.6]}
        formatOptions={{ style: 'percent' }}
        label="Range"
        maxValue={1}
        orientation="vertical"
        step={0.1}
      />,
    );
    const [low, high] = screen.getAllByRole('slider');
    expect(low).toHaveAttribute('aria-orientation', 'vertical');
    expect(low).toHaveAttribute('aria-valuetext', '20%');
    expect(low).toHaveAttribute('min', '0');
    expect(low).toHaveAttribute('max', '0.6');
    expect(high).toHaveAttribute('min', '0.2');
    expect(high).toHaveAttribute('max', '1');
    expect(screen.getByRole('group')).toHaveAttribute('data-orientation', 'vertical');
  });

  it('links the output to every thumb and formats ranges and lists', () => {
    const { container, unmount } = render(<Slider defaultValue={[20, 80]} label="Price" />);
    const output = container.querySelector('output')!;
    const ids = screen.getAllByRole('slider').map((input) => input.id);
    expect(output).toHaveAttribute('for', ids.join(' '));
    expect(output).toHaveAttribute('aria-live', 'off');
    expect(output).toHaveTextContent(/^20\s*–\s*80$/);
    unmount();

    const three = render(<Slider defaultValue={[10, 20, 30]} label="Stops" />);
    expect(three.container.querySelector('output')).toHaveTextContent('10, 20, 30');
  });

  it('marks thumbs required and invalid, and describes them with help text', () => {
    render(
      <Slider
        defaultValue={40}
        description="Pick a level"
        errorMessage="Too loud"
        isInvalid
        isRequired
        label="Volume"
      />,
    );
    const group = screen.getByRole('group', { name: 'Volume' });
    const slider = screen.getByRole('slider', { name: 'Volume' });
    expect(slider).toHaveAttribute('aria-required', 'true');
    expect(slider).toHaveAttribute('aria-invalid', 'true');
    expect(slider).toHaveAccessibleDescription('Pick a level Too loud');
    expect(group).not.toHaveAttribute('aria-invalid');
    expect(group).not.toHaveAttribute('aria-required');
    expect(group).toHaveAttribute('data-invalid', 'true');
  });

  it('passes aria-describedby and aria-details from the slider to its thumbs', () => {
    render(
      <>
        <p id="hint">Hint</p>
        <Slider aria-describedby="hint" aria-details="hint" defaultValue={1} label="Level" />
      </>,
    );
    const slider = screen.getByRole('slider', { name: 'Level' });
    expect(slider).toHaveAttribute('aria-describedby', 'hint');
    expect(slider).toHaveAttribute('aria-details', 'hint');
  });
});

describe('Slider values', () => {
  it('snaps default values to the step and clamps them to the range', () => {
    render(<Slider defaultValue={[-10, 25, 140]} label="Stops" step={5} />);
    expect(screen.getAllByRole('slider').map((input) => (input as HTMLInputElement).value)).toEqual(
      ['0', '25', '100'],
    );
  });

  it('snaps relative to minValue', () => {
    render(<Slider defaultValue={10} label="Offset" minValue={3} step={5} />);
    expect(screen.getByRole('slider')).toHaveValue('8');
  });

  it('reports a number for single thumbs and an array for ranges', async () => {
    const single = vi.fn();
    const range = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Slider defaultValue={1} label="Single" onChange={single} />
        <Slider defaultValue={[1, 5]} label="Range" onChange={range} />
      </>,
    );
    screen.getByRole('slider', { name: 'Single' }).focus();
    await user.keyboard('{ArrowRight}');
    screen.getByRole('slider', { name: 'Minimum Range' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(single).toHaveBeenLastCalledWith(2);
    expect(range).toHaveBeenLastCalledWith([2, 5]);
  });

  it('keeps controlled values until the parent updates them', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState(10);
      return (
        <>
          <Slider label="Fixed" onChange={onChange} value={50} />
          <Slider label="Live" onChange={(next) => setValue(next as number)} value={value} />
        </>
      );
    }
    render(<Controlled />);
    const fixed = screen.getByRole('slider', { name: 'Fixed' });
    fixed.focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(51);
    expect(fixed).toHaveValue('50');

    const live = screen.getByRole('slider', { name: 'Live' });
    live.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(live).toHaveValue('12');
  });

  it('avoids floating point drift with decimal steps', async () => {
    const user = userEvent.setup();
    render(<Slider defaultValue={0.1} label="Gain" maxValue={1} step={0.1} />);
    const slider = screen.getByRole('slider');
    slider.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(slider).toHaveValue('0.3');
  });

  it('applies native range input changes and fires change end', () => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    render(
      <Slider defaultValue={10} label="Native" onChange={onChange} onChangeEnd={onChangeEnd} />,
    );
    const slider = screen.getByRole('slider');
    fireEvent.input(slider, { target: { value: '33' } });
    expect(onChange).toHaveBeenLastCalledWith(33);
    expect(onChangeEnd).not.toHaveBeenCalled();
    fireEvent.change(slider, { target: { value: '34' } });
    expect(onChangeEnd).toHaveBeenLastCalledWith(34);
  });
});

describe('Slider keyboard', () => {
  it('steps with arrows and fires change end for every key, even at the bounds', async () => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const user = userEvent.setup();
    render(<Slider defaultValue={0} label="Level" onChange={onChange} onChangeEnd={onChangeEnd} />);
    await user.tab();
    await user.keyboard('{ArrowLeft}');
    expect(onChange).not.toHaveBeenCalled();
    expect(onChangeEnd).toHaveBeenCalledWith(0);

    await user.keyboard('{ArrowRight}{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith(2);
    await user.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith(1);
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChangeEnd).toHaveBeenCalledTimes(4);
    expect(onChangeEnd).toHaveBeenLastCalledWith(1);
  });

  it('increments with ArrowRight and ArrowUp on vertical sliders', async () => {
    const user = userEvent.setup();
    render(<Slider defaultValue={10} label="Level" orientation="vertical" />);
    const slider = screen.getByRole('slider');
    slider.focus();
    await user.keyboard('{ArrowRight}{ArrowUp}');
    expect(slider).toHaveValue('12');
    await user.keyboard('{ArrowLeft}');
    expect(slider).toHaveValue('11');
  });

  it('pages by a tenth of the range snapped to the step', async () => {
    const user = userEvent.setup();
    render(<Slider defaultValue={30} label="Paged" step={3} />);
    const slider = screen.getByRole('slider');
    slider.focus();
    await user.keyboard('{PageUp}');
    expect(slider).toHaveValue('39');
    await user.keyboard('{PageDown}{PageDown}');
    expect(slider).toHaveValue('21');
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(slider).toHaveValue('30');
  });

  it('moves to the thumb bounds with Home and End', async () => {
    const user = userEvent.setup();
    render(<Slider defaultValue={[20, 60]} label="Window" />);
    const [low, high] = screen.getAllByRole('slider');
    high!.focus();
    await user.keyboard('{Home}');
    expect(high).toHaveValue('20');
    await user.keyboard('{End}');
    expect(high).toHaveValue('100');
    low!.focus();
    await user.keyboard('{End}');
    expect(low).toHaveValue('100');
  });

  it('flips horizontal arrows and thumb position in RTL', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="he-IL">
        <Slider defaultValue={30} label="Level" />
      </I18nProvider>,
    );
    const slider = screen.getByRole('slider');
    expect(thumbOf(slider).style.left).toBe('70%');
    slider.focus();
    await user.keyboard('{ArrowLeft}');
    expect(slider).toHaveValue('31');
    await user.keyboard('{ArrowUp}');
    expect(slider).toHaveValue('32');
  });

  it('ignores keys and pointer presses while disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <Slider defaultValue={30} isDisabled label="Locked" onChange={onChange} />,
    );
    const slider = screen.getByRole('slider');
    expect(slider).toBeDisabled();
    expect(screen.getByRole('group')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('group')).toHaveAttribute('data-disabled', 'true');
    expect(thumbOf(slider)).toHaveAttribute('data-disabled', 'true');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.pointerDown(track(container), { clientX: 80, pointerId: 1 });
    await user.click(screen.getByText('Locked'));
    expect(onChange).not.toHaveBeenCalled();
    expect(slider).toHaveValue('30');
  });
});

describe('Slider track pointer interactions', () => {
  it('moves the closest thumb on press and focuses it', () => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const { container } = render(
      <Slider
        defaultValue={[10, 80]}
        label="Range"
        onChange={onChange}
        onChangeEnd={onChangeEnd}
      />,
    );
    const element = track(container);
    fireEvent.pointerDown(element, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(element, { clientX: 20, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith([20, 80]);
    expect(onChangeEnd).toHaveBeenLastCalledWith([20, 80]);
    expect(screen.getByRole('slider', { name: 'Minimum Range' })).toHaveFocus();

    fireEvent.pointerDown(element, { clientX: 90, pointerId: 2 });
    fireEvent.pointerUp(element, { clientX: 90, pointerId: 2 });
    expect(onChangeEnd).toHaveBeenLastCalledWith([20, 90]);
    expect(screen.getByRole('slider', { name: 'Maximum Range' })).toHaveFocus();
  });

  it('drags the pressed thumb along the track and ends the change on release', () => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const { container } = render(
      <Slider
        defaultValue={[10, 80]}
        label="Range"
        onChange={onChange}
        onChangeEnd={onChangeEnd}
      />,
    );
    const element = track(container);
    fireEvent.pointerDown(element, { clientX: 20, pointerId: 1 });
    const low = screen.getByRole('slider', { name: 'Minimum Range' });
    expect(thumbOf(low)).toHaveAttribute('data-dragging', 'true');
    fireEvent.pointerMove(element, { clientX: 30, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 40, pointerId: 1 });
    // Moves from other pointers are ignored.
    fireEvent.pointerMove(element, { clientX: 70, pointerId: 9 });
    expect(onChange).toHaveBeenLastCalledWith([40, 80]);
    expect(onChangeEnd).not.toHaveBeenCalled();
    fireEvent.pointerUp(element, { clientX: 40, pointerId: 1 });
    expect(onChangeEnd).toHaveBeenCalledTimes(1);
    expect(onChangeEnd).toHaveBeenLastCalledWith([40, 80]);
    expect(thumbOf(low)).not.toHaveAttribute('data-dragging');

    fireEvent.pointerMove(element, { clientX: 60, pointerId: 1 });
    expect(low).toHaveValue('40');
  });

  it('does not drag a thumb past its neighbour', () => {
    const { container } = render(<Slider defaultValue={[10, 50]} label="Range" />);
    const element = track(container);
    fireEvent.pointerDown(element, { clientX: 15, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 90, pointerId: 1 });
    fireEvent.pointerUp(element, { clientX: 90, pointerId: 1 });
    expect(screen.getByRole('slider', { name: 'Minimum Range' })).toHaveValue('50');
  });

  it('picks the earlier or later stacked thumb based on the press side', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Slider defaultValue={[40, 40]} label="Stack" onChange={onChange} />,
    );
    const element = track(container);
    fireEvent.pointerDown(element, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(element, { clientX: 20, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith([20, 40]);
    fireEvent.pointerDown(element, { clientX: 60, pointerId: 2 });
    fireEvent.pointerUp(element, { clientX: 60, pointerId: 2 });
    expect(onChange).toHaveBeenLastCalledWith([20, 60]);
  });

  it('chooses between many stacked thumbs', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Slider defaultValue={[25, 25, 50, 75, 75]} label="Stops" onChange={onChange} />,
    );
    const element = track(container);
    fireEvent.pointerDown(element, { clientX: 70, pointerId: 1 });
    fireEvent.pointerUp(element, { clientX: 70, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith([25, 25, 50, 70, 75]);
    fireEvent.pointerDown(element, { clientX: 20, pointerId: 2 });
    fireEvent.pointerUp(element, { clientX: 20, pointerId: 2 });
    expect(onChange).toHaveBeenLastCalledWith([20, 25, 50, 70, 75]);
    fireEvent.pointerDown(element, { clientX: 80, pointerId: 3 });
    fireEvent.pointerUp(element, { clientX: 80, pointerId: 3 });
    expect(onChange).toHaveBeenLastCalledWith([20, 25, 50, 70, 80]);
    fireEvent.pointerDown(element, { clientX: 30, pointerId: 4 });
    fireEvent.pointerUp(element, { clientX: 30, pointerId: 4 });
    expect(onChange).toHaveBeenLastCalledWith([20, 30, 50, 70, 80]);
  });

  it('measures vertical tracks from the bottom', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Slider defaultValue={50} label="Level" onChange={onChange} orientation="vertical" />,
    );
    const element = track(container);
    fireEvent.pointerDown(element, { clientY: 20, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(80);
    fireEvent.pointerMove(element, { clientY: 70, pointerId: 1 });
    fireEvent.pointerUp(element, { clientY: 70, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(30);
    expect(thumbOf(screen.getByRole('slider')).style.top).toBe('70%');
  });

  it('measures RTL tracks from the right', () => {
    const onChange = vi.fn();
    const { container } = render(
      <I18nProvider locale="ar-EG">
        <Slider defaultValue={50} label="Level" onChange={onChange} />
      </I18nProvider>,
    );
    fireEvent.pointerDown(track(container), { clientX: 20, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(80);
  });

  it('ignores secondary buttons and modified mouse presses', () => {
    const onChange = vi.fn();
    const { container } = render(<Slider defaultValue={50} label="Level" onChange={onChange} />);
    const element = track(container);
    fireEvent.pointerDown(element, { clientX: 20, pointerId: 1, button: 2, pointerType: 'mouse' });
    fireEvent.pointerDown(element, {
      clientX: 20,
      pointerId: 2,
      ctrlKey: true,
      pointerType: 'mouse',
    });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(element, { clientX: 20, pointerId: 3, pointerType: 'touch' });
    expect(onChange).toHaveBeenLastCalledWith(20);
  });
});

describe('Slider thumb pointer interactions', () => {
  it('drags a thumb by pointer delta without jumping to the press position', () => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const { container } = render(
      <Slider defaultValue={20} label="Level" onChange={onChange} onChangeEnd={onChangeEnd} />,
    );
    const element = track(container);
    const slider = screen.getByRole('slider');
    const thumb = thumbOf(slider);
    fireEvent.pointerDown(thumb, { clientX: 25, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
    expect(slider).toHaveFocus();
    expect(thumb).toHaveAttribute('data-dragging', 'true');
    expect(thumb).toHaveAttribute('data-focused', 'true');
    fireEvent.pointerMove(element, { clientX: 35, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(30);
    fireEvent.pointerMove(element, { clientX: 45, pointerId: 1 });
    fireEvent.pointerUp(element, { clientX: 45, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(40);
    expect(onChangeEnd).toHaveBeenCalledTimes(1);
    expect(onChangeEnd).toHaveBeenLastCalledWith(40);
    expect(thumb).not.toHaveAttribute('data-dragging');
  });

  it('inverts the drag direction on vertical sliders', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Slider defaultValue={50} label="Level" onChange={onChange} orientation="vertical" />,
    );
    const element = track(container);
    const thumb = thumbOf(screen.getByRole('slider'));
    fireEvent.pointerDown(thumb, { clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(element, { clientY: 40, pointerId: 1 });
    fireEvent.pointerUp(element, { clientY: 40, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(60);
  });

  it('does not move disabled thumbs', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Slider defaultValue={50} isDisabled label="Level" onChange={onChange} />,
    );
    const element = track(container);
    fireEvent.pointerDown(thumbOf(screen.getByRole('slider')), { clientX: 50, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 90, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Slider forms', () => {
  it('submits thumb values with shared or per-thumb names and the form attribute', () => {
    render(
      <>
        <form id="settings" />
        <Slider defaultValue={30} form="settings" label="Volume" name="volume" />
        <Slider defaultValue={[20, 80]} form="settings" label="Price" name={['min', 'max']} />
      </>,
    );
    const form = document.getElementById('settings') as HTMLFormElement;
    const data = new FormData(form);
    expect(data.get('volume')).toBe('30');
    expect(data.get('min')).toBe('20');
    expect(data.get('max')).toBe('80');
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveAttribute('form', 'settings');
  });

  it('restores default values when the form is reset', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <Slider defaultValue={30} label="Volume" name="volume" onChange={onChange} />
        <Slider defaultValue={[20, 80]} label="Price" name="price" />
      </form>,
    );
    const volume = screen.getByRole('slider', { name: 'Volume' });
    volume.focus();
    await user.keyboard('{End}');
    expect(volume).toHaveValue('100');

    // Move the range below both defaults so a clamped reset would get stuck.
    const low = screen.getByRole('slider', { name: 'Minimum Price' });
    const high = screen.getByRole('slider', { name: 'Maximum Price' });
    low.focus();
    await user.keyboard('{Home}');
    high.focus();
    await user.keyboard('{Home}');
    expect(high).toHaveValue('0');

    container.querySelector('form')!.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(volume).toHaveValue('30');
    expect(onChange).toHaveBeenLastCalledWith(30);
    expect(low).toHaveValue('20');
    expect(high).toHaveValue('80');
  });
});

function Thumb({
  index,
  state,
  trackRef,
}: {
  index: number;
  state: SliderState;
  trackRef: { current: HTMLDivElement | null };
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { thumbProps, inputProps, labelProps } = useSliderThumb(
    { index, 'aria-label': `Thumb ${index}`, trackRef },
    state,
    inputRef,
  );
  return (
    <div {...thumbProps} data-testid={`thumb-${index}`}>
      <input {...inputProps} />
      <label {...labelProps}>Visible {index}</label>
    </div>
  );
}

describe('useSlider and useSliderThumb', () => {
  let captured: SliderState | undefined;

  function Composed(props: AriaSliderProps & { thumbs?: number }) {
    const trackRef = useRef<HTMLDivElement>(null);
    const { state, groupProps, trackProps, labelProps } = useSlider(props, trackRef);
    captured = state;
    return (
      <div {...groupProps}>
        {props.label != null && <span {...labelProps}>{props.label}</span>}
        <div {...trackProps} data-testid="track">
          {state.values.map((_, index) => (
            <Thumb index={index} key={index} state={state} trackRef={trackRef} />
          ))}
        </div>
      </div>
    );
  }

  it('exposes percent conversions, labels, and page size on state', () => {
    render(<Composed aria-label="Composed" defaultValue={[25, 75]} maxValue={200} step={5} />);
    const state = captured!;
    expect(state.pageSize).toBe(20);
    expect(state.getValuePercent(50)).toBe(0.25);
    expect(state.getThumbPercent(1)).toBe(37.5);
    expect(state.getPercentValue(0.333)).toBe(65);
    expect(state.getThumbValueLabel(0)).toBe('25');
    expect(state.getFormattedValue(10)).toBe('10');
    expect(state.getFormattedValue([])).toBe('');
    expect(state.getThumbMinValue(1)).toBe(25);
    expect(state.getThumbMaxValue(0)).toBe(75);
  });

  it('labels thumbs by their own aria-label and the group', () => {
    render(<Composed defaultValue={[10, 20]} label="Composed" />);
    const label = screen.getByText('Composed');
    const first = screen.getByRole('slider', { name: 'Thumb 0 Composed' });
    expect(first.getAttribute('aria-labelledby')).toBe(`${first.id} ${label.id}`);
    expect(screen.getByText('Visible 0')).toHaveAttribute('for', first.id);
  });

  it('uses the track ref to measure thumb drags', () => {
    const onChange = vi.fn();
    render(<Composed aria-label="Composed" defaultValue={50} onChange={onChange} />);
    mockRect(screen.getByTestId('track'), { width: 200 });
    fireEvent.pointerDown(screen.getByTestId('thumb-0'), { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 140, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 140, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(70);
  });

  it('tracks dragging and focused thumbs', () => {
    render(<Composed aria-label="Composed" defaultValue={[10, 20]} />);
    const second = screen.getByRole('slider', { name: 'Thumb 1 Composed' });
    fireEvent.focus(second);
    expect(captured!.focusedThumb).toBe(1);
    expect(screen.getByTestId('thumb-1')).toHaveAttribute('data-focused', 'true');
    fireEvent.blur(second);
    expect(captured!.focusedThumb).toBeUndefined();
  });
});
