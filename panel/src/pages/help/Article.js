import Markdown from 'markdown-to-jsx';
import { Link } from 'react-router-dom';

const Pre = (props) => <pre {...props} dir="ltr" />;
const Code = (props) => <code {...props} dir="ltr" />;

const Table = (props) => (
  <div className="scroll">
    <table {...props} />
  </div>
);

const HelpLink = ({ href = '', linkTo, children }) => {
  const to = linkTo(href);
  return to ? (
    <Link to={to}>{children}</Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
};

const Article = ({ text, lang, linkTo }) => (
  <article className="article" lang={lang} dir={lang === 'fa' ? 'rtl' : 'ltr'}>
    <Markdown
      options={{
        disableParsingRawHTML: true,
        forceBlock: true,
        overrides: {
          a: { component: HelpLink, props: { linkTo } },
          pre: Pre,
          code: Code,
          table: Table,
          // the page around the article has the first heading
          h1: 'h2',
          h2: 'h3',
          h3: 'h4'
        }
      }}
    >
      {text}
    </Markdown>
  </article>
);

export default Article;
