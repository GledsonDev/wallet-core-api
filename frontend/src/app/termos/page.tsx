'use client';

import {
  Award,
  CreditCard,
  FileText,
  Landmark,
  Scale,
  Send,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { LegalPageLayout, LegalTocItem } from '@/components/LegalPageLayout';

const TOC: LegalTocItem[] = [
  { id: 'abertura', label: '1. Objeto, elegibilidade e abertura de conta' },
  { id: 'conta-pix', label: '2. Conta corrente, Pix e TED' },
  { id: 'cheque-especial', label: '3. Cheque Especial e Adiantamento a Depositante' },
  { id: 'cartoes', label: '4. Cartões Visa, faturas e rotativo' },
  { id: 'credito', label: '5. Empréstimos, financiamentos e antecipação' },
  { id: 'investimentos', label: '6. Investimentos, liquidez e tributação' },
  { id: 'rewards-seguros', label: '7. Samsung Rewards, DragonPass e Seguros' },
  { id: 'encerramento', label: '8. Deveres, encerramento, SAC e foro' },
];

export default function TermsPage() {
  return (
    <LegalPageLayout
      badge="Contrato de Conta Digital e Serviços"
      title="Termos e Condições Gerais de Uso"
      subtitle="Estes Termos regem a abertura e movimentação da Conta Digital, emissão e uso de Cartões Visa, operações de Pix e TED, produtos de Crédito, Investimentos, Seguros e programas de benefícios oferecidos pelo 999 - Banco Samsung Brasil S.A. na plataforma Samsung Wallet."
      versionLabel="Condições Gerais v2.0"
      updatedAt="28/12/2026"
      toc={TOC}
    >
      {/* 1. Abertura */}
      <section id="abertura" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <UserCheck size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">1. Objeto, elegibilidade e abertura de conta</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          1.1. A abertura de conta digital na <strong>Samsung Wallet</strong> (<strong>999 - Banco Samsung Brasil S.A.</strong>) é destinada exclusivamente a pessoas físicas maiores de <strong>18 (dezoito) anos</strong>, residentes no Brasil e com inscrição regular no CPF perante a Receita Federal.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          1.2. Concluída a validação cadastral, são atribuídos individualmente os dados bancários da conta (<strong>Banco 999</strong>, <strong>Agência 0001</strong> e <strong>número de conta com dígito verificador</strong>). O titular compromete-se a fornecer informações verídicas e mantê-las atualizadas em <strong>Dados Cadastrais</strong> (endereço, renda, profissão, bens e contatos), nos termos da regulamentação do Banco Central.
        </p>
      </section>

      {/* 2. Conta e Pix */}
      <section id="conta-pix" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Send size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">2. Movimentação da conta, Pix e TED</h2>
        </div>

        <ul className="space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li><strong>2.1. Pix 24/7:</strong> transferências Pix por chave, QR Code, Copia e Cola ou Agência e Conta são gratuitas para pessoas físicas e liquidadas em tempo real, todos os dias do ano. A chave Pix CPF vincula-se exclusivamente ao CPF do próprio titular.</li>
          <li><strong>2.2. Conferência obrigatória:</strong> antes de autorizar qualquer transferência, o cliente deve conferir cuidadosamente o nome, CPF mascarado e instituição do recebedor exibidos via consulta DICT. Operações confirmadas com senha e SToken são irrevogáveis, salvo hipóteses previstas no Mecanismo Especial de Devolução (MED).</li>
          <li><strong>2.3. TED e Transferência no Crédito:</strong> transferências via TED seguem a grade de dias úteis bancários. Quando o cliente optar por financiar Pix ou transferência no <strong>Cartão de Crédito</strong>, incidirão juros remuneratórios, IOF e CET previamente demonstrados na tela de revisão antes da confirmação.</li>
          <li><strong>2.4. Extrato e Lançamentos Futuros:</strong> o extrato exibe movimentações efetivadas e projeções em tempo real de créditos/débitos futuros, provisões de juros/IOF e liquidações programadas.</li>
        </ul>
      </section>

      {/* 3. Cheque Especial e AD */}
      <section id="cheque-especial" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Wallet size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">3. Cheque Especial e Adiantamento a Depositante</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>3.1. Cheque Especial:</strong> linha de crédito rotativa opcional, sujeita à análise de crédito, acionada automaticamente apenas quando um débito exceder o saldo disponível em conta corrente — deixando o saldo negativo pelo valor utilizado. A taxa máxima de juros é de <strong>7,99% a.m.</strong> (respeitando o teto regulatório de 8% a.m. da Resolução CMN nº 4.765/2019), acrescida de IOF (0,38% fixo + 0,0082% ao dia), com CET estimado de <strong>8,65% a.m. (170,60% a.a.)</strong> e isenção de tarifa de disponibilização de limite. Qualquer crédito futuro recebido em conta amortiza automaticamente o saldo devedor.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>3.2. Adiantamento a Depositante (AD):</strong> caso uma operação ultrapasse o saldo e o limite do Cheque Especial, o banco poderá, mediante ciência e aceite expresso do cliente na tela de revisão, conceder cobertura emergencial de até <strong>R$ 500,00</strong>, sujeita à tarifa de avaliação emergencial de crédito (R$ 49,90), juros de 8,00% a.m., IOF e CET informados previamente.
        </p>
      </section>

      {/* 4. Cartões */}
      <section id="cartoes" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <CreditCard size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">4. Cartões Visa, faturas, atraso e pagamento a maior</h2>
        </div>

        <ul className="space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li><strong>4.1. Cartões Físicos e Virtuais:</strong> cada cartão físico Banco Samsung emitido pode vincular até 10 cartões virtuais (recorrentes ou temporários de 24h) compartilhando o limite de crédito aprovado. Cartões de outros bancos cadastrados na carteira destinam-se exclusivamente a pagamentos via Samsung Wallet, permanecendo limite e fatura sob gestão do respectivo emissor.</li>
          <li><strong>4.2. Entrega e Ativação:</strong> o cartão físico é expedido bloqueado para o endereço confirmado no pedido e somente é ativado após entrega mediante validação dos 4 últimos dígitos, CVV impresso, senha e SToken.</li>
          <li><strong>4.3. Vencimento e Encargos:</strong> vencimentos em finais de semana ou feriados nacionais prorrogam-se automaticamente para o próximo dia útil sem encargos. Pagamentos realizados antes do vencimento abatem a fatura sem cobrança de juros. Após o vencimento, saldos em aberto sujeitam-se a juros remuneratórios da categoria, multa moratória de 2%, juros de mora de 1% a.m. e IOF — lançados na próxima fatura e sempre limitados ao <strong>teto legal de 100% do valor principal (Lei nº 14.690/2023)</strong>.</li>
          <li><strong>4.4. Pagamento a maior:</strong> valores pagos acima do total da fatura são creditados como saldo credor negativo na fatura seguinte, abatendo automaticamente futuras despesas até sua absorção integral.</li>
          <li><strong>4.5. Revisão de Limite:</strong> o cliente pode ajustar seu limite até o teto pré-aprovado ou ampliá-lo via CDB Mais Limite. Em hipóteses de inadimplência ou deterioração de risco, o banco poderá reduzir limites observando a legislação vigente.</li>
        </ul>
      </section>

      {/* 5. Crédito */}
      <section id="credito" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Landmark size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">5. Empréstimos, financiamentos e direito à antecipação</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>5.1. Contratação e Análise:</strong> propostas de Empréstimo Pessoal, Financiamento de Veículo e Financiamento Imobiliário (sistemas SAC ou Price) exigem declaração de renda e vínculo profissional, observando o comprometimento máximo de 30% da renda mensal. Financiamentos de bens exigem entrada mínima de 20% e passam por mesa de crédito, documentação e avaliação antes da liberação.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>5.2. Antecipação, Amortização e Quitação (CDC, Art. 52, §2º):</strong> é assegurado ao cliente, a qualquer tempo, liquidar integralmente o contrato, antecipar parcelas ou realizar amortizações extraordinárias (optando por reduzir o prazo ou o valor da parcela), sempre com <strong>redução proporcional dos juros futuros</strong> calculada a valor presente pela taxa contratada.
        </p>
      </section>

      {/* 6. Investimentos */}
      <section id="investimentos" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <TrendingUp size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">6. Investimentos, Suitability, liquidez e tributação</h2>
        </div>

        <ul className="space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li><strong>6.1. Perfil do Investidor (Suitability):</strong> recomenda-se manter o questionário de perfil atualizado (Conservador, Moderado ou Arrojado). Aplicações em produtos com risco superior ao perfil cadastrado exibem alerta expresso de desenquadramento.</li>
          <li><strong>6.2. Liquidez e Resgate Parcial:</strong> cada aplicação respeita suas regras de resgate informadas na lâmina (Diária D+0, D+1 útil, D+2 úteis, Carência de 90 dias ou Somente no Vencimento). Quando permitido, o resgate pode ser parcial ou total por posição individual.</li>
          <li><strong>6.3. Garantias e Impostos:</strong> CDBs e LCIs contam com garantia do FGC até R$ 250 mil por CPF e instituição; títulos públicos contam com garantia do Tesouro Nacional; fundos multimercado, ETFs e FIIs não possuem garantia do FGC e estão sujeitos a oscilações de mercado. Tributos aplicáveis (IOF regressivo até 29 dias e IR regressivo/fixo ou isenção legal de LCI) são retidos conforme a legislação vigente.</li>
        </ul>
      </section>

      {/* 7. Rewards, DragonPass e Seguros */}
      <section id="rewards-seguros" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Award size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">7. Samsung Rewards, DragonPass e Seguros</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>7.1. Samsung Rewards e Desafio Samsung:</strong> compras elegíveis acumulam pontos conforme a categoria do cartão Banco Samsung e o nível mensal (Bronze, Prata ou Ouro), alcançável por volume de compras via Samsung Wallet ou por volume mensal de gastos nos cartões Banco Samsung. Transferências de pontos para programas aéreos parceiros exigem conta ativa na mesma titularidade (CPF) e são definitivas e irreversíveis após confirmação.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>7.2. Salas VIP DragonPass e Seguros:</strong> passes digitais de Sala VIP emitidos via Visa Airport Companion observam a elegibilidade do cartão e validade anual até 31/12 do ano vigente. Planos de seguros contratados possuem apólice numerada, regras de cobertura, franquia, carência e regulação de sinistros conforme as condições gerais registradas junto à SUSEP.
        </p>
      </section>

      {/* 8. Deveres, Encerramento e Foro */}
      <section id="encerramento" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Scale size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">8. Responsabilidades, encerramento, atendimento e foro</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>8.1. Guarda de credenciais:</strong> as senhas e códigos SToken são pessoais e intransferíveis, cabendo ao cliente zelar pelo sigilo e comunicar imediatamente qualquer suspeita de uso não autorizado.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>8.2. Encerramento de conta:</strong> o cliente pode solicitar o encerramento da conta a qualquer momento, desde que inexistam saldos negativos, faturas em aberto, contratos de crédito ativos ou bloqueios judiciais/MED pendentes. O banco também poderá suspender ou encerrar a conta em caso de indícios de fraude, irregularidade cadastral grave ou determinação regulatória.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          <strong>8.3. Canais de Atendimento e Foro:</strong> em caso de dúvidas ou reclamações, utilize nossa Central 24h (<strong>4004-0999</strong> / <strong>0800 999 0000</strong>), SAC (<strong>0800 999 0001</strong>) ou, em segunda instância, a Ouvidoria (<strong>0800 999 0002</strong>). Fica eleito o foro do domicílio do consumidor no Brasil para dirimir eventuais controvérsias oriundas destes Termos, nos termos do Código de Defesa do Consumidor.
        </p>

        <div className="pt-2 border-t border-(--sw-border) text-[11.5px] text-(--sw-text-muted) flex items-center gap-2">
          <FileText size={14} className="text-(--sw-blue) shrink-0" />
          <span>Documento institucional do ambiente Samsung Wallet · 999 - Banco Samsung Brasil S.A. (v2.0.0).</span>
        </div>
      </section>
    </LegalPageLayout>
  );
}
