import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { SearchField, TextField } from '../src/components';
import { FieldError, FieldErrorContext, Form } from '../src/forms/Form';
import { useField } from '../src/forms/useField';
import { useLabel } from '../src/forms/useLabel';
import { useSearchField } from '../src/forms/useSearchField';
import { useTextField, type AriaTextFieldProps } from '../src/forms/useTextField';

function describedText(input: HTMLElement) {
  return (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ');
}

function HookTextField(props: AriaTextFieldProps & { textarea?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const {
    inputProps,
    labelProps,
    descriptionProps,
    errorMessageProps,
    isInvalid,
    validationErrors,
  } = useTextField(props, ref);
  return (
    <div>
      <label {...labelProps}>{props.label}</label>
      <input {...inputProps} ref={ref} />
      {props.description != null && <span {...descriptionProps}>{props.description}</span>}
      {isInvalid && <span {...errorMessageProps}>{validationErrors.join(' ')}</span>}
    </div>
  );
}

describe('useField and useLabel', () => {
  it('combines a visible label with aria-labelledby', () => {
    render(
      <>
        <span id="extra">Extra</span>
        <TextField aria-labelledby="extra" label="Name" />
      </>,
    );
    expect(screen.getByRole('textbox')).toHaveAccessibleName('Name Extra');
  });

  it('omits description and error ids until they are rendered and invalid', () => {
    function Field(props: { isInvalid?: boolean }) {
      const { fieldProps } = useField({
        description: 'Help',
        errorMessage: 'Bad',
        isInvalid: props.isInvalid,
      });
      return <input {...fieldProps} data-testid="field" />;
    }
    const { rerender } = render(<Field />);
    const field = screen.getByTestId('field');
    expect(field.getAttribute('aria-describedby')).toMatch(/-description$/);
    rerender(<Field isInvalid />);
    expect(field.getAttribute('aria-describedby')).toMatch(/-description \S+-error$/);
    expect(field).toHaveAttribute('aria-invalid', 'true');
  });

  it('only adds htmlFor for label elements', () => {
    function Field() {
      const { labelProps } = useField({ label: 'Name', labelElementType: 'span' });
      const label = useLabel({ id: 'target', label: 'Other' });
      return (
        <>
          <span data-testid="span" {...labelProps} />
          <label data-testid="label" {...label.labelProps} />
          <input data-testid="input" {...label.fieldProps} />
        </>
      );
    }
    render(<Field />);
    expect(screen.getByTestId('span')).not.toHaveAttribute('for');
    expect(screen.getByTestId('label')).toHaveAttribute('for', 'target');
    expect(screen.getByTestId('input')).toHaveAttribute('id', 'target');
  });
});

describe('TextField', () => {
  it('supports uncontrolled values and only reports real changes', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<TextField defaultValue="Dev" label="Name" onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).toHaveValue('Dev');
    await user.type(input, 'on');
    expect(input).toHaveValue('Devon');
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith('Devon');
  });

  it('keeps controlled values in sync with the parent', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState('');
      return (
        <>
          <TextField label="Name" value={value} onChange={(next) => setValue(next.toUpperCase())} />
          <output>{value}</output>
        </>
      );
    }
    render(<Controlled />);
    await user.type(screen.getByRole('textbox'), 'ab');
    expect(screen.getByRole('textbox')).toHaveValue('AB');
    expect(screen.getByRole('status')).toHaveTextContent('AB');
  });

  it('marks disabled, read-only and required states', () => {
    render(<TextField isDisabled isReadOnly isRequired label="Name" />);
    const input = screen.getByRole('textbox');
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute('readonly');
    expect(input).toBeRequired();
    const root = input.parentElement!;
    expect(root).toHaveAttribute('data-disabled');
    expect(root).toHaveAttribute('data-readonly');
    expect(root).toHaveAttribute('data-required');
  });

  it('uses native required by default and aria-required with validationBehavior="aria"', () => {
    const { rerender } = render(<TextField isRequired label="Name" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('required');
    expect(input).not.toHaveAttribute('aria-required');
    rerender(<TextField isRequired label="Name" validationBehavior="aria" />);
    expect(input).not.toHaveAttribute('required');
    expect(input).toHaveAttribute('aria-required', 'true');
  });

  it('displays native validation errors on submit and clears them after a committed fix', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <TextField isRequired label="Name" />
      </form>,
    );
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input.validity.valid).toBe(false);

    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(describedText(input)).toBe('Constraints not satisfied');
    expect(input.parentElement).toHaveAttribute('data-invalid');
    expect(input).toHaveFocus();

    await user.keyboard('Devon');
    // Still displayed until the change is committed.
    expect(input).toHaveAttribute('aria-describedby');
    expect(input.validity.valid).toBe(true);
    await user.tab();
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input.parentElement).not.toHaveAttribute('data-invalid');
  });

  it('focuses the first invalid field when the form submission is blocked', () => {
    render(
      <form data-testid="form">
        <TextField label="First" />
        <TextField isRequired label="Second" />
        <TextField isRequired label="Third" />
      </form>,
    );
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(screen.getByRole('textbox', { name: 'Second' })).toHaveFocus();
  });

  it('renders custom error messages from a function', () => {
    render(
      <form data-testid="form">
        <TextField
          errorMessage={(validation) =>
            validation.validationDetails.valueMissing ? 'Please enter a name' : null
          }
          isRequired
          label="Name"
        />
      </form>,
    );
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(describedText(screen.getByRole('textbox'))).toBe('Please enter a name');
  });

  it('runs validate in realtime with validationBehavior="aria"', async () => {
    const user = userEvent.setup();
    render(
      <TextField
        label="Username"
        validate={(value) => (value === 'admin' ? 'That name is taken' : null)}
        validationBehavior="aria"
      />,
    );
    const input = screen.getByRole('textbox');
    await user.type(input, 'admin');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(describedText(input)).toBe('That name is taken');
    await user.type(input, '2');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('reports validate errors as native custom validity in native mode', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <TextField label="Code" validate={(value) => (value.length < 3 ? 'Too short' : true)} />
      </form>,
    );
    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.type(input, 'ab');
    expect(input.validity.customError).toBe(true);
    expect(input.validationMessage).toBe('Too short');
    // Not displayed until submit.
    expect(input).not.toHaveAttribute('aria-invalid');
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(describedText(input)).toBe('Too short');
  });

  it('does not reference an error element when isInvalid has no message', () => {
    render(<TextField isInvalid label="Name" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('restores the default value and clears errors on form reset', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <TextField defaultValue="Ada" isRequired label="Name" name="name" />
      </form>,
    );
    const form = screen.getByTestId('form') as HTMLFormElement;
    const input = screen.getByRole('textbox');
    await user.clear(input);
    act(() => {
      form.checkValidity();
    });
    expect(input).toHaveAttribute('aria-invalid');
    await act(async () => {
      form.reset();
    });
    expect(input).toHaveValue('Ada');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(new FormData(form).get('name')).toBe('Ada');
  });

  it('re-syncs the DOM on reset even when state already equals the default', async () => {
    render(
      <form data-testid="form">
        <TextField defaultValue="Ada" label="Name" />
      </form>,
    );
    const form = screen.getByTestId('form') as HTMLFormElement;
    await act(async () => {
      form.reset();
    });
    expect(screen.getByRole('textbox')).toHaveValue('Ada');
  });

  it('forwards name, form, type and text input attributes', () => {
    render(
      <>
        <form id="profile" />
        <TextField
          autoCapitalize="words"
          autoComplete="email"
          enterKeyHint="send"
          form="profile"
          inputMode="email"
          label="Email"
          maxLength={20}
          name="email"
          placeholder="you@example.com"
          type="email"
        />
      </>,
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('name', 'email');
    expect(input).toHaveAttribute('form', 'profile');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).toHaveAttribute('autocapitalize', 'words');
    expect(input).toHaveAttribute('inputmode', 'email');
    expect(input).toHaveAttribute('enterkeyhint', 'send');
    expect(input).toHaveAttribute('maxlength', '20');
    expect(input).toHaveAttribute('placeholder', 'you@example.com');
    expect((input as HTMLInputElement).form?.id).toBe('profile');
  });

  it('calls focus and key handlers', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const onFocusChange = vi.fn();
    const onKeyDown = vi.fn();
    const user = userEvent.setup();
    render(
      <TextField
        label="Name"
        onBlur={onBlur}
        onFocus={onFocus}
        onFocusChange={onFocusChange}
        onKeyDown={onKeyDown}
      />,
    );
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('a');
    await user.tab();
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
    expect(onKeyDown).toHaveBeenCalled();
  });

  it('supports textarea elements through useTextField', () => {
    function TextArea() {
      const ref = useRef<HTMLTextAreaElement>(null);
      const { inputProps, labelProps } = useTextField(
        { label: 'Bio', inputElementType: 'textarea', type: 'email' },
        ref,
      );
      return (
        <>
          <label {...labelProps}>Bio</label>
          <textarea {...(inputProps as unknown as Record<string, unknown>)} ref={ref} />
        </>
      );
    }
    render(<TextArea />);
    const textarea = screen.getByRole('textbox', { name: 'Bio' });
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).not.toHaveAttribute('type');
  });

  it('exposes validation results from the hook', async () => {
    const user = userEvent.setup();
    render(
      <HookTextField
        label="Pin"
        validate={(value) => (/^\d*$/.test(value) ? null : ['Digits only', 'Try again'])}
      />,
    );
    await user.type(screen.getByRole('textbox'), 'x');
    expect(describedText(screen.getByRole('textbox'))).toBe('Digits only Try again');
  });
});

describe('Form and FieldError', () => {
  it('uses native validation by default and noValidate with validationBehavior="aria"', () => {
    const { rerender } = render(
      <Form data-testid="form">
        <TextField isRequired label="Name" name="name" />
      </Form>,
    );
    const form = screen.getByTestId('form');
    expect(form).not.toHaveAttribute('novalidate');
    expect(screen.getByRole('textbox')).toHaveAttribute('required');

    rerender(
      <Form data-testid="form" validationBehavior="aria">
        <TextField isRequired label="Name" name="name" />
      </Form>,
    );
    expect(form).toHaveAttribute('novalidate');
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-required', 'true');
    expect(screen.getByRole('textbox')).not.toHaveAttribute('required');
  });

  it('lets fields override the form validation behavior', () => {
    render(
      <Form validationBehavior="aria">
        <TextField isRequired label="Native" validationBehavior="native" />
        <TextField isRequired label="Aria" />
      </Form>,
    );
    expect(screen.getByRole('textbox', { name: 'Native' })).toHaveAttribute('required');
    expect(screen.getByRole('textbox', { name: 'Aria' })).not.toHaveAttribute('required');
  });

  it('shows server errors until the user commits a change', async () => {
    const user = userEvent.setup();
    function Test() {
      const [errors, setErrors] = useState({});
      return (
        <Form
          data-testid="form"
          validationErrors={errors}
          onSubmit={(event) => {
            event.preventDefault();
            setErrors({ name: 'Invalid name.' });
          }}
        >
          <TextField label="Name" name="name" />
          <button type="submit">Submit</button>
        </Form>
      );
    }
    render(<Test />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(describedText(input)).toBe('Invalid name.');
    expect(input.validity.valid).toBe(false);

    // A second submit keeps the server error.
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(describedText(input)).toBe('Invalid name.');
    expect(input).toHaveFocus();

    await user.type(input, 'Devon');
    await user.tab();
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input.validity.valid).toBe(true);
  });

  it('renders FieldError only while invalid, with custom content and element type', () => {
    const valid = { isInvalid: false, validationErrors: [], validationDetails: {} as never };
    const invalid = { ...valid, isInvalid: true, validationErrors: ['A', 'B'] };
    const { rerender, container } = render(
      <FieldErrorContext.Provider value={valid}>
        <FieldError data-testid="error" />
      </FieldErrorContext.Provider>,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <FieldErrorContext.Provider value={invalid}>
        <FieldError className={(v) => `count-${v.validationErrors.length}`} data-testid="error" />
      </FieldErrorContext.Provider>,
    );
    const error = screen.getByTestId('error');
    expect(error.tagName).toBe('SPAN');
    expect(error).toHaveTextContent('A B');
    expect(error).toHaveClass('count-2');
    rerender(
      <FieldErrorContext.Provider value={invalid}>
        <FieldError data-testid="error" elementType="div">
          {(v) => `${v.validationErrors[0]} only`}
        </FieldError>
      </FieldErrorContext.Provider>,
    );
    expect(screen.getByTestId('error').tagName).toBe('DIV');
    expect(screen.getByTestId('error')).toHaveTextContent('A only');
  });
});

describe('SearchField', () => {
  it('uses search semantics and marks empty state', async () => {
    const user = userEvent.setup();
    render(<SearchField label="Search" />);
    const input = screen.getByRole('searchbox', { name: 'Search' });
    expect(input).toHaveAttribute('type', 'search');
    const root = input.parentElement!;
    expect(root).toHaveAttribute('data-empty');
    await user.type(input, 'a');
    expect(root).not.toHaveAttribute('data-empty');
  });

  it('submits with Enter only when onSubmit is provided', async () => {
    const onSubmit = vi.fn();
    const formSubmit = vi.fn((event: Event) => event.preventDefault());
    const user = userEvent.setup();
    const { rerender } = render(
      <form onSubmit={formSubmit}>
        <SearchField label="Search" onSubmit={onSubmit} />
      </form>,
    );
    await user.type(screen.getByRole('searchbox'), 'preact{Enter}');
    expect(onSubmit).toHaveBeenCalledWith('preact');
    expect(formSubmit).not.toHaveBeenCalled();

    rerender(
      <form onSubmit={formSubmit}>
        <SearchField label="Search" />
      </form>,
    );
    await user.type(screen.getByRole('searchbox'), '{Enter}');
    expect(formSubmit).toHaveBeenCalledTimes(1);
  });

  it('lets Escape propagate when the field is already empty', () => {
    const onClear = vi.fn();
    const onParentKeyDown = vi.fn();
    render(
      <div onKeyDown={onParentKeyDown}>
        <SearchField label="Search" onClear={onClear} />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
    expect(onClear).not.toHaveBeenCalled();
    expect(onParentKeyDown).toHaveBeenCalledTimes(1);
  });

  it('stops Escape from propagating when it clears text', async () => {
    const onParentKeyDown = vi.fn();
    const user = userEvent.setup();
    render(
      <div onKeyDown={onParentKeyDown}>
        <SearchField defaultValue="x" label="Search" />
      </div>,
    );
    screen.getByRole('searchbox').focus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  it('clears controlled values through onChange', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState('hello');
      return <SearchField label="Search" value={value} onChange={setValue} />;
    }
    render(<Controlled />);
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('keeps the clear button out of the tab order and ignores disabled/read-only fields', async () => {
    const onClear = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <SearchField defaultValue="abc" label="Search" onClear={onClear} />,
    );
    const clear = screen.getByRole('button', { name: 'Clear search' });
    expect(clear).toHaveAttribute('tabindex', '-1');

    rerender(<SearchField defaultValue="abc" isReadOnly label="Search" onClear={onClear} />);
    expect(clear).toBeDisabled();
    screen.getByRole('searchbox').focus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('searchbox')).toHaveValue('abc');
    expect(onClear).not.toHaveBeenCalled();
  });

  it('calls a user onKeyDown handler and supports a custom clear label', async () => {
    const onKeyDown = vi.fn();
    const user = userEvent.setup();
    render(<SearchField clearButtonAriaLabel="Reset" label="Search" onKeyDown={onKeyDown} />);
    await user.type(screen.getByRole('searchbox'), 'a');
    expect(onKeyDown).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
  });

  it('supports validation and form reset', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <SearchField defaultValue="start" isRequired label="Search" name="q" />
      </form>,
    );
    const input = screen.getByRole('searchbox');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await act(async () => {
      (screen.getByTestId('form') as HTMLFormElement).reset();
    });
    expect(input).toHaveValue('start');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('works with useSearchField directly', async () => {
    const onClear = vi.fn();
    const user = userEvent.setup();
    function Search() {
      const ref = useRef<HTMLInputElement>(null);
      const { inputProps, clearButtonProps, labelProps, isEmpty } = useSearchField(
        { label: 'Find', onClear, defaultValue: 'abc' },
        ref,
      );
      return (
        <>
          <label {...labelProps}>Find</label>
          <input {...inputProps} ref={ref} />
          {!isEmpty && <button {...clearButtonProps}>x</button>}
        </>
      );
    }
    render(<Search />);
    expect(screen.getByRole('searchbox')).not.toHaveAttribute('value', 'abc');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });
});
