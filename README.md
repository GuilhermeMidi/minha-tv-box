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

Quem lê o QR Code controla o mouse e o teclado do computador. A conexão é HTTP, sem criptografia: use só em rede de confiança. No modo Simples, o código muda a cada abertura.

## Situação

Versão 2.1. Testada em Ubuntu 24.04. A versão Windows, o mouse pelo celular e o joystick ainda precisam de teste em um computador real.
