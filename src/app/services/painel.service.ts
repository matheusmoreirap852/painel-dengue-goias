import { Injectable, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import type { FeatureCollection } from 'geojson';
import { IbgeService } from './ibge.service';
import { SesService } from './ses.service';
import { LinhaMunicipio, TotalAno, TotalRegiao } from '../models';

const por100mil = (casos: number, pop: number) => (pop ? Math.round((casos / pop) * 1e6) / 10 : 0);

/**
 * Cruza SES-GO e IBGE pelo código do município.
 * A SES usa o código IBGE de 6 dígitos; o IBGE usa 7 (o último é verificador).
 * O cruzamento usa os 6 primeiros dígitos do código do IBGE.
 */
@Injectable({ providedIn: 'root' })
export class PainelService {
  private ibge = inject(IbgeService);
  private ses = inject(SesService);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly linhas = signal<LinhaMunicipio[]>([]);
  readonly malha = signal<FeatureCollection | null>(null);
  readonly atualizadoEm = signal<string | null>(null);
  readonly anoSelecionado = signal<number | null>(null);

  readonly anos = computed(() => [...new Set(this.linhas().map((l) => l.ano))].sort((a, b) => b - a));

  readonly totaisPorAno = computed<TotalAno[]>(() => {
    const porAno = new Map<number, LinhaMunicipio[]>();
    for (const l of this.linhas()) porAno.set(l.ano, [...(porAno.get(l.ano) ?? []), l]);
    const anos = [...porAno.keys()].sort((a, b) => a - b);
    return anos.map((ano, i) => {
      const ls = porAno.get(ano)!;
      const soma = (k: keyof LinhaMunicipio) => ls.reduce((t, l) => t + (l[k] as number), 0);
      const confirmados = soma('confirmados');
      const anterior = i > 0 ? porAno.get(anos[i - 1])!.reduce((t, l) => t + l.confirmados, 0) : null;
      return {
        ano,
        notificados: soma('notificados'),
        confirmados,
        graves: soma('graves'),
        obitos: soma('obitos'),
        incidencia: por100mil(confirmados, soma('populacao')),
        variacaoPct: anterior ? Math.round(((confirmados - anterior) / anterior) * 1000) / 10 : null,
      };
    });
  });

  readonly totalDoAno = computed(() => this.totaisPorAno().find((t) => t.ano === this.anoSelecionado()) ?? null);

  /** Municípios no ano escolhido, da maior incidência para a menor. */
  readonly municipiosDoAno = computed(() =>
    this.linhas()
      .filter((l) => l.ano === this.anoSelecionado())
      .sort((a, b) => b.incidencia - a.incidencia || b.confirmados - a.confirmados),
  );

  readonly regioesDoAno = computed<TotalRegiao[]>(() => {
    const grupos = new Map<string, LinhaMunicipio[]>();
    for (const l of this.municipiosDoAno()) grupos.set(l.regiaoIntermediaria, [...(grupos.get(l.regiaoIntermediaria) ?? []), l]);
    return [...grupos.entries()]
      .map(([regiao, ls]) => {
        const confirmados = ls.reduce((t, l) => t + l.confirmados, 0);
        const populacao = ls.reduce((t, l) => t + l.populacao, 0);
        return { regiao, municipios: ls.length, confirmados, populacao, incidencia: por100mil(confirmados, populacao) };
      })
      .sort((a, b) => b.incidencia - a.incidencia);
  });

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    forkJoin({
      municipios: this.ibge.municipios(),
      populacao: this.ibge.populacao2022(),
      malha: this.ibge.malhaMunicipal(),
      ses: this.ses.casosDengue(),
    }).subscribe({
      next: ({ municipios, populacao, malha, ses }) => {
        const anos = [...new Set(ses.registros.map((r) => r.ano))];
        const porChave = new Map(ses.registros.map((r) => [`${r.cod6}|${r.ano}`, r]));
        const linhas: LinhaMunicipio[] = [];
        for (const m of municipios) {
          const codIbge = String(m.id);
          const pop = populacao.get(codIbge) ?? 0;
          for (const ano of anos) {
            const r = porChave.get(`${codIbge.slice(0, 6)}|${ano}`);
            const confirmados = r?.confirmados ?? 0;
            linhas.push({
              codIbge,
              municipio: m.nome,
              microrregiao: m.microrregiao?.nome ?? '',
              regiaoIntermediaria: m['regiao-imediata']?.['regiao-intermediaria']?.nome ?? '',
              populacao: pop,
              ano,
              notificados: r?.notificados ?? 0,
              confirmados,
              graves: r?.graves ?? 0,
              obitos: r?.obitos ?? 0,
              incidencia: por100mil(confirmados, pop),
            });
          }
        }
        this.linhas.set(linhas);
        this.malha.set(malha);
        this.atualizadoEm.set(ses.atualizadoEm);
        this.anoSelecionado.set(Math.max(...anos));
        this.carregando.set(false);
      },
      error: (e) => {
        console.error(e);
        this.erro.set('Não foi possível carregar os dados do IBGE ou da SES. Tente de novo em instantes.');
        this.carregando.set(false);
      },
    });
  }
}
