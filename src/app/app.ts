import { Component, OnInit, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PainelService } from './services/painel.service';
import { Mapa } from './components/mapa/mapa';
import { Serie } from './components/serie/serie';

@Component({
  selector: 'app-root',
  imports: [DecimalPipe, DatePipe, Mapa, Serie],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  protected readonly painel = inject(PainelService);

  ngOnInit(): void {
    this.painel.carregar();
  }

  protected escolherAno(valor: string | number): void {
    this.painel.anoSelecionado.set(Number(valor));
  }

  protected larguraRegiao(incidencia: number): number {
    const max = this.painel.regioesDoAno()[0]?.incidencia || 1;
    return (incidencia / max) * 100;
  }
}
