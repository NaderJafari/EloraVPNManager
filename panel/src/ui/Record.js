import { Button, Failed, Loading } from './kit';
import { t } from './i18n';

/** Shows what `useGet` answered: waiting, missing, failed, or the record itself. */
export const Loaded = ({ state, missing, back, children }) => {
  if (state.data) return children(state.data);
  if (state.missing)
    return (
      <div className="state">
        <h1>{missing}</h1>
        <p>{t('It may have been deleted, or the address is wrong.')}</p>
        <Button to={back}>{t('Open the list')}</Button>
      </div>
    );
  return state.failed ? <Failed onRetry={state.reload} /> : <Loading />;
};

/**
 * One record: the numbers and the actions first, what belongs to it beside them. `wide` gives the
 * first part most of the room, for a record with a list in `extra`.
 */
export const Record = ({ title, sub, big, body, actions, extra, wide, sections = [] }) => (
  <>
    <div className="top">
      <div>
        <h1>{title}</h1>
        {sub}
      </div>
    </div>
    <div className={wide ? 'record wide' : 'record'}>
      <div>
        {big && <div className="big">{big}</div>}
        {body}
        {actions && <div className="actions">{actions}</div>}
        {extra}
      </div>
      <div>
        {sections.filter(Boolean).map(([heading, content]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {content}
          </section>
        ))}
      </div>
    </div>
  </>
);
