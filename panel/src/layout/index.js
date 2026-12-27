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
import { notifyError } from 'ui/kit';
import { SideList } from 'ui/List';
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

const HIDDEN = 'elora_menu_hidden';
const isPhone = () => Boolean(window.matchMedia?.('(max-width: 820px)').matches);

const SearchBox = () => {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        navigate(`/search?q=${encodeURIComponent(text.trim())}`);
        setText('');
      }}
    >
      <input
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

export const Menu = ({ current, onHide }) => {
  const waiting = useWork(60000).data?.total;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { role } = useMe();
  const groups = visibleGroups(role);

  // one group is open at a time: that of the page, until the admin opens another
  const home = groups.find(({ items }) => items.some(({ page }) => page === current))?.title;
  const [open, setOpen] = useState({ home, title: home });
  if (open.home !== home) setOpen({ home, title: home });

  const other = language() === 'fa' ? 'en' : 'fa';
  // the answer sets the language of the panel
  const switchLanguage = () => dispatch(saveMe({ language: other })).catch(notifyError);

  const logout = () => {
    clearSession();
    navigate('/login');
  };

  return (
    <nav className="menu ui" aria-label={t('Main')}>
      <div className="brand">
        <Mark />
        {t('Elora')}
      </div>
      <SearchBox />
      {groups.map(({ title, items }) => (
        <div key={items[0].page}>
          {title && (
            <h2>
              <button
                type="button"
                className={title === home ? 'home' : undefined}
                aria-expanded={title === open.title}
                onClick={() => setOpen({ home, title: title === open.title ? null : title })}
              >
                {t(title)}
              </button>
            </h2>
          )}
          <div className="group" hidden={Boolean(title) && title !== open.title}>
            {items.map((item) => (
              <Link
                key={item.page}
                to={`/${item.page}`}
                aria-current={item.page === current ? 'page' : undefined}
              >
                {t(item.title)}
                {item.page === 'waiting' && waiting > 0 && <b>{num(waiting)}</b>}
              </Link>
            ))}
          </div>
        </div>
      ))}
      <hr />
      <button type="button" onClick={switchLanguage} lang={other}>
        {other === 'fa' ? 'فارسی' : 'English'}
      </button>
      <button type="button" onClick={logout}>
        {t('Log out')}
      </button>
      <button type="button" onClick={onHide}>
        {t('Hide menu')}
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
      if (isTyping(event) || document.querySelector('.panel, dialog[open], [role=dialog]')) return;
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
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN) === 'yes');
  const [open, setOpen] = useState(false);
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

  const hide = (value) => {
    setHidden(value);
    if (value) localStorage.setItem(HIDDEN, 'yes');
    else localStorage.removeItem(HIDDEN);
  };
  const toggleMenu = () => {
    if (isPhone()) setOpen(!open);
    else hide(false);
  };

  const showMenu = useCallback(() => {
    // drawn at once, so that the search box can take the focus
    flushSync(() => {
      setHidden(false);
      if (isPhone()) setOpen(true);
    });
  }, []);
  useShortcuts(trail, showMenu);

  const root = trail[0];
  // beside a record and its pages, not beside a form that needs the width
  const [, record] = /^((?:\/[\w-]+)+?\/\d+)(?!.*\/edit$)/.exec(location.pathname) || [];
  const list = trail.length > 1 && record && SIDE_LISTS[root.pathname];

  return (
    <TitleContext.Provider value={setTitle}>
      <PanelSlot.Provider value={slot}>
        <div className={`shell ${hidden ? 'menu-off' : ''} ${open ? 'menu-open' : ''}`}>
          <Menu current={activePage(root.pathname)} onHide={() => hide(true)} />
          <div className="desk">
            <nav className="path ui" aria-label={t('Path')}>
              <button
                type="button"
                className="menu-button"
                aria-expanded={open}
                onClick={toggleMenu}
              >
                {t('Menu')}
              </button>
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
