import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icon.js';

export function Sheet({
  title,
  children,
  close,
  actions,
  className = '',
  inactive = false,
}: {
  title: string;
  children: ReactNode | ((dismiss: () => void) => ReactNode);
  close?: (() => void) | undefined;
  actions?: ReactNode;
  className?: string;
  inactive?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    ref.current?.showModal();
    if (!ref.current?.querySelector('[autofocus]')) {
      const headings = ref.current?.querySelectorAll<HTMLElement>('h2');
      Array.from(headings ?? [])
        .find((heading) => heading.getClientRects().length > 0)
        ?.focus();
    }
    return () => {
      clearTimeout(timer.current);
      queueMicrotask(() => {
        if (
          opener?.isConnected &&
          opener.getClientRects().length > 0 &&
          !document.querySelector('dialog[open]')
        )
          opener.focus();
      });
    };
  }, []);
  const dismiss = () => {
    if (!close || closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close();
      return;
    }
    setClosing(true);
    timer.current = setTimeout(close, 120);
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      inert={inactive}
      aria-hidden={inactive || undefined}
      className={`sheet ${className} ${closing ? 'is-closing' : ''}`}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const dialog = ref.current;
        if (!dialog) return;
        const controls = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]',
          ),
        ).filter(
          (element) =>
            element.getClientRects().length > 0 && !element.closest('[inert]'),
        );
        const first = controls[0],
          last = controls.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            !controls.includes(document.activeElement as HTMLElement))
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div className="sheet-title">
        <h2 tabIndex={-1}>{title}</h2>
        {close && (
          <button
            type="button"
            className="icon-button"
            aria-label="Schliessen"
            onClick={dismiss}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      <div className="sheet-body">
        {typeof children === 'function' ? children(dismiss) : children}
      </div>
      {actions && <div className="sheet-actions">{actions}</div>}
    </dialog>
  );
}
