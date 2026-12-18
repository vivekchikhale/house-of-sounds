import { useEffect, useRef, useState } from "react";

/**
 * House of Sounds' interface is a Svelte app (src/hos). It reads the address bar, the
 * screen and browser storage as it starts, so it is mounted in the browser only.
 */
export function HouseMount({ reset = false }: { reset?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    void import("@/hos/boot.js")
      .then(({ boot }) => boot(target, { reset }))
      .then((stop) => {
        if (cancelled) stop();
        else {
          dispose = stop;
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [reset]);

  return (
    <>
      {ready ? null : (
        <p className="hos-boot" role="status">
          <span className="hos-boot-wave" aria-hidden="true">
            <i /><i /><i /><i /><i />
          </span>
          <span>Opening your listening room</span>
        </p>
      )}
      <div id="app" ref={ref} />
    </>
  );
}
