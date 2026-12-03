import { Component, ElementRef, OnDestroy, afterNextRender, effect, input, output, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import * as d3 from 'd3';
import { TotalAno } from '../../models';

/** Barras com os casos confirmados por ano. Clicar numa barra escolhe o ano. */
@Component({
  selector: 'app-serie',
  imports: [DecimalPipe],
  template: `
    <div class="caixa" #caixa>
      <svg #svg role="img" aria-label="Casos confirmados de dengue em Goiás por ano"></svg>
      @if (dica(); as d) {
        <div class="dica" [style.left.px]="d.x" [style.top.px]="d.y">
          <strong>{{ d.total.ano }}</strong>
          <div>{{ d.total.confirmados | number: '1.0-0' : 'pt-BR' }} confirmados</div>
          <span>{{ d.total.incidencia | number: '1.1-1' : 'pt-BR' }} por 100 mil ·
            {{ d.total.obitos | number: '1.0-0' : 'pt-BR' }} óbitos</span>
        </div>
      }
    </div>
  `,
  styles: `
    .caixa { position: relative; min-height: 260px; }
    svg { display: block; width: 100%; height: auto; overflow: visible; }
    .dica { position: absolute; pointer-events: none; background: var(--popover); border: 1px solid var(--border);
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.15); border-radius: 8px; padding: 8px 10px; font-size: 12px; line-height: 1.45; z-index: 2; white-space: nowrap; }
    .dica strong { display: block; }
    .dica span { color: var(--muted); }
  `,
})
export class Serie implements OnDestroy {
  readonly totais = input.required<TotalAno[]>();
  readonly anoSelecionado = input<number | null>(null);
  readonly escolherAno = output<number>();

  private caixa = viewChild.required<ElementRef<HTMLDivElement>>('caixa');
  private svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private largura = signal(0);
  private observer?: ResizeObserver;
  readonly dica = signal<{ x: number; y: number; total: TotalAno } | null>(null);

  constructor() {
    afterNextRender(() => {
      this.observer = new ResizeObserver(([e]) => this.largura.set(Math.round(e.contentRect.width)));
      this.observer.observe(this.caixa().nativeElement);
    });
    effect(() => this.desenhar(this.totais(), this.anoSelecionado(), this.largura()));
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  private desenhar(totais: TotalAno[], selecionado: number | null, w: number): void {
    if (!w || !totais.length) return;
    const h = 260;
    const fmt = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['R$', ''] }).format(',d');
    const rotulo = (v: d3.NumberValue) => (+v >= 1000 ? `${fmt(+v / 1000)} mil` : fmt(+v));

    const svg = d3.select(this.svg().nativeElement).attr('viewBox', `0 0 ${w} ${h}`);
    svg.selectAll('*').remove();

    const y = d3.scaleLinear().domain([0, d3.max(totais, (t) => t.confirmados) ?? 1]).nice().range([h - 24, 8]);
    const eixoY = svg.append('g').attr('class', 'eixo').call(d3.axisLeft(y).ticks(4).tickSize(0).tickFormat(rotulo));
    let margem = 0;
    eixoY.selectAll<SVGTextElement, unknown>('text').each(function () {
      margem = Math.max(margem, this.getComputedTextLength());
    });
    margem = Math.ceil(margem) + 10;
    eixoY.attr('transform', `translate(${margem},0)`).select('.domain').remove();
    svg
      .append('g')
      .attr('transform', `translate(${margem},0)`)
      .call(d3.axisLeft(y).ticks(4).tickSize(-(w - margem)).tickFormat(() => ''))
      .call((g) => g.select('.domain').remove())
      .selectAll('line')
      .style('stroke', 'var(--grid)');

    const x = d3.scaleBand<number>().domain(totais.map((t) => t.ano)).range([margem, w]).padding(0.2);
    const cada = Math.ceil(totais.length / Math.max(2, Math.floor((w - margem) / 44)));
    svg
      .append('g')
      .attr('class', 'eixo')
      .attr('transform', `translate(0,${h - 24})`)
      .call(d3.axisBottom(x).tickSize(0).tickPadding(6)
        .tickValues(totais.map((t) => t.ano).filter((a, i) => i % cada === 0 || a === selecionado)))
      .select('.domain').style('stroke', 'var(--grid)');
    svg.selectAll('.eixo text').style('fill', 'var(--muted)').style('font-size', '12px');

    svg
      .append('g')
      .selectAll('rect')
      .data(totais)
      .join('rect')
      .attr('x', (t) => x(t.ano)!)
      .attr('width', x.bandwidth())
      .attr('y', (t) => y(t.confirmados))
      .attr('height', (t) => y(0) - y(t.confirmados))
      .attr('rx', 2)
      .style('fill', (t) => (t.ano === selecionado ? 'var(--accent)' : 'var(--muted-bar)'))
      .style('cursor', 'pointer')
      .on('pointermove', (event: PointerEvent, t) => {
        const [px, py] = d3.pointer(event, this.caixa().nativeElement);
        this.dica.set({ x: Math.min(px + 12, w - 200), y: Math.max(0, py - 60), total: t });
      })
      .on('pointerleave', () => this.dica.set(null))
      .on('click', (_e, t) => this.escolherAno.emit(t.ano));
  }
}
