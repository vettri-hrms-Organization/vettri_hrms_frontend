import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { homeApi } from '../../api/endpoints/home';
import { useT } from '../../i18n/LanguageContext';
import './product-tour.css';

// A short spotlight tour of the app shell. In-house (no tour library): each stop points at an element that is
// already on screen; stops whose element is missing or hidden (other roles, collapsed menu, mobile) are skipped.
export const TOUR_STOPS = [
  { target: 'a[href="/onboarding"]', title: 'Workspace Setup', body: 'Your setup checklist lives here. Come back any time to finish a step you skipped.' },
  { target: 'a[href="/employees"]', title: 'Employees', body: 'Every employee record in one place. Add people one by one or import them all from Excel.' },
  { target: 'a[href="/settings/users"]', title: 'Users & Roles', body: 'Give your HR team and managers their own logins. They see the full HR menus for attendance, leave and payroll.' },
  { target: 'a[href="/attendance"]', title: 'Attendance', body: 'See who is in today, late arrivals and attendance exceptions.' },
  { target: 'a[href="/leave"]', title: 'Leave', body: 'Apply for leave, check balances and approve your team\'s requests.' },
  { target: '.vettri-command-trigger', title: 'Search anything', body: 'Press Ctrl + K to jump to any employee, page or action without hunting through menus.' },
  { target: '.vettri-ask-trigger', title: 'Ask Vettri', body: 'Stuck? Ask in plain words, like "How do I run payroll?" or "Who is on leave today?"' },
  { target: '[aria-label="Notifications"]', title: 'Notifications', body: 'Approvals waiting for you and important updates show up here.' },
  { target: '[aria-label="Account menu"]', title: 'Help is always here', body: 'Open this menu for Help & support, or choose "Take the tour" to see this again.' },
];

function isVisible(element) {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(element);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

/** The stops that can be shown right now, in order. */
export function availableStops(stops = TOUR_STOPS, root = document) {
  return stops.filter((stop) => isVisible(root.querySelector(stop.target)));
}

const GAP = 14;
const CARD_WIDTH = 320;

function placeCard(rect, cardHeight) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampX = (x) => Math.max(12, Math.min(x, vw - CARD_WIDTH - 12));
  const clampY = (y) => Math.max(12, Math.min(y, vh - cardHeight - 12));
  if (!rect) return { left: clampX((vw - CARD_WIDTH) / 2), top: clampY((vh - cardHeight) / 2), side: 'center' };
  if (rect.right + GAP + CARD_WIDTH <= vw - 12) return { left: rect.right + GAP, top: clampY(rect.top + rect.height / 2 - cardHeight / 2), side: 'right' };
  if (rect.bottom + GAP + cardHeight <= vh - 12) return { left: clampX(rect.left + rect.width / 2 - CARD_WIDTH / 2), top: rect.bottom + GAP, side: 'bottom' };
  if (rect.top - GAP - cardHeight >= 12) return { left: clampX(rect.left + rect.width / 2 - CARD_WIDTH / 2), top: rect.top - GAP - cardHeight, side: 'top' };
  return { left: clampX(rect.left - GAP - CARD_WIDTH), top: clampY(rect.top), side: 'left' };
}

/**
 * Mounted once in the app shell. Starts on the `vettri:tour` window event (see startProductTour) or when
 * `autoStart` turns true. Finishing or skipping marks the tour done on the server so it does not come back.
 */
export default function ProductTour({ autoStart = false, stops: stopList = TOUR_STOPS }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [stops, setStops] = useState(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [cardHeight, setCardHeight] = useState(180);
  const cardRef = useRef(null);
  const nextRef = useRef(null);
  const startedRef = useRef(false);

  const start = useCallback(() => {
    const found = availableStops(stopList);
    if (!found.length) return;
    setIndex(0);
    setStops(found);
  }, [stopList]);

  const finish = useCallback(() => {
    setStops(null);
    homeApi.setTourCompleted(true)
      .then((state) => queryClient.setQueryData(['home-onboarding'], state))
      .catch(() => { /* not critical: the tour may simply be offered again */ });
  }, [queryClient]);

  useEffect(() => {
    window.addEventListener('vettri:tour', start);
    return () => window.removeEventListener('vettri:tour', start);
  }, [start]);

  useEffect(() => {
    if (!autoStart || startedRef.current) return undefined;
    // Let the shell finish laying out (sidebar, top bar) before measuring.
    const timer = window.setTimeout(() => { startedRef.current = true; start(); }, 600);
    return () => window.clearTimeout(timer);
  }, [autoStart, start]);

  const stop = stops?.[index];

  // Follow the highlighted element as the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!stop) return undefined;
    const element = document.querySelector(stop.target);
    element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = document.querySelector(stop.target);
        setRect(isVisible(el) ? el.getBoundingClientRect() : null);
        if (cardRef.current) setCardHeight(cardRef.current.offsetHeight || 180);
      });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [stop]);

  useEffect(() => {
    if (stop) nextRef.current?.focus();
  }, [stop]);

  useEffect(() => {
    if (!stops) return undefined;
    function onKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); finish(); }
      if (event.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, stops.length - 1));
      if (event.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stops, finish]);

  if (!stop) return null;
  const last = index === stops.length - 1;
  const place = placeCard(rect, cardHeight);
  const pad = 6;

  return createPortal(
    <div className="hz-tour" data-testid="product-tour">
      <div className={`hz-tour__backdrop${rect ? '' : ' hz-tour__backdrop--dim'}`} aria-hidden="true" />
      {rect && (
        <div
          className="hz-tour__spotlight"
          aria-hidden="true"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
        />
      )}
      <div
        ref={cardRef}
        className={`hz-tour__card hz-tour__card--${place.side}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hz-tour-title"
        aria-describedby="hz-tour-body"
        style={{ top: place.top, left: place.left, width: CARD_WIDTH }}
      >
        <div className="hz-tour__head">
          <span className="hz-tour__count">{index + 1} / {stops.length}</span>
          <button type="button" className="hz-tour__close" onClick={finish} aria-label={t('Close tour')}><X size={16} /></button>
        </div>
        <h2 id="hz-tour-title" className="hz-tour__title">{t(stop.title)}</h2>
        <p id="hz-tour-body" className="hz-tour__body">{t(stop.body)}</p>
        <div className="hz-tour__dots" aria-hidden="true">
          {stops.map((s, i) => <span key={s.target} className={i === index ? 'is-active' : ''} />)}
        </div>
        <div className="hz-tour__actions">
          <button type="button" className="btn btn-link btn-sm px-0" onClick={finish}>{t('Skip tour')}</button>
          <div className="d-flex gap-2">
            {index > 0 && (
              <button type="button" className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1" onClick={() => setIndex(index - 1)}>
                <ArrowLeft size={14} aria-hidden="true" /> {t('Back')}
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              className="btn btn-primary btn-sm d-inline-flex align-items-center gap-1"
              onClick={() => (last ? finish() : setIndex(index + 1))}
            >
              {last ? t('Got it') : <>{t('Next')} <ArrowRight size={14} aria-hidden="true" /></>}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
