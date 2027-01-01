import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HttpService from 'components/httpService';
import { rowsToKeyboard } from '../keyboardBuilder';
import NewCampaign, { campaignSchema, startOf } from './index';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const OFFER = { id: 4, name: 'Winter', kind: 'shared', code: 'WINTER20', max_uses: 2, uses: 1 };
const problem = (values) =>
  campaignSchema.validate({ ...startOf(), name: 'A', message: 'Hi', ...values }).then(
    () => null,
    ({ path, message }) => [path, message]
  );

describe('campaignSchema', () => {
  test('an offer and its code go together', async () => {
    expect(await problem({})).toBeNull();
    expect((await problem({ discount_offer_id: 4 }))[0]).toBe('message');
    expect((await problem({ message: '{discount_code}' }))[0]).toBe('message');
    expect(await problem({ discount_offer_id: 4, message: '{discount_code}' })).toBeNull();
    const rows = [[{ text: 'Use', action: 'use_code' }]];
    expect((await problem({ rows }))[0]).toBe('rows');
  });

  test('a copy of an invite campaign keeps its share button', async () => {
    const url = 'https://t.me/share/url?url=%7Binvite_link%7D&text=Come';
    const keyboard = [[{ text: 'Share', url }]];
    const copy = startOf({ name: 'Invite', segment: 'all', message: '{invite_link}', keyboard });
    expect(await problem(copy)).toBeNull();
    expect(rowsToKeyboard(copy.rows)).toEqual(keyboard);
    const rows = [[{ text: '{invite_link}', action: 'main_menu' }]];
    expect((await problem({ rows }))[0]).toBe('rows');
  });

  test('days are asked for only where the audience needs them', async () => {
    expect(await problem({ segment: 'all', segment_days: '' })).toBeNull();
    expect((await problem({ segment: 'expiring_soon', segment_days: 0 }))[0]).toBe('segment_days');
    expect((await problem({ segment: 'expiring_soon', segment_days: '' }))[0]).toBe('segment_days');
    expect(await problem({ segment: 'expiring_soon', segment_days: 365 })).toBeNull();
  });

  test('a photo shortens the longest message', async () => {
    const message = 'a'.repeat(1100);
    expect(await problem({ message })).toBeNull();
    expect((await problem({ message, photo_url: 'https://a.example/a.jpg' }))[0]).toBe('message');
  });
});

test('sends after counting the people again', async () => {
  const get = jest.fn((url) =>
    Promise.resolve({ data: url === 'services' ? { services: [] } : { discounts: [OFFER] } })
  );
  const post = jest.fn((url) =>
    Promise.resolve({
      data: url === 'campaigns/preview_count' ? { count: 12, unreachable: 7 } : {}
    })
  );
  HttpService.mockReturnValue({ get, post });
  render(
    <MemoryRouter>
      <NewCampaign />
    </MemoryRouter>
  );
  await screen.findByRole('option', { name: 'Winter (WINTER20)' });
  fireEvent.change(screen.getByLabelText(/Campaign name/), { target: { value: ' Spring ' } });
  fireEvent.change(screen.getByLabelText('Discount offer'), { target: { value: '4' } });
  await waitFor(() => expect(screen.getByLabelText(/^Message/)).toHaveValue('{discount_code}'));

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send campaign' }));
  });
  const send = await screen.findByRole('button', { name: 'Send to 12 people', hidden: true });
  expect(screen.getAllByText(/^7 more are left out/).length).toBeGreaterThan(0);
  expect(screen.getByText('The offer has 1 uses left for 12 recipients.')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalledWith('campaigns', expect.anything());

  await act(async () => {
    fireEvent.click(send);
  });
  expect(post).toHaveBeenCalledWith('campaigns', {
    name: 'Spring',
    segment: 'all',
    segment_days: null,
    message: '{discount_code}',
    keyboard: null,
    photo_url: null,
    discount_offer_id: 4
  });
});
