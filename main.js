const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { ChatOllama } = require('@langchain/ollama')
const { HumanMessage, AIMessage, SystemMessage } = require('@langchain/core/messages')

let mainWindow

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1050,
    height: 780,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0F0F12', // prevent white flash
    titleBarStyle: 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.loadFile('index.html')
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// IPC HANDLERS

// 1. Check if Ollama service is running
ipcMain.handle('ollama:check-status', async () => {
  try {
    const res = await fetch('http://localhost:11434/api/tags', { method: 'GET' })
    return res.ok
  } catch (error) {
    return false
  }
})

// 2. Fetch list of available models from Ollama
ipcMain.handle('ollama:get-models', async () => {
  try {
    const res = await fetch('http://localhost:11434/api/tags', { method: 'GET' })
    if (res.ok) {
      const data = await res.json()
      return data.models || []
    }
    return []
  } catch (error) {
    console.error('Error fetching Ollama models:', error)
    return []
  }
})

// 3. Handle sending message stream via LangChain ChatOllama
ipcMain.on('chat:send-message', async (event, { messages, modelName }) => {
  try {
    const formattedMessages = messages.map(m => {
      if (m.role === 'system') return new SystemMessage(m.content)
      if (m.role === 'assistant') return new AIMessage(m.content)
      return new HumanMessage(m.content)
    })

    const chatModel = new ChatOllama({
      baseUrl: 'http://localhost:11434',
      model: modelName,
      temperature: 0.7,
    })

    const stream = await chatModel.stream(formattedMessages)
    
    for await (const chunk of stream) {
      if (chunk.content) {
        event.sender.send('chat:chunk', chunk.content)
      }
    }
    
    event.sender.send('chat:end')
  } catch (error) {
    console.error('Error in LangChain streaming:', error)
    event.sender.send('chat:error', error.message || 'An error occurred while communicating with Ollama.')
  }
})

// 4. Handle pulling a model from Ollama
ipcMain.on('ollama:pull-model', async (event, modelName) => {
  try {
    const response = await fetch('http://localhost:11434/api/pull', {
      method: 'POST',
      body: JSON.stringify({ name: modelName, stream: true }),
      headers: { 'Content-Type': 'application/json' }
    })

    if (!response.ok) {
      throw new Error(`Failed to initialize pull: Status ${response.status}`)
    }

    if (!response.body) {
      throw new Error('No response body returned from Ollama pull API')
    }

    // response.body is a readable stream in Node fetch
    for await (const chunk of response.body) {
      const chunkText = chunk.toString()
      // Ollama returns newline-delimited JSON chunks
      const lines = chunkText.split('\n').filter(l => l.trim())
      
      for (const line of lines) {
        try {
          const json = JSON.parse(line)
          event.sender.send('ollama:pull-progress', json)
        } catch (e) {
          // Parsing partial JSON chunk (rare, but handle safely)
        }
      }
    }

    event.sender.send('ollama:pull-end', modelName)
  } catch (error) {
    console.error('Error pulling model:', error)
    event.sender.send('ollama:pull-error', error.message || 'An error occurred while downloading the model.')
  }
})