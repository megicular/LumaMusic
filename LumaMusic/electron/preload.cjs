const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('luma', {
  startupReady: () => ipcRenderer.send('renderer:initialized'),
  library: () => ipcRenderer.invoke('library:get'),
  addFolder: () => ipcRenderer.invoke('library:add-folder'),
  removeFolder: (folder) => ipcRenderer.invoke('library:remove-folder', folder),
  rescan: () => ipcRenderer.invoke('library:scan'),
  reveal: (filePath) => ipcRenderer.invoke('file:reveal', filePath),
  prepare: (filePath, forceTranscode = false) => ipcRenderer.invoke('track:prepare', filePath, !!forceTranscode),
  audioCache: {
    status: () => ipcRenderer.invoke('audio-cache:status'),
    setLimit: (limitGb) => ipcRenderer.invoke('audio-cache:set-limit', limitGb),
    setActivePaths: (paths = []) => ipcRenderer.send('audio-cache:active', paths),
  },
  automix: {
    analyze: (filePath, duration = 0, requestId = '', options = {}) => ipcRenderer.invoke('automix:analyze', filePath, Number(duration) || 0, String(requestId || ''), options),
    prepareTransition: (params = {}) => ipcRenderer.invoke('automix:prepare-transition', params),
    cancel: (requestId) => ipcRenderer.invoke('automix:cancel', String(requestId || '')),
    status: () => ipcRenderer.invoke('automix:status'),
    prepareTrack: (filePath) => ipcRenderer.invoke('track:prepare-automix', filePath),
    getConfig: () => ipcRenderer.invoke('automix:config-get'),
    updateConfig: (patch) => ipcRenderer.invoke('automix:config-update', patch || {}),
    resetConfig: () => ipcRenderer.invoke('automix:config-reset'),
    exportPreset: () => ipcRenderer.invoke('automix:preset-export'),
    importPreset: (preset) => ipcRenderer.invoke('automix:preset-import', preset),
  },
  pcm: {
    play: (filePath,start=0,volume=1,options={}) => ipcRenderer.invoke('pcm:play',filePath,Number(start)||0,Number(volume)||0,options||{}),
    transition: (payload={}) => ipcRenderer.invoke('pcm:transition',payload||{}),
    command: (command,value) => ipcRenderer.invoke('pcm:command',command,value),
    onEvent: (callback) => {const listener=(_event,data)=>callback(data);ipcRenderer.on('pcm:event',listener);return()=>ipcRenderer.removeListener('pcm:event',listener);},
  },
  dsd: {
    capabilities: () => ipcRenderer.invoke('dsd:capabilities'),
    setDriver: (driver) => ipcRenderer.invoke('dsd:set-driver', driver),
    setMode: (mode) => ipcRenderer.invoke('dsd:set-mode', mode),
    openControl: () => ipcRenderer.invoke('dsd:open-control'),
    play: (filePath, start = 0) => ipcRenderer.invoke('dsd:play', filePath, Number(start) || 0),
    command: (command, value) => ipcRenderer.invoke('dsd:command', command, value),
    onEvent: (callback) => {
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('dsd:event', listener);
      return () => ipcRenderer.removeListener('dsd:event', listener);
    },
  },
  graphics: () => ipcRenderer.invoke('system:graphics'),
  memory: {
    status: () => ipcRenderer.invoke('system:memory-status'),
    setActivity: (activity = {}) => ipcRenderer.send('system:activity', activity),
    onPressure: (callback) => {
      const listener=(_event,data)=>callback(data);
      ipcRenderer.on('system:memory-pressure',listener);
      return ()=>ipcRenderer.removeListener('system:memory-pressure',listener);
    },
  },
  mediaShortcuts: () => ipcRenderer.invoke('system:media-shortcuts'),
  onMediaKey: (callback) => {
    const listener = (_event, action) => callback(action);
    ipcRenderer.on('media:key', listener);
    return () => ipcRenderer.removeListener('media:key', listener);
  },
  onWindowState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('window:state', listener);
    return () => ipcRenderer.removeListener('window:state', listener);
  },
  onLibraryUpdated: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('library:updated', listener);
    return () => ipcRenderer.removeListener('library:updated', listener);
  },
  window: (action) => ipcRenderer.send('window:action', action),
});
