import { createContext, useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const TitleContext = createContext(() => {});

/** Names the open page in the path at the top. */
export const useTitle = (title) => {
  const setTitle = useContext(TitleContext);
  const { pathname } = useLocation();
  useEffect(() => {
    if (title) setTitle(pathname, title);
  }, [pathname, title, setTitle]);
};
