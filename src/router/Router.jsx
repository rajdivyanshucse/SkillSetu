import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

const RouterContext = createContext({
  currentPath: '/',
  currentSearch: '',
  navigate: () => {},
});

const extractPathname = (rawPath) => {
  if (!rawPath || typeof rawPath !== 'string') return '/';
  const clean = rawPath.split('?')[0].split('#')[0];
  return clean || '/';
};

export const Router = ({ children }) => {
  const getPath = () => {
    if (typeof window === 'undefined') return '/';
    return window.location.pathname || '/';
  };

  const getSearch = () => {
    if (typeof window === 'undefined') return '';
    return window.location.search || '';
  };

  const [currentPath, setCurrentPath] = useState(getPath);
  const [currentSearch, setCurrentSearch] = useState(getSearch);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(getPath());
      setCurrentSearch(getSearch());
      window.scrollTo(0, 0);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((path) => {
    if (typeof window === 'undefined') return;
    const currentFull = `${window.location.pathname || '/'}${window.location.search || ''}`;
    if (path === currentFull) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', path);
    setCurrentPath(window.location.pathname || extractPathname(path));
    setCurrentSearch(window.location.search || '');
    window.scrollTo(0, 0);
  }, []);

  const value = useMemo(
    () => ({ currentPath, currentSearch, navigate }),
    [currentPath, currentSearch, navigate]
  );

  return (
    <RouterContext.Provider value={value}>
      {children}
    </RouterContext.Provider>
  );
};

export const useRouter = () => {
  const context = useContext(RouterContext);
  if (!context) {
    throw new Error('useRouter must be used within a Router');
  }
  return context;
};

export const Link = ({ href, to, children, className = '', activeClassName = '', onClick, ...props }) => {
  const { currentPath, navigate } = useRouter();
  const targetPath = to || href || '/';
  const isActive = currentPath === extractPathname(targetPath);

  const handleClick = (e) => {
    e.preventDefault();
    if (onClick) onClick(e);
    navigate(targetPath);
  };

  return (
    <a
      href={targetPath}
      onClick={handleClick}
      className={`${className} ${isActive ? activeClassName : ''}`}
      {...props}
    >
      {children}
    </a>
  );
};

export default Router;
