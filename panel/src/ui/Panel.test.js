import { act, fireEvent, render, screen } from '@testing-library/react';
import { NumberField } from './fields';
import { FormPanel } from './Panel';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const refusal = { response: { status: 400, data: { detail: 'Too much' } } };

const setup = async (save) => {
  const onClose = jest.fn();
  render(
    <FormPanel title="Money" initial={{ amount: 5 }} save={save} onClose={onClose}>
      <NumberField name="amount" label="Amount" />
    </FormPanel>
  );
  await act(async () => fireEvent.click(screen.getByText('Save')));
  return onClose;
};

test('a form that is being saved cannot be closed, and closes when it is saved', async () => {
  let finish;
  const onClose = await setup(() => new Promise((resolve) => (finish = resolve)));
  fireEvent.click(screen.getByLabelText('Close'));
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(screen.getByText('Cancel').disabled).toBe(true);
  const other = jest.fn();
  const elsewhere = document.body.appendChild(document.createElement('button'));
  elsewhere.addEventListener('click', other);
  elsewhere.click();
  expect(other).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(onClose).toHaveBeenCalledTimes(1);
  elsewhere.click();
  expect(other).toHaveBeenCalledTimes(1);
  elsewhere.remove();
});

test('the reason of a refusal goes away when a value is changed', async () => {
  await setup(() => Promise.reject(refusal));
  expect(screen.getByRole('alert').textContent).toBe('Too much');
  await act(async () =>
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '4' } })
  );
  expect(screen.queryByRole('alert')).toBeNull();
});

test('decimals that are pasted into a whole number do not make it larger', async () => {
  await setup(() => Promise.reject(refusal));
  const amount = screen.getByLabelText('Amount');
  const typed = async (value) => {
    await act(async () => fireEvent.change(amount, { target: { value } }));
    return amount.value;
  };
  expect(await typed('200000.00')).toBe('200,000');
  expect(await typed('200,000.00 تومان')).toBe('200,000');
  expect(await typed('۲۰۰۰۰۰٫۵')).toBe('200,000');
  expect(await typed('1.500.000')).toBe('1,500,000');
});
