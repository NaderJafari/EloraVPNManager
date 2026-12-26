import { lazy, Suspense } from 'react';
import { Button, Loading } from 'ui/kit';

// The help code did not download, as after an update. React.lazy remembers that, so only a reload
// can recover. Both languages: a customer may read this.
const HelpLoadFailed = () => (
  <div className="ui state" role="alert">
    <p lang="fa" dir="rtl">
      راهنما بارگذاری نشد. صفحه را دوباره باز کنید.
    </p>
    <p lang="en" dir="ltr">
      Help could not be loaded. Reload the page.
    </p>
    <Button kind="pri" onClick={() => window.location.reload()}>
      تلاش دوباره / Retry
    </Button>
  </div>
);

// on demand: the Markdown library is only needed here
const HelpPage = lazy(() => import('.').catch(() => ({ default: HelpLoadFailed })));

const LazyHelp = ({ audience }) => (
  <Suspense fallback={<Loading />}>
    <HelpPage audience={audience} />
  </Suspense>
);

export default LazyHelp;
