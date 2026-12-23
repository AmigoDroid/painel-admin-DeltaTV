import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";
import { labelResponsiveTable } from "./responsive-table.js";

/* Até 700px o CSS já mostra toda tabela rotulada como cartões. Entre 701px e 1180px
   (tablet e celular deitado) depende do conteúdo: se a tabela couber, continua tabela;
   se for preciso rolar para o lado, vira cartões. Acima disso nada muda. */
const TABLET = "(min-width: 701px) and (max-width: 1180px)";

function useStackedTable() {
  const wrap = useRef(null);
  const measure = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    if (!window.matchMedia(TABLET).matches) {
      el.classList.remove("is-stacked");
      return;
    }
    if (!el.clientWidth) return; // aba ou modal ainda oculto
    el.classList.remove("is-stacked");
    if (el.scrollWidth > el.clientWidth + 1) el.classList.add("is-stacked");
  }, []);
  // A cada nova página/filtro o conteúdo muda de largura: mede de novo antes de pintar.
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    let width = -1;
    const observer = new ResizeObserver(([entry]) => {
      // Só a largura interessa; virar cartão muda a altura e não pode gerar nova medição.
      const next = Math.round(entry.contentRect.width);
      if (next === width) return;
      width = next;
      measure();
    });
    observer.observe(wrap.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);
  return wrap;
}

/** Moldura de tabela que nunca obriga a rolar a tela para o lado em celular e tablet.
 *  Recebe a <table> pronta e coloca em cada célula o título da coluna. */
export default function TableWrap({ children, className = "", ...rest }) {
  const wrap = useStackedTable();
  const content = Children.map(children, (table) =>
    isValidElement(table) && table.type === "table"
      ? cloneElement(
          table,
          undefined,
          labelResponsiveTable(table.props.children, {
            Children,
            isValidElement,
            cloneElement,
          }),
        )
      : table,
  );
  return (
    <div
      {...rest}
      ref={wrap}
      className={`table-wrap labeled-table-wrap ${className}`.trim()}
    >
      {content}
    </div>
  );
}
