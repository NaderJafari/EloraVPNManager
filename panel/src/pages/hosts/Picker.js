import { memo, useId } from 'react';
import OWN_FORMATS, { kindOf, typeName } from 'pages/inbounds/ownFormats';
import { listed, num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Chip } from 'ui/kit';

// One row per x-ui inbound. `id` is Elora's, only a saved one has it. `saved` holds the
// name and flow it was loaded with. `touched`: the admin ticked or typed in it.

export const FLOWS = ['xtls-rprx-vision', 'xtls-rprx-vision-udp443'].map((id) => ({
  id,
  name: id
}));

const titleOf = (type, port) => [typeName(type), port].filter(Boolean).join(' ');
const labelOf = (name, title) => (name ? `${name} (${title})` : title);

export const savedRow = (inbound) => {
  const { id, key, protocol, network, security, port, x_ui_state, links } = inbound;
  const saved = { remark: inbound.remark ?? '', flow: inbound.flow ?? null };
  return {
    id,
    key,
    protocol,
    network,
    security,
    port,
    ...saved,
    saved,
    ticked: true,
    missing: x_ui_state === 'missing',
    links: links.length,
    label: labelOf(saved.remark, titleOf(protocol, port))
  };
};

/**
 * The rows after x-ui answered: what the admin ticked and typed stays. `copied`: the inbounds of
 * the host that is copied.
 */
export const withFound = (rows, found, copied) => {
  const before = new Map(rows.map((row) => [row.key, row]));
  const keys = new Set(found.map(({ key }) => key));
  const now = found.map((item) => {
    const { key, protocol, port, network, security, available, can_flow, internal_only } = item;
    const inXui = {
      key,
      protocol,
      network,
      security,
      port,
      available,
      can_flow,
      internal_only,
      missing: false
    };
    const old = before.get(key);
    // another server may have another inbound under this id
    const isSame = old?.touched && old.protocol === protocol && old.port === port && available;
    if (old?.id || isSame) return { ...old, ...inXui };

    const title = titleOf(protocol, port);
    const name = item.remark.trim();
    const source =
      available && copied.find((i) => i.key === key && i.protocol === protocol && i.port === port);
    return {
      ...inXui,
      remark: (source && source.remark) || name || title,
      flow: source ? (can_flow && source.flow) || null : item.flow,
      copy_of: source ? source.id : undefined,
      ticked: Boolean(source),
      label: labelOf(name, title)
    };
  });
  const lost = rows
    .filter(({ key, id, ticked }) => !keys.has(key) && (id || ticked))
    .map((row) => ({ ...row, missing: true }));
  return [...now, ...lost];
};

const isAdded = ({ id, ticked, missing }) => !id && ticked && !missing;
const isEdited = ({ id, ticked, saved, remark, flow }) =>
  Boolean(id) && ticked && (remark !== saved.remark || flow !== saved.flow);
/** A new or changed row that cannot be saved. */
export const isNameless = (row) => (isAdded(row) || isEdited(row)) && !row.remark.trim();

export const changesOf = (rows) => ({
  added: rows.filter(isAdded),
  edited: rows.filter(isEdited),
  removed: rows.filter(({ id, ticked }) => id && !ticked)
});

// a new one needs a connection to be ticked, not to stay so
const canTick = (row, ready) =>
  Boolean(row.id || (row.available && !row.missing && (ready || row.ticked)));

const noteOf = ({ id, protocol, missing, available, internal_only }) => {
  if (missing)
    return id ? t('Missing in x-ui, or cannot be read') : t('Missing in x-ui, will not be added');
  if (id) return '';
  if (!available) return t('Coming later');
  return internal_only && !OWN_FORMATS[protocol]?.noLinks
    ? t('Only on the server itself, its link starts hidden')
    : '';
};

// memo: each key typed in the form would draw up to 500 of them
const Item = memo(({ row, disabled, nameless, onChange }) => {
  const id = useId();
  const { key, port, remark, flow, saved, ticked, label } = row;
  const note = noteOf(row);
  const ownNote = OWN_FORMATS[row.protocol]?.note;
  return (
    <li>
      <label className="check">
        <input
          type="checkbox"
          aria-label={label}
          checked={ticked}
          disabled={disabled}
          onChange={({ target }) => onChange(key, { ticked: target.checked })}
        />
        <span>
          <bdi>{label}</bdi>
          <br />
          <span className="muted small">
            {listed(...kindOf(row), t('port {port}', { port: String(port ?? '—') }))}
          </span>
        </span>
      </label>
      {note && <Chip tone={row.missing ? 'no' : ''}>{note}</Chip>}
      {ownNote && <p className="hint">{t(ownNote)}</p>}
      {ticked && (
        <>
          <div className="field">
            <label htmlFor={`${id}-name`}>{t('Name')}</label>
            <input
              id={`${id}-name`}
              dir="auto"
              autoComplete="off"
              maxLength={128}
              aria-label={t('Name of {name}', { name: label })}
              aria-invalid={nameless || undefined}
              aria-describedby={nameless ? `${id}-error` : undefined}
              value={remark}
              onChange={({ target }) => onChange(key, { remark: target.value })}
            />
            {nameless && (
              <span className="error" id={`${id}-error`}>
                {t('Write a name.')}
              </span>
            )}
          </div>
          {(row.can_flow || saved?.flow) && (
            <div className="field">
              <label htmlFor={`${id}-flow`}>Flow</label>
              <select
                id={`${id}-flow`}
                aria-label={t('Flow of {name}', { name: label })}
                value={flow ?? ''}
                onChange={({ target }) => onChange(key, { flow: target.value || null })}
              >
                <option value="">{t('None')}</option>
                {FLOWS.map((one) => (
                  <option key={one.id}>{one.id}</option>
                ))}
              </select>
            </div>
          )}
        </>
      )}
    </li>
  );
});
Item.displayName = 'Item';

const Picker = ({ rows, setRows, onChange, ready, showErrors }) => {
  const usable = rows.filter((row) => canTick(row, ready));
  const selected = usable.filter(({ ticked }) => ticked).length;
  const tickAll = () => {
    const ticked = selected < usable.length;
    setRows((all) =>
      all.map((row) => (canTick(row, ready) ? { ...row, ticked, touched: true } : row))
    );
  };
  return (
    <>
      <div className="split">
        <label className="check">
          <input
            type="checkbox"
            ref={(box) => {
              if (box) box.indeterminate = selected > 0 && selected < usable.length;
            }}
            checked={selected > 0 && selected === usable.length}
            disabled={!usable.length}
            onChange={tickAll}
          />
          {t('Select all')}
        </label>
        <span role="status" className="muted">
          {t('{n} of {total} selected', { n: num(selected), total: num(usable.length) })}
        </span>
      </div>
      <ul className="inbounds" aria-label={t('Inbounds')}>
        {rows.map((row) => (
          <Item
            key={row.key}
            row={row}
            disabled={!row.ticked && !canTick(row, ready)}
            nameless={showErrors && isNameless(row)}
            onChange={onChange}
          />
        ))}
      </ul>
    </>
  );
};

export const FLOW_CHANGES = m(
  'The flow changes: connections on these inbounds may drop for a few minutes.'
);

export default Picker;
