import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { L, closeModal, openModal, setState, useStore, type MenuItem } from '../state/store';

export function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={wide ? 'modal wide' : 'modal'} role="dialog">
        <header>
          <h2>{title}</h2>
          <button className="ghost" onClick={onClose} aria-label="close">✕</button>
        </header>
        {children}
      </div>
    </div>
  );
}

function TextPrompt({ title, initial, hint, done }: { title: string; initial: string; hint?: string; done: (v: string | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <Modal title={title} onClose={() => done(null)}>
      <form onSubmit={(e) => { e.preventDefault(); done(value.trim()); }}>
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.target.select()} />
        {hint && <p className="hint">{hint}</p>}
        <footer>
          <button type="button" onClick={() => done(null)}>{L('取消', 'Cancel')}</button>
          <button type="submit" className="primary">{L('确定', 'OK')}</button>
        </footer>
      </form>
    </Modal>
  );
}

export function askText(title: string, initial = '', hint?: string): Promise<string | null> {
  return new Promise((resolve) => {
    const done = (v: string | null) => {
      closeModal();
      resolve(v);
    };
    openModal(() => <TextPrompt title={title} initial={initial} hint={hint} done={done} />);
  });
}

export function choose<T extends string>(title: string, message: string, options: { id: T; label: string; primary?: boolean }[]): Promise<T | null> {
  return new Promise((resolve) => {
    const done = (v: T | null) => {
      closeModal();
      resolve(v);
    };
    openModal(() => (
      <Modal title={title} onClose={() => done(null)}>
        <p>{message}</p>
        <footer>
          <button onClick={() => done(null)}>{L('取消', 'Cancel')}</button>
          {options.map((o) => (
            <button key={o.id} className={o.primary ? 'primary' : ''} onClick={() => done(o.id)}>{o.label}</button>
          ))}
        </footer>
      </Modal>
    ));
  });
}

export const confirmAction = async (title: string, message: string, label: string) =>
  (await choose(title, message, [{ id: 'ok', label, primary: true }])) === 'ok';

/** Opens beside its parent item and shifts up as far as needed to stay on screen. */
function Submenu({ items }: { items: MenuItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const over = r.bottom - (innerHeight - 8);
    if (over > 0) el.style.top = `${-5 - Math.min(over, r.top - 8)}px`;
  }, []);
  return (
    <div className="submenu" ref={ref}>
      <MenuList items={items} />
    </div>
  );
}

function MenuList({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {items.map((item, i) => {
        if (item.separator) return <hr key={i} />;
        if (item.swatches) {
          return (
            <div className="swatches" key={i}>
              {item.swatches.colors.map((c) => (
                <button key={c} style={{ background: c }} onClick={() => { item.swatches!.pick(c); setState({ menu: null }); }} />
              ))}
              <input type="color" title={L('自定义颜色', 'Custom colour')} onChange={(e) => item.swatches!.pick(e.target.value)} />
              <button className="reset" onClick={() => { item.swatches!.pick(undefined); setState({ menu: null }); }}>{L('默认', 'Default')}</button>
            </div>
          );
        }
        return (
          <div key={i} onPointerEnter={() => setOpen(i)}>
            <button
              className="item"
              onClick={() => {
                if (item.children) return setOpen(i);
                setState({ menu: null });
                item.action?.();
              }}
            >
              <span className="check">{item.checked ? '✓' : ''}</span>
              <span>{item.label}</span>
              <span className="arrow">{item.children ? '›' : ''}</span>
            </button>
            {item.children && open === i && <Submenu items={item.children} />}
          </div>
        );
      })}
    </>
  );
}

/** Clicks that were spent on closing a context menu, so the editor can ignore them. */
export const menuDismissals = new WeakSet<Event>();

export function ContextMenu() {
  const menu = useStore((s) => s.menu);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({ x: Math.min(menu.x, innerWidth - r.width - 8), y: Math.max(8, Math.min(menu.y, innerHeight - r.height - 8)) });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      if (e.button === 0) menuDismissals.add(e);
      setState({ menu: null });
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [menu]);

  if (!menu) return null;
  return (
    <div className={`menu ${pos.x > innerWidth - 420 ? 'flip' : ''}`} ref={ref} style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}>
      <MenuList items={menu.items} />
    </div>
  );
}
