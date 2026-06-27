const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  checkOllamaStatus: () => ipcRenderer.invoke('ollama:check-status'),
  getModels: () => ipcRenderer.invoke('ollama:get-models'),
  sendMessage: (messages, modelName) => ipcRenderer.send('chat:send-message', { messages, modelName }),
  onChatChunk: (callback) => {
    // Remove existing listener to avoid duplicates
    ipcRenderer.removeAllListeners('chat:chunk')
    ipcRenderer.on('chat:chunk', (event, chunk) => callback(chunk))
  },
  onChatEnd: (callback) => {
    ipcRenderer.removeAllListeners('chat:end')
    ipcRenderer.on('chat:end', (event) => callback())
  },
  onChatError: (callback) => {
    ipcRenderer.removeAllListeners('chat:error')
    ipcRenderer.on('chat:error', (event, error) => callback(error))
  },
  
  pullModel: (modelName) => ipcRenderer.send('ollama:pull-model', modelName),
  onPullProgress: (callback) => {
    ipcRenderer.removeAllListeners('ollama:pull-progress')
    ipcRenderer.on('ollama:pull-progress', (event, progress) => callback(progress))
  },
  onPullEnd: (callback) => {
    ipcRenderer.removeAllListeners('ollama:pull-end')
    ipcRenderer.on('ollama:pull-end', (event, name) => callback(name))
  },
  onPullError: (callback) => {
    ipcRenderer.removeAllListeners('ollama:pull-error')
    ipcRenderer.on('ollama:pull-error', (event, error) => callback(error))
  },

  removeChatListeners: () => {
    ipcRenderer.removeAllListeners('chat:chunk')
    ipcRenderer.removeAllListeners('chat:end')
    ipcRenderer.removeAllListeners('chat:error')
  },
  
  removePullListeners: () => {
    ipcRenderer.removeAllListeners('ollama:pull-progress')
    ipcRenderer.removeAllListeners('ollama:pull-end')
    ipcRenderer.removeAllListeners('ollama:pull-error')
  }
})
