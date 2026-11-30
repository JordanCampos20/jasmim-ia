import { RefreshCw, Smartphone } from 'lucide-react'
import type { PageProps } from '../App'

export function Phone({ state }: PageProps): JSX.Element {
  const s = state.settings
  const c = state.companion

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Celular</h2>
          <p className="muted">
            Use a {s.assistantName} pelo celular: conversa, controle da música e lembretes. Funciona no mesmo Wi-Fi, sem instalar nada.
          </p>
        </div>
      </div>

      <div className="panel wake-panel">
        <Smartphone size={22} className="muted" />
        <div className="grow">
          <strong>App do celular</strong>
          <p className="muted small">
            O PC passa a servir o app na rede local. Só quem tem o código do QR (um token secreto) consegue usar.
          </p>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={s.companionEnabled}
            onChange={(e) => window.jasmim.saveSettings({ companionEnabled: e.target.checked })}
          />
          <span className="switch" />
        </label>
      </div>

      {s.companionEnabled && (
        <div className="panel wake-panel">
          <div className="grow">
            <strong>Comandos de computador pelo celular</strong>
            <p className="muted small">
              Deixa o celular abrir terminais, digitar comandos, acessar servidores SSH, automatizar o navegador, criar projetos
              (clonando repositórios), pedir ao Claude em projetos com “tudo liberado” e liberar
              permissões do Claude. Desligado, isso só funciona falando com o PC. Ligue só se a sua rede for confiável.
            </p>
          </div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={!!s.companionPowerTools}
              onChange={(e) => window.jasmim.saveSettings({ companionPowerTools: e.target.checked })}
            />
            <span className="switch" />
          </label>
        </div>
      )}

      {s.companionEnabled && state.companionError && <p className="error">{state.companionError}</p>}

      {s.companionEnabled && c && (
        <div className="panel phone">
          <img className="qr" src={c.qr} alt="QR Code para conectar o celular" />
          <div>
            <h3>Conectar</h3>
            <ol>
              <li>Conecte o celular no mesmo Wi-Fi do PC.</li>
              <li>Aponte a câmera para o QR Code e abra o link.</li>
              <li>
                Vai aparecer um aviso de “conexão não particular”: é o certificado deste PC. Toque em{' '}
                <strong>Avançado → Continuar</strong> (no iPhone: <strong>Mostrar detalhes → visitar este site</strong>). Só
                na primeira vez.
              </li>
              <li>
                Toque no <strong>microfone</strong> e fale. Para virar app, use <strong>Adicionar à tela inicial</strong>.
              </li>
              <li>Se não abrir, libere o app no Firewall do Windows (rede privada).</li>
            </ol>
            <p className="url" style={{ marginTop: 14 }}>
              {c.url}
            </p>
            {c.addresses.length > 1 && (
              <p className="muted small" style={{ marginTop: 6 }}>
                Outros endereços deste PC: {c.addresses.slice(1).join(', ')}
              </p>
            )}
            <button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => window.jasmim.regenerateCompanionToken()}>
              <RefreshCw size={14} /> Gerar novo código (desconecta os celulares atuais)
            </button>
          </div>
        </div>
      )}

      <p className="muted small">
        A conexão é criptografada (HTTPS) com um certificado gerado neste PC. Se o IP do PC mudar, reinicie o app e aceite o
        aviso de novo no celular. A voz usa a chave Groq ou, sem chave, o modelo offline de Ajustes.
      </p>
    </div>
  )
}
