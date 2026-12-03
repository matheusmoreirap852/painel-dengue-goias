import { Component, ElementRef, OnDestroy, afterNextRender, effect, input, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import * as d3 from 'd3';
import type { FeatureCollection, Feature } from 'geojson';
import { LinhaMunicipio } from '../../models';

interface Faixa {
  rotulo: string;
  zero: boolean;
  opacidade: number;
  municipios: number;
  pct: number;
}

/** Mapa coroplético de Goiás: cada município pintado pela incidência de dengue. */
@Component({
  selector: 'app-mapa',
  imports: [DecimalPipe],
  template: `
    <ul class="legenda" aria-label="Faixas de incidência por 100 mil habitantes">
      @for (f of faixas(); track f.rotulo) {
        <li>
          <span class="sw" [class.zero]="f.zero" [style.opacity]="f.zero ? 1 : f.opacidade"></span>
          <span class="faixa">{{ f.rotulo }}</span>
          <span class="qtd">{{ f.municipios }} mun. · {{ f.pct | number: '1.0-0' : 'pt-BR' }}%</span>
        </li>
      }
    </ul>
    <div class="caixa" #caixa>
      <svg #svg role="img" aria-label="Mapa de Goiás com a incidência de dengue por município"></svg>
      @if (dica(); as d) {
        <div class="dica" [style.left.px]="d.x" [style.top.px]="d.y">
          <strong>{{ d.linha.municipio }}</strong>
          <div>{{ d.linha.incidencia | number: '1.1-1' : 'pt-BR' }} por 100 mil</div>
          <span>{{ d.linha.confirmados | number : '1.0-0' : 'pt-BR' }} confirmados ·
            {{ d.linha.populacao | number : '1.0-0' : 'pt-BR' }} hab.</span>
          <span class="reg">{{ d.linha.regiaoIntermediaria }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .caixa { position: relative; min-height: 320px; }
    svg { display: block; width: 100%; height: auto; }
    .legenda { list-style: none; padding: 0; margin: 0 0 10px; display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 6px 12px; font-size: 12px; }
    .legenda li { display: flex; flex-direction: column; gap: 2px; }
    .faixa { font-variant-numeric: tabular-nums; }
    .qtd { color: var(--muted); font-variant-numeric: tabular-nums; }
    .sw { display: inline-block; width: 100%; max-width: 64px; height: 10px; border-radius: 2px; background: var(--accent); }
    .sw.zero { background: var(--panel); border: 1px solid var(--border); }
    .dica { position: absolute; pointer-events: none; background: var(--popover); border: 1px solid var(--border);
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.15); border-radius: 8px; padding: 8px 10px; font-size: 12px; line-height: 1.45; max-width: 230px; z-index: 2; }
    .dica strong { display: block; }
    .dica span { display: block; color: var(--muted); }
  `,
})
export class Mapa implements OnDestroy {
  readonly malha = input.required<FeatureCollection>();
  readonly linhas = input.required<LinhaMunicipio[]>();

  private caixa = viewChild.required<ElementRef<HTMLDivElement>>('caixa');
  private svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private largura = signal(0);
  private observer?: ResizeObserver;

  /** Opacidade da cor de cada faixa, da mais clara para a mais escura. */
  static readonly OPACIDADES = [0.3, 0.5, 0.75, 1];
  readonly faixas = signal<Faixa[]>([]);
  readonly dica = signal<{ x: number; y: number; linha: LinhaMunicipio } | null>(null);

  constructor() {
    afterNextRender(() => {
      this.observer = new ResizeObserver(([e]) => this.largura.set(Math.round(e.contentRect.width)));
      this.observer.observe(this.caixa().nativeElement);
    });
    effect(() => this.desenhar(this.malha(), this.linhas(), this.largura()));
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  private desenhar(malha: FeatureCollection, linhas: LinhaMunicipio[], largura: number): void {
    if (!largura) return;
    const porCodigo = new Map(linhas.map((l) => [l.codIbge, l]));
    const valores = linhas.map((l) => l.incidencia).filter((v) => v > 0).sort(d3.ascending);
    // 4 faixas de mesmo tamanho até o percentil 95; a última fica aberta ("acima de").
    // O percentil 95 evita que um município fora da curva deixe o resto do mapa claro.
    const max = d3.quantile(valores, 0.95) || d3.max(valores) || 1;
    const cortes = [0.25, 0.5, 0.75].map((f) => max * f);
    const faixaDe = (v: number) => d3.bisectLeft(cortes, v);
    const total = linhas.length || 1;
    const contagem = [0, 0, 0, 0];
    let semCasos = 0;
    for (const l of linhas) {
      if (l.incidencia > 0) contagem[faixaDe(l.incidencia)]++;
      else semCasos++;
    }
    const fmt = (v: number) => Math.round(v).toLocaleString('pt-BR');
    const rotulos = [`até ${fmt(cortes[0])}`, `${fmt(cortes[0])} a ${fmt(cortes[1])}`,
      `${fmt(cortes[1])} a ${fmt(cortes[2])}`, `acima de ${fmt(cortes[2])}`];
    this.faixas.set([
      { rotulo: 'sem casos', zero: true, opacidade: 1, municipios: semCasos, pct: (semCasos / total) * 100 },
      ...rotulos.map((rotulo, i) => ({
        rotulo, zero: false, opacidade: Mapa.OPACIDADES[i], municipios: contagem[i], pct: (contagem[i] / total) * 100,
      })),
    ]);
    const opacidade = (v: number) => Mapa.OPACIDADES[faixaDe(v)];

    // Projeção plana: em latitudes de Goiás a distorção é pequena e evita problemas de orientação dos polígonos.
    // fitWidth existe no d3-geo, mas falta na tipagem de GeoIdentityTransform.
    const identidade = d3.geoIdentity().reflectY(true) as d3.GeoIdentityTransform & {
      fitWidth(w: number, o: FeatureCollection): d3.GeoIdentityTransform;
    };
    const proj = identidade.fitWidth(largura, malha);
    const path = d3.geoPath(proj);
    const altura = Math.ceil(path.bounds(malha)[1][1]) + 2;
    const linhaDe = (f: Feature) => porCodigo.get(String(f.properties?.['codarea']));

    const svg = d3.select(this.svg().nativeElement).attr('viewBox', `0 0 ${largura} ${altura}`);
    svg
      .selectAll<SVGPathElement, Feature>('path')
      .data(malha.features)
      .join('path')
      .attr('d', path)
      .attr('class', 'mun')
      .style('stroke', 'var(--bg)')
      .style('stroke-width', 0.5)
      .style('cursor', 'pointer')
      .style('fill', (f) => ((linhaDe(f)?.incidencia ?? 0) > 0 ? 'var(--accent)' : 'var(--panel)'))
      .style('fill-opacity', (f) => {
        const v = linhaDe(f)?.incidencia ?? 0;
        return v > 0 ? opacidade(v) : 1;
      })
      .on('pointermove pointerdown', (event: PointerEvent, f) => {
        const linha = linhaDe(f);
        if (!linha) return;
        const [x, y] = d3.pointer(event, this.caixa().nativeElement);
        this.dica.set({ x: Math.min(x + 12, largura - 230), y: y + 12, linha });
        d3.select(event.currentTarget as SVGPathElement).style('stroke', 'var(--fg)').style('stroke-width', 1.2).raise();
      })
      .on('pointerleave', (event: PointerEvent) => {
        this.dica.set(null);
        d3.select(event.currentTarget as SVGPathElement).style('stroke', 'var(--bg)').style('stroke-width', 0.5);
      });
  }
}
