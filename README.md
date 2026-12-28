# Minha TV Box

Launcher no estilo TV Box para Windows e Linux (Zorin/Ubuntu). Abre programas e sites em tela cheia, com teclado, joystick, controle de TV ou celular.

## Modos

- **Padrão:** todas as funções à vista.
- **Simples:** blocos grandes e QR Code fixo, para outras pessoas usarem. A tecla **F2** abre os ajustes.

O modo é escolhido na instalação (Windows) ou na primeira abertura (Linux). A troca em **Opções** vale na próxima abertura.

## Teclas

| Tecla | O que faz |
| --- | --- |
| Setas e Enter | Navegar e abrir |
| M | Editar o bloco (modo Padrão ou ajustes) |
| Ctrl + Alt + H | Voltar ao launcher |
| F2 | Abrir ou fechar os ajustes no modo Simples |

## Rodar pelo código

Precisa do Node.js 22 ou mais novo.

```
npm install
npm start
```

## Gerar os instaladores

Em um Linux com `nsis`, `dpkg-deb` e Python com Pillow:

1. Rode `npm install`.
2. Baixe `electron-v45.8.2-win32-x64.zip` das [versões do Electron](https://github.com/electron/electron/releases/tag/v45.8.2) para a pasta `dl`.
3. Rode `npm run build`. Os instaladores saem em `dist`.

Os instaladores não ficam no repositório, porque o do Windows passa do limite de 100 MB por arquivo do GitHub.

## Pastas

- `main.js`, `preload.js`: processo principal
- `src`: telas do launcher; `src/celular`: página do controle
- `sistema`: o que muda entre Windows e Linux, controle pelo celular e mouse virtual
- `ps`, `linux`: scripts de cada sistema
- `build`: ícones e instaladores

## Segurança

O celular só manda setas, OK, voltar, texto, play e volume. Setas e texto só chegam à tela do launcher e aos sites abertos dentro dele; não há mouse nem digitação no resto do computador. Quem lê o QR Code tem esse mesmo controle, incluindo abrir os programas que já estão na tela inicial (adicionar, editar, opções e sair só funcionam no computador) e usar contas que estiverem abertas nesses sites.

Tudo que o celular envia, inclusive texto e senhas, vai criptografado (XSalsa20-Poly1305) com a chave do QR Code, que não passa pela rede. A página do controle em si é aberta por HTTP, então alguém capaz de interceptar e alterar a rede ainda poderia trocá-la: use só em rede de confiança. No modo Simples, o código muda a cada abertura.

No Windows, o instalador pede permissão uma vez para criar uma regra de firewall: só este programa, portas TCP 8770 a 8775, só em rede privada e só para aparelhos da mesma rede. Regras anteriores deste mesmo programa são trocadas por ela. A desinstalação remove a regra. Sem a permissão, o launcher funciona, mas o celular não conecta.

## Recursos

- **Logos**: Globoplay, HBO Max, Netflix, Prime Video, Spotify, YouTube, YouTube Music, Disney+ e Twitch usam o logo publicado pela própria empresa na App Store. Outros sites usam o maior ícone que o site oferece, e canais do YouTube usam a foto do canal. Os logos são renovados a cada 30 dias.
- **Programas no celular**: a aba "Programas" mostra os blocos da tela inicial. O celular só abre o que já está nela.
- **Controle dentro dos sites**: Globoplay, Spotify, HBO Max, Netflix e Prime Video abrem no Chrome, Edge, Brave, Vivaldi, Opera ou Chromium instalado, com perfil próprio do launcher. As setas, o OK, o Voltar e o texto do celular funcionam na página, e o celular mostra só os botões que o site tem naquele momento (Próxima, Curtir, Pular abertura, Ir para o ao vivo e outros). O launcher conversa com o navegador por um canal interno; se o navegador não aceitar, usa uma porta sorteada que só o próprio computador enxerga. Se nada disso der certo, o site abre sem as setas. Com o Firefox, os sites abrem, mas sem esse controle.
- **Adicionar pelo celular**: só sites, e só no modo Padrão. Dá para desligar em Opções. O launcher não mostra a lista de programas do computador.
- **Descanso de tela**: relógio em fundo preto depois de 10 minutos na tela inicial. Dá para desligar em Opções.
- **Sair das contas dos sites**: apaga os logins feitos pelo launcher, sem mexer nos navegadores do dia a dia.
- **Copiar configuração**: salva os blocos e as opções em um arquivo para usar em outro computador. O arquivo não leva senhas nem o código do celular.

## Situação

Versão 2.6.1. Testada em Ubuntu 24.04 com páginas que imitam os sites; os botões de Globoplay e Spotify foram conferidos nas páginas reais, sem conta. O instalador do Windows, os players com conta e o joystick ainda precisam de teste em um computador real.
