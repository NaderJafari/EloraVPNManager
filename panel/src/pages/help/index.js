import { Fragment, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import { useLocalStorage } from 'hooks/useLocalStorage';
import { saveMe } from 'store/action/me';
import Gate, { LanguageSwitch } from 'ui/Gate';
import { setLanguage, useLanguage } from 'ui/i18n';
import { Button } from 'ui/kit';
import { useTitle } from 'ui/title';
import Article from './Article';
import { addressOf, homeOf, linkFor, loadManifest, loadPage } from './helpContent';

// Not in fa.json: the customer guide has a language of its own, beside that of the panel.
const WORDS = {
  en: {
    operators: 'Help',
    customers: 'Customer guide',
    pages: 'Pages',
    loading: 'Loading…',
    failed: 'Help could not be loaded',
    retry: 'Retry',
    notFound: 'Page not found',
    toList: 'Back to the first page',
    'getting-started': 'Getting started',
    'how-to': 'How to',
    reference: 'Reference',
    concepts: 'Concepts'
  },
  fa: {
    operators: 'راهنما',
    customers: 'راهنمای مشتری',
    pages: 'فهرست صفحه‌ها',
    loading: 'در حال بارگذاری…',
    failed: 'راهنما بارگذاری نشد',
    retry: 'تلاش دوباره',
    notFound: 'صفحه پیدا نشد',
    toList: 'رفتن به صفحهٔ اول',
    'getting-started': 'شروع کار',
    'how-to': 'انجام کارها',
    reference: 'مرجع',
    concepts: 'مفهوم‌ها'
  }
};

const HelpPages = ({ audience, lang, setLang }) => {
  const slug = useParams()['*'];
  const [manifest, setManifest] = useState(null);
  const [loaded, setLoaded] = useState({});
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const topRef = useRef();
  const contentRef = useRef();
  const lastPath = useRef();

  const words = WORDS[lang];
  const pages = manifest?.pages.filter((item) => item.audience === audience) ?? [];
  // checked against the list before loading: the server never answers "missing"
  const page = slug ? pages.find((item) => item.path === `${audience}/${slug}`) : pages[0];
  const path = page?.path;
  const text = loaded.path === path && loaded.lang === lang ? loaded.text : null;
  const types = audience === 'operators' ? [...new Set(pages.map((item) => item.type))] : [null];

  useEffect(() => {
    let current = true;
    loadManifest().then(
      (data) => current && setManifest(data),
      () => current && setFailed(true)
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!path) return undefined;
    let current = true; // a slow earlier answer must not replace a newer page
    setFailed(false);
    loadPage(lang, path).then(
      (data) => current && setLoaded({ lang, path, text: data }),
      () => current && setFailed(true)
    );
    return () => {
      current = false;
    };
  }, [lang, path, attempt]);

  useTitle(slug && page?.title[lang]);

  const shown = text !== null && path;
  useEffect(() => {
    if (!shown) return;
    if (lastPath.current && lastPath.current !== shown) {
      topRef.current.scrollIntoView();
      contentRef.current.focus({ preventScroll: true });
    }
    lastPath.current = shown;
  }, [shown]);

  const retry = () => {
    setFailed(false);
    setAttempt(attempt + 1);
  };

  const renderContent = () => {
    if (manifest && !page)
      return (
        <div className="state">
          <h2>{words.notFound}</h2>
          <Link className="link" to={homeOf(audience)}>
            {words.toList}
          </Link>
        </div>
      );
    if (failed)
      return (
        <div className="state" role="alert">
          <h2>{words.failed}</h2>
          <Button onClick={retry}>{words.retry}</Button>
        </div>
      );
    if (text === null) return <p role="status">{words.loading}</p>;
    return (
      <Article text={text} lang={lang} linkTo={(href) => linkFor(path, href, manifest.pages)} />
    );
  };

  return (
    <>
      <div className="top" ref={topRef}>
        <h1>{words[audience]}</h1>
        <LanguageSwitch value={lang} onChange={setLang} />
      </div>
      <Button kind="help-list" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
        {words.pages}
      </Button>
      <div className="help">
        <nav aria-label={words.pages} className={listOpen ? 'open' : undefined}>
          {types.map((type) => (
            <Fragment key={type}>
              {type && <h2>{words[type]}</h2>}
              <ul>
                {pages
                  .filter((item) => !type || item.type === type)
                  .map((item) => (
                    <li key={item.path}>
                      <Link
                        to={addressOf(item)}
                        aria-current={item === page ? 'page' : undefined}
                        onClick={() => setListOpen(false)}
                      >
                        {item.title[lang]}
                      </Link>
                    </li>
                  ))}
              </ul>
            </Fragment>
          ))}
        </nav>
        <div ref={contentRef} tabIndex={-1}>
          {renderContent()}
        </div>
      </div>
    </>
  );
};

// Customers have no profile: their browser remembers the language, and Persian comes first.
const CustomerGuide = () => {
  const [lang, setLang] = useLocalStorage('helpLang', 'fa', -1);
  return (
    <Gate wide lang={lang} dir={lang === 'fa' ? 'rtl' : 'ltr'}>
      <HelpPages audience="customers" lang={lang} setLang={setLang} />
    </Gate>
  );
};

const OperatorHelp = () => {
  const language = useLanguage();
  const dispatch = useDispatch();
  // the language of the whole panel; reading goes on when it cannot be saved
  const change = (next) => {
    setLanguage(next);
    dispatch(saveMe({ language: next })).catch(() => {});
  };
  return (
    <div className="ui">
      <HelpPages audience="operators" lang={language} setLang={change} />
    </div>
  );
};

const HelpPage = ({ audience }) =>
  audience === 'operators' ? <OperatorHelp /> : <CustomerGuide />;

export default HelpPage;
