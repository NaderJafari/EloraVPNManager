import { useState } from 'react';
import HttpService from 'components/httpService';
import { refreshAll } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { serverText } from 'ui/errors';
import { listed } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, Chip, copyText, notify } from 'ui/kit';
import LinkForm from './LinkForm';
import { nameOf } from './list';
import OWN_FORMATS, { securityName } from './ownFormats';
import { linkState } from './state';
import SwitchLinks from './SwitchLinks';

export const linkName = (link, inbound) => nameOf(link.remark || link.pinned ? link : inbound);

/** What customers get, from the link itself or from x-ui. */
export const linkValues = (link, inbound) => {
  const defaults = link.pinned ? null : inbound.link_defaults;
  // there the link's own network and security do not count
  const fixed = !link.pinned && OWN_FORMATS[inbound.protocol] && defaults;
  const value = (name) => link[name] || defaults?.[name];
  return {
    address: value('address')
      ? [value('address'), value('port')].filter(Boolean).join(':')
      : t('No address'),
    network: fixed ? fixed.network : value('network'),
    security: fixed ? fixed.security : value('security')
  };
};

const Item = ({ link, inbound, onOpen }) => {
  const { text, tone } = linkState(link, inbound);
  const name = linkName(link, inbound);
  const { address, network, security } = linkValues(link, inbound);
  const { shared, note } = (!link.pinned && OWN_FORMATS[inbound.protocol]) || {};
  const button = (action, label, title, kind) => (
    <Button kind={kind} aria-label={title} onClick={() => onOpen(action, link)}>
      {label}
    </Button>
  );
  return (
    <li>
      <div className="actions">
        <strong>
          <bdi>{name}</bdi>
        </strong>
        <Chip tone={tone}>{t(text)}</Chip>
        {link.pinned && <Chip>{t('Fixed values')}</Chip>}
      </div>
      <span className="muted small">{listed(ltr(address), network, securityName(security))}</span>
      {shared && !link.enable && <p className="muted small">{t(note)}</p>}
      {link.pinned && link.type !== 'vless' && (
        <p className="bad">{t('Does not work today: sent to customers as VLESS.')}</p>
      )}
      {link.problem ? (
        <p className="bad">{serverText(link.problem)}</p>
      ) : (
        <code className="sample">{link.preview}</code>
      )}
      <div className="actions">
        {!link.problem && (
          <Button
            aria-label={t('Copy the sample of {name}', { name })}
            onClick={() => copyText(link.preview, t('Link copied.'))}
          >
            {t('Copy sample')}
          </Button>
        )}
        {button('edit', t('Edit'), t('Edit {name}', { name }))}
        {button('copy', t('Duplicate'), t('Duplicate {name}', { name }))}
        {link.pinned && button('switch', t('Switch to x-ui'), t('Switch {name} to x-ui', { name }))}
        {button('delete', t('Delete'), t('Delete {name}', { name }), 'del')}
      </div>
    </li>
  );
};

/** The links of one inbound: what customers get for it. */
const Links = ({ inbound }) => {
  const [open, setOpen] = useState({});
  const close = () => setOpen({});
  const { action, link } = open;
  const { shared, noLinks, note } = OWN_FORMATS[inbound.protocol] ?? {};
  const { links } = inbound;
  const name = link && linkName(link, inbound);

  const send = (request, done) =>
    request.then(() => {
      notify(done);
      refreshAll();
    });

  return (
    <>
      {links.length > 0 ? (
        <>
          <p className="muted">
            {shared && links.some(({ pinned }) => !pinned)
              ? t(
                  'The links below hold the real account that everybody uses. Whoever has one can connect.'
                )
              : t('The links below are samples: each customer gets their own ID in them.')}
          </p>
          <ul className="links">
            {links.map((one) => (
              <Item
                key={one.id}
                link={one}
                inbound={inbound}
                onOpen={(next, target) => setOpen({ action: next, link: target })}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">
          {noLinks ? t(note) : t('No links yet, so customers get nothing for this inbound.')}
        </p>
      )}
      {!noLinks && (
        <div className="actions">
          <Button kind="pri" onClick={() => setOpen({ action: 'new' })}>
            {t('New link')}
          </Button>
        </div>
      )}
      {(action === 'new' || action === 'edit') && (
        <LinkForm key={link?.id ?? 'new'} link={link} inbound={inbound} onClose={close} />
      )}
      {action === 'switch' && <SwitchLinks params={{ link_id: link.id }} onClose={close} />}
      {action === 'copy' && (
        <Confirm
          title={t('Make a duplicate of “{name}”?', { name })}
          ok={t('Duplicate')}
          run={() => send(HttpService().post(`inbound-links/${link.id}/copy`), t('Copied.'))}
          onClose={close}
        />
      )}
      {action === 'delete' && (
        <Confirm
          title={t('Delete “{name}”?', { name })}
          ok={t('Delete')}
          bad
          run={() => send(HttpService().delete(`inbound-links/${link.id}`), t('Deleted.'))}
          onClose={close}
        >
          {t('Customers no longer get this link. This cannot be undone.')}
        </Confirm>
      )}
    </>
  );
};

export default Links;
