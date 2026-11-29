import { Children, cloneElement, isValidElement, useCallback, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from "react";

type LocationTuple = [string, (path: string) => void];

export function useLocation(): LocationTuple {
  const [location, setCurrent] = useState("/");

  useEffect(() => {
    const update = () => setCurrent(window.location.pathname);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  const setLocation = useCallback((path: string) => {
    window.history.pushState({}, "", path);
    setCurrent(path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, []);
  return [location, setLocation];
}

export function Link({
  href,
  asChild,
  children,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; asChild?: boolean; children: ReactNode }) {
  const [, setLocation] = useLocation();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setLocation(href);
  };
  const anchorProps = { ...props, href, onClick: handleClick };
  if (asChild) {
    const child = Children.only(children);
    if (!isValidElement(child)) return child;
    const anchorChild = child as ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
    const childProps = anchorChild.props;
    return cloneElement(anchorChild, {
      ...anchorProps,
      ...childProps,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        childProps.onClick?.(event);
        handleClick(event);
      },
    });
  }
  return <a {...anchorProps}>{children}</a>;
}

export function Redirect({ to }: { to: string }) {
  const [, setLocation] = useLocation();
  useEffect(() => setLocation(to), [setLocation, to]);
  return null;
}
