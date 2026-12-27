import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useDispatch } from 'react-redux';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import useMe from 'hooks/useMe';
import { accountList } from 'pages/accounts/list';
import { adminList } from 'pages/admins/list';
import { campaignList } from 'pages/campaigns/list';
import { hostList } from 'pages/hosts/list';
import { inboundList } from 'pages/inbounds/list';
import { configList } from 'pages/inbounds_configs/list';
import { bankList } from 'pages/settings/accounts/list';
import { zoneList } from 'pages/zones/list';
import { discountList } from 'pages/discounts/list';
import { serviceList } from 'pages/services/list';
import { notificationList } from 'pages/notifications/list';
import { orderList } from 'pages/orders/list';
import { paymentList } from 'pages/payments/list';
import { transactionList } from 'pages/transactions/list';
import { userList } from 'pages/users/list';
import useWork from 'pages/waiting/useWork';
import { saveMe } from 'store/action/me';
import { num } from 'ui/format';
import { clearSession, language, t } from 'ui/i18n';
import Icon from 'ui/Icon';
import { notifyError } from 'ui/kit';
import { SideList, useIsPhone } from 'ui/List';
import Mark from 'ui/Mark';
import { PanelSlot } from 'ui/Panel';
import { TitleContext } from 'ui/title';
import { activePage, nextTrail, titleOfPage, visibleGroups } from './MenuConfig';

const SIDE_LISTS = Object.fromEntries(
  [
    accountList,
    adminList,
    bankList,
    campaignList,
    configList,
    discountList,
    hostList,
    inboundList,
    notificationList,
    orderList,
    paymentList,
    serviceList,
    transactionList,
    userList,
    zoneList
  ].map((list) => [list.path, list])
);

const SMALL = 'elora_menu_hidden';

const SearchBox = ({ small, onOpen }) => {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const box = useRef();
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (small) onOpen();
        if (small || !text.trim()) {
          box.current.focus();
          return;
        }
        navigate(`/search?q=${encodeURIComponent(text.trim())}`);
        setText('');
      }}
    >
      <button type="submit" aria-label={t('Search')} title={small ? t('Search') : undefined}>
        <Icon name="search" />
      </button>
      <input
        ref={box}
        type="search"
        dir="auto"
        data-search
        aria-label={t('Search everything')}
        aria-keyshortcuts="/"
        placeholder={t('Search')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>
  );
};

/** `small` shows only the icons; the pages of a heading then open beside it. */
export const Menu = ({ current, small, onToggle, onOpen }) => {
  const waiting = useWork(60000).data?.total;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { role } = useMe();
  const groups = visibleGroups(role);

  // one group is open at a time: that of the page, until the admin opens another
  const home = groups.find(({ items }) => items.some(({ page }) => page === current))?.title;
  const [open, setOpen] = useState({ home, title: home });
  const [beside, setBeside] = useState(null);
  if (open.home !== home) {
    setOpen({ home, title: home });
    setBeside(null);
  }
  const shown = small ? beside : open.title;

  const press = (title, count, { currentTarget }) => {
    const next = title === shown ? null : title;
    if (!small) {
      setOpen({ home, title: next });
      return;
    }
    const top = Math.min(
      currentTarget.getBoundingClientRect().top,
      window.innerHeight - count * 36 - 64
    );
    currentTarget.closest('h2').nextSibling.style.setProperty('--top', `${Math.max(8, top)}px`);
    setBeside(next);
  };

  const box = useRef();
  useEffect(() => {
    if (!beside) return undefined;
    const close = ({ target }) => box.current.contains(target) || setBeside(null);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [beside]);

  const other = language() === 'fa' ? 'en' : 'fa';
  // the answer sets the language of the panel
  const switchLanguage = () => dispatch(saveMe({ language: other })).catch(notifyError);

  const logout = () => {
    clearSession();
    navigate('/login');
  };
  const name = (text) => (small ? text : undefined);

  return (
    <nav
      ref={box}
      className="menu ui"
      aria-label={t('Main')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !beside) return;
        event.preventDefault();
        setBeside(null);
      }}
    >
      {onToggle && (
        <div className="head">
          <button
            type="button"
            aria-label={t('Menu')}
            aria-expanded={!small}
            title={small ? t('Open the side bar') : t('Make the side bar small')}
            onClick={() => {
              setBeside(null);
              onToggle();
            }}
          >
            <Icon name="side" />
          </button>
          <span className="label">
            <Mark />
            {t('Elora')}
          </span>
        </div>
      )}
      <SearchBox small={small} onOpen={onOpen} />
      {groups.map(({ title, icon, items }) => (
        <div key={items[0].page}>
          {title && (
            <h2>
              <button
                type="button"
                className={title === home ? 'home' : undefined}
                aria-expanded={title === shown}
                title={title === shown ? undefined : name(t(title))}
                onClick={(event) => press(title, items.length, event)}
              >
                <Icon name={icon} />
                <span className="label">{t(title)}</span>
              </button>
            </h2>
          )}
          <div
            className={title ? 'group' : undefined}
            data-title={title && t(title)}
            aria-hidden={(title && title !== shown) || undefined}
          >
            <div>
              {items.map((item) => (
                <Link
                  key={item.page}
                  to={`/${item.page}`}
                  title={item.icon && name(t(item.title))}
                  aria-current={item.page === current ? 'page' : undefined}
                  onClick={() => setBeside(null)}
                >
                  {item.icon && <Icon name={item.icon} />}
                  <span className="label">{t(item.title)}</span>
                  {item.page === 'waiting' && waiting > 0 && <b>{num(waiting)}</b>}
                </Link>
              ))}
            </div>
          </div>
        </div>
      ))}
      <hr />
      <button
        type="button"
        onClick={switchLanguage}
        lang={other}
        title={name(other === 'fa' ? 'فارسی' : 'English')}
      >
        <Icon name="language" />
        <span className="label">{other === 'fa' ? 'فارسی' : 'English'}</span>
      </button>
      <button type="button" onClick={logout} title={name(t('Log out'))}>
        <Icon name="logout" />
        <span className="label">{t('Log out')}</span>
      </button>
    </nav>
  );
};

const GO_TO = {
  KeyW: '/waiting',
  KeyU: '/users',
  KeyA: '/accounts',
  KeyO: '/orders',
  KeyP: '/payments'
};

const isTyping = ({ target }) => /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName);

/** `/` searches, `g` then a letter opens a page, Escape goes one step up the path. */
const useShortcuts = (trail, openMenu) => {
  const navigate = useNavigate();
  const last = useRef(0);
  const up = trail[trail.length - 2];
  useEffect(() => {
    const press = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event) || document.querySelector('dialog[open], [role=dialog]')) return;
      if (event.key === 'Escape') {
        if (up) navigate(up);
      }
      // the place of the key: a Persian keyboard sends other letters
      else if (event.code === 'Slash' && !event.shiftKey) {
        event.preventDefault();
        openMenu();
        document.querySelector('[data-search]')?.focus();
      } else if (GO_TO[event.code] && Date.now() - last.current < 900) navigate(GO_TO[event.code]);
      else if (event.code === 'KeyG') last.current = Date.now();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [navigate, openMenu, up]);
};

const Main = () => {
  const location = useLocation();
  const [titles, setTitles] = useState({});
  const [small, setSmall] = useState(() => localStorage.getItem(SMALL) === 'yes');
  const [open, setOpen] = useState(false);
  const isPhone = useIsPhone();
  const [slot, setSlot] = useState(null);
  const page = useRef();

  const [path, setPath] = useState({ key: null, trail: [] });
  let { trail } = path;
  if (path.key !== location.key) {
    trail = nextTrail(trail, location);
    setPath({ key: location.key, trail });
  }

  const setTitle = useCallback(
    (pathname, title) =>
      setTitles((old) => (old[pathname] === title ? old : { ...old, [pathname]: title })),
    []
  );
  const titleOf = (pathname) =>
    titles[pathname] || t(titleOfPage(activePage(pathname)) || 'Page not found');

  // the phone menu closes once a link has taken the admin somewhere, and a new page starts on top
  useEffect(() => {
    setOpen(false);
    page.current.scrollTop = 0;
  }, [location.pathname]);

  const toggleSmall = () => {
    if (small) localStorage.removeItem(SMALL);
    else localStorage.setItem(SMALL, 'yes');
    setSmall(!small);
  };

  const showMenu = useCallback(() => {
    // drawn at once, so that the search box can take the focus
    flushSync(() => {
      setSmall(false);
      if (isPhone) setOpen(true);
    });
  }, [isPhone]);
  useShortcuts(trail, showMenu);

  const root = trail[0];
  // beside a record and its pages, not beside a form that needs the width
  const [, record] = /^((?:\/[\w-]+)+?\/\d+)(?!.*\/edit$)/.exec(location.pathname) || [];
  const list = trail.length > 1 && record && SIDE_LISTS[root.pathname];

  return (
    <TitleContext.Provider value={setTitle}>
      <PanelSlot.Provider value={slot}>
        <div
          className={`shell ${small && !isPhone ? 'menu-small' : ''} ${open ? 'menu-open' : ''}`}
        >
          <Menu
            current={activePage(root.pathname)}
            small={small && !isPhone}
            onToggle={isPhone ? undefined : toggleSmall}
            onOpen={showMenu}
          />
          <div className="desk">
            <nav className="path ui" aria-label={t('Path')}>
              {isPhone && (
                <button
                  type="button"
                  className="menu-button"
                  aria-label={t('Menu')}
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                >
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 7h16" />
                    <path d="M4 12h16" />
                    <path d="M4 17h16" />
                  </svg>
                </button>
              )}
              {trail.map(({ pathname, search }, i) =>
                i === trail.length - 1 ? (
                  <span key={pathname} aria-current="page">
                    {titleOf(pathname)}
                  </span>
                ) : (
                  [
                    <Link key={pathname} to={pathname + search}>
                      {titleOf(pathname)}
                    </Link>,
                    <span key={`${pathname}/`} className="slash" aria-hidden="true">
                      /
                    </span>
                  ]
                )
              )}
            </nav>
            <div className="cols" ref={setSlot}>
              {list && <SideList list={list} search={root.search} current={record} />}
              <main className="page" ref={page}>
                <Outlet />
              </main>
            </div>
          </div>
        </div>
      </PanelSlot.Provider>
    </TitleContext.Provider>
  );
};

export default Main;
