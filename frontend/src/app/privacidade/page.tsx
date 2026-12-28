'use client';

import {
  Building2,
  Cookie,
  Database,
  FileCheck2,
  Lock,
  Scale,
  Share2,
  UserCheck,
} from 'lucide-react';
import { LegalPageLayout, LegalTocItem } from '@/components/LegalPageLayout';

const TOC: LegalTocItem[] = [
  { id: 'controlador', label: '1. Controlador e Encarregado (DPO)' },
  { id: 'dados-coletados', label: '2. Quais dados pessoais tratamos' },
  { id: 'bases-legais', label: '3. Finalidades e bases legais (LGPD)' },
  { id: 'compartilhamento', label: '4. Compartilhamento e órgãos reguladores' },
  { id: 'direitos', label: '5. Seus direitos como titular (Art. 18)' },
  { id: 'retencao-sigilo', label: '6. Retenção, sigilo bancário e segurança' },
  { id: 'cookies', label: '7. Armazenamento local e cookies' },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      badge="Privacidade e Proteção de Dados · LGPD"
      title="Política de Privacidade"
      subtitle="Esta Política explica de forma clara e transparente como o Banco Samsung Brasil S.A. coleta, utiliza, armazena, compartilha e protege seus dados pessoais em conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD) e com a Lei Complementar nº 105/2001 (Sigilo Bancário)."
      versionLabel="Versão 2.0 · LGPD"
      updatedAt="28/12/2026"
      toc={TOC}
    >
      {/* 1. Controlador e DPO */}
      <section id="controlador" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Building2 size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">1. Identificação do Controlador e Encarregado (DPO)</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          O controlador responsável pelas decisões referentes ao tratamento dos seus dados pessoais na plataforma <strong>Samsung Wallet</strong> é o <strong>999 - Banco Samsung Brasil S.A.</strong>, inscrito no CNPJ sob o nº <strong>99.845.900/0001-05</strong>, com sede em São Paulo - SP.
        </p>
        <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 text-[12.5px] text-(--sw-text-secondary) space-y-1">
          <p><strong className="text-(--sw-text)">Encarregado pelo Tratamento de Dados Pessoais (DPO):</strong> Comitê de Privacidade e Governança de Dados — Banco Samsung Brasil S.A.</p>
          <p><strong className="text-(--sw-text)">Canal direto de privacidade:</strong> <span className="font-mono text-(--sw-blue)">dpo@bancosamsung.com.br</span></p>
          <p><strong className="text-(--sw-text)">SAC (24h):</strong> 0800 999 0001 · <strong className="text-(--sw-text)">Ouvidoria:</strong> 0800 999 0002</p>
        </div>
      </section>

      {/* 2. Dados Coletados */}
      <section id="dados-coletados" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Database size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">2. Categorias de dados pessoais coletados</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[12.5px]">
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Dados cadastrais e de identificação</p>
            <p className="text-(--sw-text-secondary)">Nome completo, CPF, data de nascimento, estado civil, e-mail, telefone celular, endereço residencial completo (CEP, logradouro, número, bairro, cidade e UF) e escolaridade.</p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Dados profissionais, renda e patrimônio</p>
            <p className="text-(--sw-text-secondary)">Profissão/ocupação, renda mensal bruta declarada, bens patrimoniais declarados (imóveis, veículos, participações) e respostas do questionário de Perfil do Investidor (Suitability).</p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Dados bancários e transacionais</p>
            <p className="text-(--sw-text-secondary)">Agência, conta, chaves Pix cadastradas, histórico de transferências (Pix/TED), faturas e compras de cartão, posições de investimento, contratos de crédito, apólices de seguro e protocolos de contestação (MED e Chargeback).</p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Dados técnicos e de segurança</p>
            <p className="text-(--sw-text-secondary)">Identificador de dispositivo confiável, navegador, sistema operacional, data/hora de acesso, eventos de autenticação (SToken) e registros de auditoria antifraude.</p>
          </div>
        </div>
      </section>

      {/* 3. Finalidades e Bases Legais */}
      <section id="bases-legais" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Scale size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">3. Finalidades e bases legais de tratamento (Art. 7º da LGPD)</h2>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-(--sw-border)">
          <table className="w-full text-left text-[12.5px] border-collapse">
            <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[11px] uppercase text-(--sw-text-muted)">
              <tr>
                <th className="py-3 px-4">Finalidade</th>
                <th className="py-3 px-4">Base legal (LGPD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--sw-border) text-(--sw-text-secondary)">
              <tr>
                <td className="py-3 px-4">Abertura e manutenção da conta digital, processamento de Pix, TED, cartões Visa, faturas, investimentos e seguros contratados.</td>
                <td className="py-3 px-4 font-semibold text-(--sw-text)">Execução de contrato (Art. 7º, V)</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Prevenção à lavagem de dinheiro (PLD/FT), reportes ao BACEN/COAF, apuração de IOF/IR e guarda obrigatória de registros financeiros.</td>
                <td className="py-3 px-4 font-semibold text-(--sw-text)">Cumprimento de obrigação legal ou regulatória (Art. 7º, II)</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Análise de limites de cartão, Cheque Especial, empréstimos e financiamentos, inclusive consulta ao SCR/SICOR mediante sua autorização.</td>
                <td className="py-3 px-4 font-semibold text-(--sw-text)">Proteção do crédito (Art. 7º, X) e Consentimento (Art. 7º, I)</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Prevenção à fraude, validação de identidade (SToken), monitoramento de dispositivos e processos de contestação (MED / Chargeback).</td>
                <td className="py-3 px-4 font-semibold text-(--sw-text)">Garantia da prevenção à fraude (Art. 11, II, g) e Legítimo interesse (Art. 7º, IX)</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Exercício de defesa em processos administrativos, judiciais ou arbitrais.</td>
                <td className="py-3 px-4 font-semibold text-(--sw-text)">Exercício regular de direitos (Art. 7º, VI)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Compartilhamento */}
      <section id="compartilhamento" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Share2 size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">4. Compartilhamento de dados com terceiros</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          O Banco Samsung <strong>não comercializa seus dados pessoais</strong>. O compartilhamento ocorre estritamente quando necessário à prestação dos serviços contratados ou por exigência legal:
        </p>
        <ul className="space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li>• <strong>Banco Central do Brasil (BACEN):</strong> operação do Pix (SPI/DICT), registro de autorizações e consultas ao <strong>SCR</strong> (Sistema de Informações de Crédito) e ao <strong>SICOR</strong>, bem como procedimentos do MED.</li>
          <li>• <strong>Bandeira Visa e parceiros de benefícios:</strong> autorização de transações com cartões, processos de chargeback, emissão de passes Sala VIP (Visa Airport Companion / DragonPass) e transferência de pontos Samsung Rewards para parceiros aéreos ou de mobilidade solicitados por você.</li>
          <li>• <strong>Seguradoras e SUSEP:</strong> emissão de apólices e regulação de sinistros dos planos de seguros contratados.</li>
          <li>• <strong>Logística e entrega:</strong> envio do cartão físico bloqueado ao endereço confirmado no pedido.</li>
          <li>• <strong>Autoridades públicas e judiciais:</strong> mediante ordem judicial ou obrigação legal expressa (Receita Federal, COAF, Poder Judiciário).</li>
        </ul>
      </section>

      {/* 5. Direitos do Titular */}
      <section id="direitos" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <UserCheck size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">5. Seus direitos como titular de dados (Art. 18 da LGPD)</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          Você pode exercer a qualquer momento, de forma gratuita, os direitos assegurados pela LGPD diretamente na aba <strong>Dados Cadastrais</strong> da plataforma ou pelo canal do DPO:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px] text-(--sw-text-secondary)">
          <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">• <strong>Confirmação e acesso:</strong> confirmar a existência de tratamento e obter cópia dos seus dados cadastrais e extratos.</div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">• <strong>Correção:</strong> atualizar imediatamente dados incompletos, inexatos ou desatualizados em <strong>Dados Cadastrais</strong>.</div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">• <strong>Revogação de consentimento:</strong> revogar autorizações de consulta ao <strong>SCR</strong> e <strong>SICOR</strong> a qualquer instante com um clique.</div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">• <strong>Eliminação, anonimização ou bloqueio:</strong> de dados desnecessários ou excessivos, ressalvadas as obrigações legais de guarda.</div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">• <strong>Portabilidade:</strong> solicitar transferência dos seus dados a outro fornecedor, observada a regulamentação do BACEN e ANPD.</div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">• <strong>Revisão de decisões automatizadas:</strong> solicitar revisão de critérios que afetem seus interesses, como avaliações de crédito.</div>
        </div>
      </section>

      {/* 6. Retenção e Sigilo */}
      <section id="retencao-sigilo" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Lock size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">6. Retenção, Sigilo Bancário e Segurança</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          Todas as informações sobre suas operações ativas, passivas e serviços contratados são protegidas pelo <strong>Sigilo Bancário (Lei Complementar nº 105/2001)</strong>. Mesmo após eventual encerramento da conta, mantemos os registros cadastrais e transacionais pelo prazo mínimo exigido pelas normas do Banco Central do Brasil, Receita Federal e legislação de prevenção à lavagem de dinheiro (em regra, de 5 a 10 anos), sob controles rígidos de criptografia e acesso restrito.
        </p>
      </section>

      {/* 7. Cookies */}
      <section id="cookies" className="samsung-card p-6 sm:p-7 space-y-3 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Cookie size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">7. Cookies, armazenamento local e atualizações</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          A Samsung Wallet utiliza armazenamento local do navegador estritamente necessário para o funcionamento seguro da aplicação: manutenção da sessão autenticada, preferência de tema (Claro/Escuro) e identificador do dispositivo confiável. Não utilizamos rastreadores publicitários de terceiros dentro do ambiente autenticado.
        </p>
        <p className="text-[13px] text-(--sw-text-secondary) leading-relaxed inline-flex items-start gap-2">
          <FileCheck2 size={15} className="text-(--sw-blue) shrink-0 mt-0.5" />
          <span>Eventuais atualizações relevantes nesta Política serão comunicadas previamente pelos canais digitais da plataforma.</span>
        </p>
      </section>
    </LegalPageLayout>
  );
}
