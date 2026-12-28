'use client';

import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { LegalPageLayout, LegalTocItem } from '@/components/LegalPageLayout';

const TOC: LegalTocItem[] = [
  { id: 'arquitetura', label: '1. Camadas de proteção da conta' },
  { id: 'stoken', label: '2. SToken e dupla autenticação' },
  { id: 'senhas-dispositivos', label: '3. Política de senhas e dispositivos' },
  { id: 'cartoes', label: '4. Segurança em cartões físicos e virtuais' },
  { id: 'pix-med', label: '5. Proteção no Pix (DICT e MED)' },
  { id: 'antifraude', label: '6. Prevenção a golpes e engenharia social' },
  { id: 'emergencia', label: '7. Como agir em caso de emergência' },
];

export default function SecurityInfoPage() {
  return (
    <LegalPageLayout
      badge="Central de Segurança Digital"
      title="Segurança e Prevenção a Fraudes"
      subtitle="Conheça as tecnologias de criptografia, autenticação multifator, proteção de cartões, mecanismos do Pix (MED) e boas práticas adotadas pelo Banco Samsung Brasil S.A. para proteger sua conta e suas transações 24 horas por dia."
      versionLabel="Política de Segurança v2.0"
      updatedAt="28/12/2026"
      toc={TOC}
    >
      {/* 1. Arquitetura */}
      <section id="arquitetura" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <ShieldCheck size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">1. Camadas de proteção da conta</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          O ecossistema Samsung Wallet adota defesa em profundidade alinhada às diretrizes de segurança cibernética do Banco Central do Brasil (Resolução CMN nº 4.893/2021) e às boas práticas OWASP para aplicações financeiras.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[12.5px]">
          <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Criptografia em trânsito e em repouso</p>
            <p className="text-(--sw-text-secondary) leading-relaxed">
              Toda comunicação entre seu navegador e os servidores trafega sob canais cifrados (TLS). Dados sensíveis — como CPF, chaves Pix, número de cartão e CVV — são armazenados com criptografia simétrica <strong>AES-256</strong>, enquanto senhas utilizam hash irreversível <strong>BCrypt</strong> com salt individual.
            </p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Sessão com timeout inteligente de 15 minutos</p>
            <p className="text-(--sw-text-secondary) leading-relaxed">
              Seu acesso utiliza tokens JWT assinados com chaves assimétricas RSA e renovação contínua apenas durante uso ativo. Após <strong>15 minutos de inatividade</strong> (com aviso prévio nos últimos 2 minutos), a sessão é encerrada automaticamente.
            </p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Proteção anti-duplicidade (Idempotência)</p>
            <p className="text-(--sw-text-secondary) leading-relaxed">
              Transferências Pix, pagamentos de faturas e liquidações possuem chaves de idempotência únicas, evitando débitos duplicados em caso de instabilidade de rede ou clique repetido.
            </p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 space-y-1.5">
            <p className="font-bold text-(--sw-text)">Cabeçalhos de blindagem e trilha de auditoria</p>
            <p className="text-(--sw-text-secondary) leading-relaxed">
              A plataforma aplica cabeçalhos OWASP (CSP, X-Frame-Options, nosniff e Referrer-Policy) e registra eventos críticos em trilha de auditoria com ofuscação de dados pessoais (PII).
            </p>
          </div>
        </div>
      </section>

      {/* 2. SToken */}
      <section id="stoken" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <KeyRound size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">2. SToken e autenticação em duas etapas (Step-Up)</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          Qualquer movimentação financeira sensível — incluindo envio de Pix e TED, pagamento de faturas, contratação ou antecipação de crédito, aplicações/resgates, emissão de cartões virtuais, revelação de dados de cartão virtual, revogação de dispositivos e troca de senhas — exige validação dupla: <strong>senha pessoal + código SToken</strong>.
        </p>

        <ul className="space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li className="flex items-start gap-2">
            <CheckCircle2 size={15} className="text-(--sw-success) shrink-0 mt-0.5" />
            <span><strong>Validade estrita de 30 segundos:</strong> o código numérico de 6 dígitos gerado via HMAC-SHA256 expira imediatamente ao zerar o contador de 30 segundos, sem janela de tolerância retroativa.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 size={15} className="text-(--sw-success) shrink-0 mt-0.5" />
            <span><strong>Uso único anti-replay:</strong> assim que validado em uma operação, o código é consumido e a sequência criptográfica avança na hora — mesmo dentro dos 30 segundos, o código não pode ser reutilizado.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 size={15} className="text-(--sw-success) shrink-0 mt-0.5" />
            <span><strong>Bloqueio contra força bruta:</strong> após 5 tentativas consecutivas inválidas, a validação do SToken é temporariamente bloqueada por 5 minutos para impedir testes automatizados.</span>
          </li>
        </ul>
      </section>

      {/* 3. Senhas e Dispositivos */}
      <section id="senhas-dispositivos" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Smartphone size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">3. Separação de senhas e gestão de dispositivos</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          Para reduzir o impacto de um eventual comprometimento de credencial, mantemos três níveis independentes de senha, cada um com validação rigorosa contra sequências numéricas ou alfabéticas (como <code className="font-mono">1234</code>, <code className="font-mono">abcd</code>), repetições, data de nascimento, trechos do CPF e nome do titular:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-[12.5px]">
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1">
            <p className="font-bold text-(--sw-text)">Senha do Internet Banking</p>
            <p className="text-(--sw-text-secondary)">Mínimo de 8 caracteres combinando maiúscula, minúscula, número e símbolo especial. Utilizada no login e em confirmações críticas.</p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1">
            <p className="font-bold text-(--sw-text)">Senha de Transações (6 dígitos)</p>
            <p className="text-(--sw-text-secondary)">PIN numérico exclusivo de 6 dígitos para assinatura eletrônica de movimentações financeiras.</p>
          </div>
          <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1">
            <p className="font-bold text-(--sw-text)">Senha do Cartão (4 dígitos)</p>
            <p className="text-(--sw-text-secondary)">PIN individual de 4 dígitos por cartão físico Banco Samsung para compras presenciais e terminais.</p>
          </div>
        </div>

        <p className="text-[13px] text-(--sw-text-secondary) leading-relaxed">
          Em <strong>Dados Cadastrais → Dispositivos</strong>, você visualiza todos os navegadores e aparelhos conectados à sua conta com data e hora do último acesso e pode <strong>revogar qualquer dispositivo remotamente</strong> em segundos.
        </p>
      </section>

      {/* 4. Cartões */}
      <section id="cartoes" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <CreditCard size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">4. Segurança em cartões físicos e virtuais</h2>
        </div>

        <ul className="space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li>• <strong>Envio físico bloqueado por padrão:</strong> todo cartão físico emitido sai bloqueado da gráfica com código de rastreamento. O desbloqueio só é liberado após a confirmação de entrega mediante conferência dos 4 últimos dígitos e do CVV impresso no verso.</li>
          <li>• <strong>Cartões virtuais isolados (até 10 por titular):</strong> utilize <strong>Cartão Virtual Temporário (24h)</strong> para compras pontuais em sites novos e <strong>Cartão Virtual Recorrente</strong> com limite individual para assinaturas, preservando os dados do cartão físico.</li>
          <li>• <strong>Bloqueio e exclusão instantâneos:</strong> bloqueie temporariamente seu cartão físico ou apague cartões virtuais comprometidos diretamente na Carteira sem afetar o restante da conta.</li>
          <li>• <strong>Contestação de compras (Chargeback Visa):</strong> caso não reconheça uma compra no cartão, abra contestação em até <strong>120 dias</strong> diretamente nos detalhes do cartão e acompanhe todas as etapas em <strong>Contestações</strong>.</li>
        </ul>
      </section>

      {/* 5. Pix e MED */}
      <section id="pix-med" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
            <Send size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">5. Proteção no Pix e Mecanismo Especial de Devolução (MED)</h2>
        </div>

        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          Antes de confirmar qualquer transferência Pix, o sistema realiza consulta ao diretório DICT e exibe o <strong>nome completo, CPF mascarado, banco, agência e conta do destinatário</strong> para conferência prévia. Nunca conclua a transferência se os dados não coincidirem com quem você espera pagar.
        </p>
        <p className="text-[13.5px] text-(--sw-text-secondary) leading-relaxed">
          Em casos de fraude, golpe ou falha operacional, você pode acionar o <strong>MED (Mecanismo Especial de Devolução do Banco Central)</strong> em até <strong>80 dias</strong> diretamente no comprovante do Extrato. A instituição recebedora realiza bloqueio cautelar e análise em até <strong>7 dias corridos</strong>, com devolução em até <strong>96 horas</strong> após aprovação, conforme saldo recuperável na conta destino.
        </p>
      </section>

      {/* 6. Antifraude */}
      <section id="antifraude" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-warning-bg) text-(--sw-warning) flex items-center justify-center shrink-0">
            <ShieldAlert size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">6. O que o Banco Samsung NUNCA solicita</h2>
        </div>

        <div className="rounded-2xl sw-alert-warning p-4 space-y-2 text-[13px]">
          <p className="font-bold flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" /> Fique atento a tentativas de engenharia social (Golpe da Falsa Central)
          </p>
          <ul className="space-y-1.5 pl-1">
            <li>• <strong>Nunca</strong> pedimos sua senha de acesso, senha de transações, senha do cartão ou código SToken por telefone, WhatsApp, SMS ou e-mail.</li>
            <li>• <strong>Nunca</strong> solicitamos instalação de aplicativos de acesso remoto no celular ou computador.</li>
            <li>• <strong>Nunca</strong> pedimos transferência Pix "para cancelamento", "teste de segurança" ou "estorno de compra".</li>
            <li>• <strong>Nunca</strong> enviamos motoboy para recolher cartão físico, mesmo que esteja cortado (o chip continua íntegro).</li>
          </ul>
        </div>
      </section>

      {/* 7. Emergência */}
      <section id="emergencia" className="samsung-card p-6 sm:p-7 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-(--sw-danger-bg) text-(--sw-danger) flex items-center justify-center shrink-0">
            <PhoneCall size={18} />
          </span>
          <h2 className="text-[18px] font-bold text-(--sw-text)">7. Como agir em caso de perda, roubo ou suspeita de fraude</h2>
        </div>

        <ol className="list-decimal pl-5 space-y-2 text-[13px] text-(--sw-text-secondary)">
          <li>Acesse sua conta em um dispositivo seguro, altere imediatamente sua <strong>Senha do Internet Banking</strong> e sua <strong>Senha de Transações</strong> em <strong>Dados Cadastrais → Senhas</strong>.</li>
          <li>Vá em <strong>Dados Cadastrais → Dispositivos</strong> e revogue o acesso do aparelho perdido ou não reconhecido.</li>
          <li>Em <strong>Carteira</strong>, bloqueie imediatamente seus cartões físicos e exclua cartões virtuais suspeitos.</li>
          <li>Caso tenha ocorrido transferência indevida ou compra não reconhecida, abra o protocolo de <strong>Contestação Pix (MED)</strong> ou <strong>Chargeback Visa</strong> imediatamente e registre Boletim de Ocorrência.</li>
          <li>Entre em contato com nossa <strong>Central de Segurança 24h</strong>: <strong>4004-0999</strong> (capitais e regiões metropolitanas) ou <strong>0800 999 0000</strong> (demais localidades).</li>
        </ol>
      </section>
    </LegalPageLayout>
  );
}
