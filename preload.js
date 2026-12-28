const { contextBridge, ipcRenderer } = require('electron');
const nomes = ['estado', 'sugerir', 'aqui', 'catalogo', 'esquecerContas', 'exportar', 'importar', 'salvarItens', 'salvarOpcao', 'iconeItem', 'abrir', 'escolherImagem', 'voltarAoLauncher', 'primeiroModo', 'reabrir', 'celular', 'joystick', 'navSite', 'usandoCelular', 'usandoPC', 'energia'];
const api = Object.fromEntries(nomes.map(n => [n, (...a) => ipcRenderer.invoke(n, ...a)]));
api.aoComando = f => ipcRenderer.on('comando', (_e, c) => f(c));
api.aoCelulares = f => ipcRenderer.on('celulares', (_e, n) => f(n));
api.aoAviso = f => ipcRenderer.on('aviso', (_e, t) => f(t));
contextBridge.exposeInMainWorld('tv', api);
