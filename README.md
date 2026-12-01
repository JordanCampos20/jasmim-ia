<div align="center">

<img src="resources/icon.png" alt="Jasmim" width="120" />

# Jasmim

**Assistente pessoal de voz para desktop, em português, com uma barra no topo da tela.**

Fale "Ei, Jasmim", peça uma música, o clima, um lembrete ou até uma alteração de código, e ela responde em voz alta.

<!-- Troque JordanCampos20/jasmim-ia pelo caminho do repositório no GitHub -->
[![GitHub stars](https://img.shields.io/github/stars/JordanCampos20/jasmim-ia?style=for-the-badge&logo=github&color=f5c518)](https://github.com/JordanCampos20/jasmim-ia/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/JordanCampos20/jasmim-ia?style=for-the-badge&logo=github)](https://github.com/JordanCampos20/jasmim-ia/network/members)
[![GitHub issues](https://img.shields.io/github/issues/JordanCampos20/jasmim-ia?style=for-the-badge)](https://github.com/JordanCampos20/jasmim-ia/issues)
[![GitHub pull requests](https://img.shields.io/github/issues-pr/JordanCampos20/jasmim-ia?style=for-the-badge)](https://github.com/JordanCampos20/jasmim-ia/pulls)
[![License](https://img.shields.io/github/license/JordanCampos20/jasmim-ia?style=for-the-badge)](LICENSE)

[![Release](https://img.shields.io/github/v/release/JordanCampos20/jasmim-ia?style=flat-square&include_prereleases)](https://github.com/JordanCampos20/jasmim-ia/releases)
[![Downloads](https://img.shields.io/github/downloads/JordanCampos20/jasmim-ia/total?style=flat-square)](https://github.com/JordanCampos20/jasmim-ia/releases)
[![Last commit](https://img.shields.io/github/last-commit/JordanCampos20/jasmim-ia?style=flat-square)](https://github.com/JordanCampos20/jasmim-ia/commits)
[![Contributors](https://img.shields.io/github/contributors/JordanCampos20/jasmim-ia?style=flat-square)](https://github.com/JordanCampos20/jasmim-ia/graphs/contributors)
![Electron](https://img.shields.io/badge/Electron-33-47848F?style=flat-square&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Platforms](https://img.shields.io/badge/plataformas-Windows%20%7C%20macOS-lightgrey?style=flat-square)

[Recursos](#-recursos) ·
[Instalação](#-instalação) ·
[Configuração](#%EF%B8%8F-configuração) ·
[Arquitetura](#-arquitetura) ·
[Contribuir](#-como-contribuir) ·
[Roadmap](#%EF%B8%8F-roadmap)

</div>

---

## 📖 Sumário

- [Sobre](#-sobre)
- [Recursos](#-recursos)
- [Instalação](#-instalação)
- [Configuração](#%EF%B8%8F-configuração)
- [Comandos de voz](#%EF%B8%8F-comandos-de-voz)
- [Cérebros suportados](#-cérebros-suportados)
- [Modo Código (Claude Code)](#-modo-código-claude-code)
- [App no celular](#-app-no-celular)
- [Arquitetura](#-arquitetura)
- [Scripts](#-scripts)
- [Gerar o instalador](#-gerar-o-instalador)
- [Atualizações automáticas](#-atualizações-automáticas)
- [Privacidade e dados](#-privacidade-e-dados)
- [Solução de problemas](#-solução-de-problemas)
- [Roadmap](#%EF%B8%8F-roadmap)
- [Como contribuir](#-como-contribuir)
- [Licença](#-licença)

---

## 💡 Sobre

A **Jasmim** é uma assistente de voz que roda no seu computador. Ela fica numa barra discreta no topo da tela e responde por voz e com cards visuais. Ela foi feita em português do Brasil.

Ela é **gratuita para usar**: o cérebro pode ser a API grátis da Groq, um modelo local no Ollama ou o Claude Code já instalado na sua máquina (usa a sua assinatura e dispensa chave). A voz neural também é grátis e não pede chave.

## ✨ Recursos

| | Recurso | Descrição |
|---|---|---|
| 🎙️ | **"Ei, Jasmim"** | Palavra de ativação offline com [Vosk](https://alphacephei.com/vosk/) (modelo PT de ~32 MB, baixado uma vez). |
| ⌨️ | **Atalho global** | `Ctrl+Shift+Space` (configurável) para falar a qualquer momento. |
| 🧠 | **Vários cérebros** | Groq, Gemini, OpenAI, Ollama ou Claude Code, com troca automática quando um falha ou bate o limite. |
| 🗣️ | **Voz neural** | Vozes neurais pt-BR (Francisca, Thalita, Antonio). Se o serviço falhar, ela usa a voz do sistema. |
| 📝 | **Transcrição** | Whisper via Groq/OpenAI, ou offline pelo Vosk quando não há chave. |
| 🎵 | **Tocando agora** | Mostra e controla a música de qualquer player (Spotify, navegador, SimpMusic…). |
| 🌦️ | **Clima** | Card com temperatura, sensação, chuva e as próximas horas ([Open-Meteo](https://open-meteo.com/), sem chave). |
| ⏰ | **Lembretes** | "Me lembra de ligar pra minha mãe em 20 minutos" vira uma notificação. |
| 🧩 | **Memória de longo prazo** | Guarda fatos sobre você (gostos, rotina, trabalho) e usa nas próximas conversas. |
| 💻 | **Modo Código** | Repassa pedidos de programação ao Claude Code, no Windows ou no WSL, e anuncia por voz quando termina. |
| 📱 | **App no celular** | PWA na rede local via QR Code, com voz, texto, controle de música e lembretes. |
| 🚀 | **Apps e sites** | Abre Spotify, Chrome, calculadora, WhatsApp, YouTube, Gmail e outros, e faz pesquisas no Google. |

## 📦 Instalação

### Baixar o instalador

Baixe o `Jasmim-Setup-<versão>.exe` na página de [Releases](https://github.com/JordanCampos20/jasmim-ia/releases).

> [!NOTE]
> O instalador ainda não é assinado. O Windows SmartScreen vai mostrar um aviso: clique em **Mais informações → Executar assim mesmo**.

### Rodar a partir do código

**Pré-requisitos**

- [Node.js](https://nodejs.org/) 20 ou mais novo
- npm
- Windows 10/11 ou macOS
- *(opcional)* [Claude Code](https://docs.anthropic.com/en/docs/claude-code) instalado, para o cérebro Claude e o Modo Código
- *(opcional)* [Ollama](https://ollama.com/), para rodar 100% local

```bash
git clone https://github.com/JordanCampos20/jasmim-ia.git
cd jasmim-ia
npm install
npm run dev
```

## ⚙️ Configuração

A configuração leva uns 5 minutos.

1. **Ajustes:** seu nome, a cidade do clima e o atalho para falar (padrão `Ctrl+Shift+Space`).
2. **Cérebro:** escolha um.
   - **Claude (no PC):** usa o Claude Code instalado e a sua assinatura, sem chave. Modo **"Eu escolho" → Claude**.
   - **Automático grátis:** cole uma chave da Groq ([console.groq.com/keys](https://console.groq.com/keys)). Se quiser, adicione uma do Gemini como reserva.
   - **Local:** aponte para o seu Ollama (padrão `http://localhost:11434`).
3. **Voz:**
   - Com a chave Groq, a transcrição usa o Whisper, que é mais preciso.
   - Sem chave, ela usa o modelo offline de **Ajustes → Chamar pelo nome**.
4. **Chamar pelo nome:** em **Ajustes**, ligue "Ei, Jasmim". O ponto verde na barra mostra que ela está ouvindo.
5. **Celular:** em **Celular**, ligue e escaneie o QR Code no mesmo Wi-Fi (veja [App no celular](#-app-no-celular)).

## 🗣️ Comandos de voz

Alguns exemplos do que dá para pedir:

| Você diz | O que acontece |
|---|---|
| "Ei Jasmim, toca AC/DC" | Abre o Spotify buscando AC/DC |
| "Pula essa música" / "aumenta o volume" | Controla a mídia e o volume do PC |
| "O que está tocando?" | Diz a música e o artista atuais |
| "Como está o tempo amanhã em Curitiba?" | Mostra o card do clima e comenta o essencial |
| "Me lembra de tirar o bolo do forno em 30 minutos" | Agenda uma notificação |
| "Minha namorada se chama Ana" | Salva na memória de longo prazo |
| "Abre o WhatsApp" / "abre github.com" | Abre o app ou o site |
| "Pesquisa receita de pão de queijo" | Abre a pesquisa no Google |
| "Pede pro Claude criar os testes do projeto loja" | Repassa o pedido ao Claude Code e avisa quando terminar |
| "O que o Claude está fazendo?" | Diz o status das conversas de código |
| "Abre o index.html da tela de login" | Abre o arquivo do projeto no navegador |

## 🧠 Cérebros suportados

| Provedor | Modelo padrão | Custo | Chave |
|---|---|---|---|
| [Groq](https://console.groq.com/) | `openai/gpt-oss-120b` | Grátis (com limites) | Sim |
| [Gemini](https://aistudio.google.com/) | `gemini-2.5-flash` | Grátis (com limites) | Sim |
| [OpenAI](https://platform.openai.com/) | `gpt-4.1-mini` | Pago | Sim |
| [Ollama](https://ollama.com/) | `qwen2.5:7b` | Grátis, local | Não |
| [Claude Code](https://docs.anthropic.com/en/docs/claude-code) | `haiku` | Sua assinatura | Não |

**Modos:**

- **Automático:** tenta Groq → Gemini → OpenAI, nessa ordem, com as chaves que você tiver. Opcionalmente, o Ollama do PC e o Claude Code entram como reservas no fim da fila. Sem nenhuma chave, usa o Claude Code se ele estiver instalado.
- **Eu escolho:** usa só o provedor que você escolher.
- **Local:** usa só o Ollama.

Os provedores de nuvem usam a API compatível com OpenAI (`/chat/completions` com *tool calling*). O Claude Code roda em modo `-p` e responde num protocolo JSON (`{fala, acoes}`) que o app executa.

**Limites de uso:** quando um provedor responde 429, ele fica pausado pelo tempo que pediu (`retry-after` ou o "try again in 7.5s" da Groq) e a fila segue para o próximo, sem gastar chamadas à toa. A tela Cérebro mostra quem está pausado. Para caber no limite por minuto dos planos grátis, cada pedido leva só as ferramentas do assunto (música e clima, código, terminal ou navegador); se faltar alguma, o modelo pede `mais_ferramentas` e recebe todas.

**Quem faz cada coisa** (tela Cérebro):

- **Transcrição:** Groq → OpenAI → Whisper local → modelo offline (Vosk). O Ollama não transcreve áudio.
- **Whisper no seu PC:** marque **Rodar o Whisper no meu PC** e o Jasmim abre e fecha o servidor sozinho (`resources/voice-server.py`, pelo [uv](https://docs.astral.sh/uv/)). Com GPU NVIDIA usa o `dropbox-dash/faster-whisper-large-v3-turbo`, o mesmo Whisper large-v3-turbo da Groq (uma frase de 6 s sai em ~0,4 s numa RTX 3060); sem GPU, o `small` na CPU. O campo **Modelo do Whisper no PC** troca o modelo (nome do faster-whisper ou repositório do Hugging Face). A primeira vez baixa o Python, as bibliotecas do CUDA e o modelo (~3 GB). Precisa só do uv: `winget install astral-sh.uv`. Também dá para abrir na mão (`uv run resources/voice-server.py`) ou usar outro servidor com a API da OpenAI (ex.: speaches) pelo campo de endereço.
- **Tudo no PC (sem internet):** Whisper na GPU em `int8_float16` (~1,5 GB de VRAM), cérebro no Ollama com `qwen2.5:7b` (~5 GB, bom em *tool calling* e português) e voz **Kokoro** (Ajustes → Voz → Kokoro, vozes `pf_dora`, `pm_alex`, `pm_santa`) na CPU, para a GPU ficar livre. Numa RTX 3060 de 12 GB sobra folga; com 6 GB, use o `qwen2.5:3b`. Em **Cérebro → Ollama → Manter o modelo carregado na GPU**, "Sempre" deixa o Qwen pronto (a primeira fala não espera ele voltar do disco), ao custo de ocupar a memória da placa o tempo todo; o app manda o `keep_alive` em cada pedido. O Kokoro gera 6,5 s de fala em ~1,4 s num Ryzen 5 7600X, e a primeira frase em ~0,5 s. Se o Kokoro não estiver pronto, ela usa a voz natural da Edge.
- **Fala:** a resposta é dividida em frases; a primeira toca assim que fica pronta e as outras são geradas enquanto ela fala. A conexão com a voz neural abre enquanto a IA pensa. Se a primeira frase demorar mais de 2,5 s, ela fala com a voz do sistema.
- **Resumos falados** dos projetos de código: podem ir para outro provedor (ex.: Ollama) para poupar o limite do cérebro principal.
- **Contexto da conversa:** depois de 30 min sem conversa (ajustável), ela começa um assunto novo. Diga "nova conversa" ou "muda de assunto" para recomeçar na hora. O histórico continua visível na tela Conversa.

## 💻 Modo Código (Claude Code)

Na tela **Código** você cria conversas de programação ligadas a uma pasta de projeto:

- **Ambiente:** Windows ou qualquer distro do **WSL**.
- **Permissões:** os mesmos modos do Claude Code (`plan`, `acceptEdits`, `bypassPermissions`).
- **Comandos liberados:** lista configurável no formato `--allowedTools` (ex.: `Bash(npm test:*)`, `Bash(git diff:*)`).
- **Troca de modelo no meio da conversa:** usa `--resume <sessão> --model <novo>`.
- **Por voz:** peça "pede pro Claude…". Ele trabalha em segundo plano e a Jasmim resume o resultado numa frase falada.
- **Abrir no terminal:** continua a mesma sessão num terminal de verdade.
- **Abrir arquivos do projeto:** "abre o index.html da tela de login" acha o arquivo na pasta do projeto (inclusive dentro do WSL) e abre no navegador. Scripts e executáveis nunca rodam: só aparecem no Explorer.
- **Levar o Claude do Windows para o WSL:** em **Ajustes → Claude no WSL**, copia o `CLAUDE.md`, as skills, os agentes, os comandos e as memórias dos projetos, e instala os mesmos plugins no Claude do WSL.

### Programar conversando

- **Modo conversa:** quando ela pergunta algo, já volta a ouvir, sem precisar do "Ei, Jasmim" (Ajustes → Modo conversa).
- **Pendências:** se o Claude parar com uma dúvida, um comando bloqueado por permissão ou um plano esperando aprovação, ela avisa ("o projeto loja está pendente: SQLite ou Postgres?") e você só responde.
- **Projeto novo por voz:** "cria uma pasta loja no WSL, clona o repositório loja-api e vamos criar a tela de login". A pasta padrão fica em Ajustes → Projetos novos por voz.
- **Fila e interrupção:** "quando terminar, roda os testes" entra na fila; "para e faz isso primeiro" interrompe; "para o Claude" cancela.
- **Ajustes por voz:** "usa o Opus", "só planeja", "pode editar", "libera o npm install", "lê o que ele respondeu".

### Terminal, SSH e navegador por voz

- **Terminal:** "abre um terminal no WSL" e depois "digita git status e envia" ou "aperta control C". A tela **Terminal** mostra tudo e também aceita o teclado. Comandos perigosos (`rm -rf`, `sudo`, `git push --force`…) só são digitados depois de você confirmar.
- **SSH:** "acessa o servidor produção" usa os hosts do seu `~/.ssh/config`. Prefira chaves: senha falada passa pela transcrição.
- **Navegador:** "entra no site X e baixa a segunda via" abre um Microsoft Edge controlado pelo Claude com o [Playwright MCP](https://github.com/microsoft/playwright-mcp), num perfil próprio que guarda os logins. Ele para e pergunta antes de login, pagamento ou envio de dados. Precisa do Node.js no Windows.

## 📱 App no celular

O PC serve uma página (PWA) por HTTPS na rede local. O QR Code leva um **token secreto**, e toda chamada à API exige esse token.

1. Em **Celular**, ligue o recurso e escaneie o QR no mesmo Wi-Fi.
2. Aceite o aviso de certificado autoassinado (**Avançado → Continuar**).
3. Se o Windows perguntar, libere o app no Firewall (**rede privada**).

No celular dá para conversar por voz ou texto, controlar a música e ver ou criar lembretes. Se o token vazar, gere outro em **Celular → Gerar novo token**.

## 🏗️ Arquitetura

```
┌───────────────────────────── Electron ─────────────────────────────┐
│                                                                    │
│  Renderer (React)                    Main (Node.js)                │
│  ┌──────────────────┐   IPC    ┌──────────────────────────────┐   │
│  │ Barra (bar.html) │◀───────▶│ assistant.ts  → cadeia de     │   │
│  │  wake · gravação │ preload  │               cérebros        │   │
│  │  fala · cards    │          │ tools.ts      → ferramentas   │   │
│  ├──────────────────┤          │ claude*.ts    → Claude Code   │   │
│  │ App (index.html) │          │ code.ts       → Modo Código   │   │
│  │  Início, Conversa│          │ media.ts      → tocando agora │   │
│  │  Código, Cérebro │          │ tts.ts        → voz neural    │   │
│  │  Memória, ...    │          │ wakeword.ts   → modelo Vosk   │   │
│  └──────────────────┘          │ companion.ts  → servidor HTTPS│   │
│                                │ store.ts      → dados/chaves  │   │
│                                └──────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────┘
          ▲                                   │
          │ HTTPS + token (rede local)        ▼
     📱 PWA no celular           Groq · Gemini · OpenAI · Ollama · Claude Code
```

### Estrutura de pastas

```
src/
├── main/                 # Processo principal (Node/Electron)
│   ├── index.ts          # Janelas, atalho global, IPC, bandeja
│   ├── assistant.ts      # Cadeia de cérebros, prompt, transcrição
│   ├── tools.ts          # Ferramentas (música, clima, apps, lembretes…)
│   ├── tool-groups.ts    # Escolhe só as ferramentas do assunto de cada pedido
│   ├── limits.ts         # Pausa provedores que bateram o limite (429) ou falharam
│   ├── claude.ts         # Localiza e executa o Claude Code
│   ├── claude-brain.ts   # Protocolo JSON {fala, acoes} para o Claude
│   ├── code.ts           # Conversas do Modo Código (Windows/WSL) e abrir arquivos do projeto
│   ├── claude-sync.ts    # Copia memória, skills e plugins do Claude do Windows para o WSL
│   ├── media.ts          # "Tocando agora" (GSMTC no Windows, AppleScript no Mac)
│   ├── tts.ts            # Voz neural (fila numa conexão só, aquecida enquanto a IA pensa)
│   ├── whisper-local.ts  # Sobe e derruba a voz local: Whisper + Kokoro (resources/voice-server.py)
│   ├── wakeword.ts       # Download e servidor do modelo Vosk
│   ├── companion.ts      # Servidor HTTPS do app no celular
│   ├── companion-page.ts # PWA servida ao celular
│   ├── cert.ts           # Certificado autoassinado
│   ├── updater.ts        # Atualização automática (GitHub Releases)
│   └── store.ts          # Configurações, histórico, memória, chaves
├── preload/              # Ponte segura (contextBridge) → window.jasmim
├── renderer/
│   ├── index.html        # Janela principal
│   ├── bar.html          # Barra do topo
│   └── src/
│       ├── app/          # Páginas: Home, Chat, Code, Brain, Memory, Reminders, Phone, Settings
│       ├── bar/          # Barra, gravação, fala, wake word
│       └── components/   # NowPlaying, WeatherCard
└── shared/types.ts       # Tipos compartilhados entre main e renderer
resources/
├── icon.png
└── media-win.ps1         # Leitor de mídia do Windows (PowerShell)
```

### Como adicionar uma ferramenta

1. Declare a ferramenta em `TOOL_DEFS` em [`src/main/tools.ts`](src/main/tools.ts) com `fn(nome, descrição, parâmetros, obrigatórios)`.
2. Implemente o `case` correspondente em `runTool()`, retornando `{ data, card? }`.
3. Coloque o nome dela num grupo em `GROUP_OF` em [`src/main/tool-groups.ts`](src/main/tool-groups.ts) (sem grupo, ela vai junto com as básicas em todo pedido).
4. Pronto: ela já fica disponível para todos os cérebros, inclusive o Claude Code (o protocolo JSON é gerado a partir de `TOOL_DEFS`).

> [!IMPORTANT]
> Nunca passe texto livre do modelo para um comando do sistema. Use alvos fixos (como o mapa `APPS`) e valide URLs.

## 📜 Scripts

| Script | Descrição |
|---|---|
| `npm run dev` | Roda em modo desenvolvimento com hot reload |
| `npm run build` | Compila main, preload e renderer para `out/` |
| `npm start` | Roda a versão compilada |
| `npm run typecheck` | Checa os tipos com o TypeScript |
| `npm run dist:win` | Gera `dist/Jasmim-Setup-<versão>.exe` |
| `npm run dist:mac` | Gera o `.dmg` (só funciona rodando num Mac) |
| `npm run release:win` | Gera e **publica** a release no GitHub (precisa de `GH_TOKEN`) |
| `npm run release:mac` | Mesmo que o anterior, no Mac |

## 📦 Gerar o instalador

```bash
npm run dist:win   # gera dist/Jasmim-Setup-<versão>.exe
npm run dist:mac   # só funciona rodando num Mac
```

Esses comandos geram o instalador localmente, sem publicar nada.

## 🔄 Atualizações automáticas

A Jasmim se atualiza sozinha a partir das **Releases do GitHub**, usando o [electron-updater](https://www.electron.build/auto-update). Quem já instalou não precisa baixar nem reinstalar nada.

**Como funciona para o usuário:**

1. 15 segundos depois de abrir, e depois a cada 6 horas, o app consulta a última release.
2. Se houver versão nova, ele baixa **só o que mudou** (download diferencial via `.blockmap`) em segundo plano.
3. Quando termina, aparece uma notificação. Em **Ajustes → Atualizações** fica o botão **Reiniciar e atualizar**.
4. O app fecha, instala em **modo silencioso** (sem as telas do instalador) e abre de novo na versão nova. Se o usuário não clicar, a atualização é instalada quando ele sair do app.

A checagem automática pode ser desligada em **Ajustes → Atualizações**, e o botão **Procurar agora** força uma checagem.

**Fork?** O repositório de onde vêm as atualizações fica em [`electron-builder.yml`](electron-builder.yml). Num fork, troque `owner`/`repo` pelo seu:

```yaml
publish:
  provider: github
  owner: JordanCampos20
  repo: jasmim-ia
```

> [!IMPORTANT]
> O repositório precisa ser **público**. Num repositório privado, os apps instalados não conseguem ler as releases sem um token.

### Publicar uma nova versão

**Opção 1: GitHub Actions (recomendado).** O workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) gera e publica a release quando uma tag é enviada:

```bash
npm version patch          # 0.1.0 → 0.1.1 (cria o commit e a tag v0.1.1)
git push --follow-tags
```

**Opção 2: da sua máquina.** Crie um [token do GitHub](https://github.com/settings/tokens) com permissão `repo` (ou `contents: write`) e rode:

```powershell
$env:GH_TOKEN = "ghp_..."
npm run release:win
```

Os dois caminhos sobem para a release o `Jasmim-Setup-<versão>.exe`, o `.blockmap` e o `latest.yml`. O `latest.yml` é o arquivo que os apps instalados consultam.

> [!NOTE]
> A versão do `package.json` precisa ser **maior** que a instalada, senão o app não a considera uma atualização. No **macOS**, a atualização automática só funciona com o app **assinado e notarizado** pela Apple.

## 🔒 Privacidade e dados

- Os dados ficam **só no seu computador**:
  - Windows: `%APPDATA%\Jasmim`
  - macOS: `~/Library/Application Support/Jasmim`
- As chaves de API são **criptografadas** com o `safeStorage` do sistema operacional.
- A palavra de ativação ("Ei, Jasmim") é reconhecida **offline**. O áudio só sai do PC depois da ativação, e só se você usar a transcrição na nuvem.
- O texto das conversas é enviado ao provedor de cérebro que você escolher. Com Ollama, nada sai da sua máquina.
- A voz neural usa um serviço não oficial da Microsoft (o mesmo do "Ler em voz alta" do Edge). Para não usá-lo, troque para a voz do sistema em **Ajustes**.

## 🛠️ Solução de problemas

- **Whisper/Kokoro local "Com erro":** veja a mensagem na tela Cérebro. "uv não está instalado": `winget install astral-sh.uv` e reabra o Jasmim. Para ver o log completo, rode `uv run resources/voice-server.py` num terminal. Sem GPU ou com driver antigo, ele cai para a CPU sozinho (`--cpu` força).

<details>
<summary><b>O build falha com <code>Cannot create symbolic link</code> (winCodeSign)</b></summary>

Extraia o pacote sem a pasta `darwin` em `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`, ou ative o **Modo de Desenvolvedor** do Windows.
</details>

<details>
<summary><b>O celular não conecta</b></summary>

- Confirme que o PC e o celular estão no mesmo Wi-Fi.
- Libere o Jasmim no Firewall do Windows para **redes privadas**.
- Aceite o certificado autoassinado no navegador do celular.
- Algumas portas ficam reservadas pelo Hyper-V/WSL. O app tenta várias (38765, 38766, 38767, 18765, 8787) e guarda a que funcionou.
</details>

<details>
<summary><b>"Nenhum cérebro configurado"</b></summary>

Abra a tela **Cérebro** e cole uma chave (a da Groq é grátis), ou instale o Claude Code, ou mude para o modo **Local** com o Ollama rodando.
</details>

<details>
<summary><b>"Bateu o limite de uso" / Groq 429</b></summary>

O plano grátis da Groq tem limite de tokens por minuto por modelo (veja em [console.groq.com/settings/limits](https://console.groq.com/settings/limits)). A Groq fica pausada pelo tempo que pediu e o app tenta os outros. Para não ficar sem resposta: adicione uma chave do Gemini, ligue **Reservas → Ollama** ou **Claude Code** na tela Cérebro, ou troque o modelo da Groq por um com limite maior.
</details>

<details>
<summary><b>"Ei, Jasmim" não funciona</b></summary>

Em **Ajustes → Chamar pelo nome**, baixe o modelo offline e ligue a opção. O ponto verde na barra indica que ela está ouvindo. Confira também a permissão de microfone do sistema.
</details>

<details>
<summary><b>"Tocando agora" não aparece no Mac</b></summary>

No macOS só o Spotify e o app Música são suportados (o MediaRemote geral é fechado a partir do macOS 15.4). Permita o controle de automação quando o sistema perguntar.
</details>

## 🗺️ Roadmap

- [ ] Instalador assinado (Windows e macOS)
- [x] Atualização automática pelo GitHub Releases
- [ ] Suporte a Linux
- [ ] Controle de volume no macOS
- [ ] Integração com calendário
- [ ] Mais idiomas além do português
- [ ] Sistema de plugins para ferramentas de terceiros

Tem uma ideia? [Abra uma issue](https://github.com/JordanCampos20/jasmim-ia/issues/new).

## 🤝 Como contribuir

Contribuições são muito bem-vindas!

1. Faça um **fork** do projeto.
2. Crie uma branch: `git checkout -b feat/minha-feature`.
3. Faça commits seguindo o [Conventional Commits](https://www.conventionalcommits.org/pt-br/): `feat: adiciona ferramenta de calendário`.
4. Rode `npm run typecheck` antes de abrir o PR.
5. Faça push e abra um **Pull Request** descrevendo o que mudou e como testar.

**Boas práticas do projeto:**

- Textos da interface e falas em **português do Brasil**.
- Respostas faladas curtas (1 a 2 frases), sem markdown.
- Toda ferramenta nova deve validar a entrada e nunca executar texto livre no sistema.
- Tipos compartilhados ficam em `src/shared/types.ts`.

### Contribuidores

<a href="https://github.com/JordanCampos20/jasmim-ia/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=JordanCampos20/jasmim-ia" alt="Contribuidores" />
</a>

## ⭐ Histórico de estrelas

<a href="https://star-history.com/#JordanCampos20/jasmim-ia&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=JordanCampos20/jasmim-ia&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=JordanCampos20/jasmim-ia&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=JordanCampos20/jasmim-ia&type=Date" />
  </picture>
</a>

## 🙏 Agradecimentos

- [Electron](https://www.electronjs.org/) e [electron-vite](https://electron-vite.org/)
- [Vosk](https://alphacephei.com/vosk/) e [vosk-browser](https://github.com/ccoreilly/vosk-browser), pelo reconhecimento offline
- [msedge-tts](https://github.com/Migushthe2nd/MsEdgeTTS), pela voz neural
- [Open-Meteo](https://open-meteo.com/), pelo clima gratuito
- [Lucide](https://lucide.dev/), pelos ícones
- [Groq](https://groq.com/), [Ollama](https://ollama.com/) e [Anthropic](https://www.anthropic.com/)

## 📄 Licença

Distribuído sob a licença **MIT**. Veja [`LICENSE`](LICENSE) para mais detalhes.

<div align="center">

---

Feito com 💜 no Brasil

**Se a Jasmim te ajudou, deixe uma ⭐ no repositório!**

</div>
