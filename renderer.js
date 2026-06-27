// STATE MANAGEMENT
let conversations = [];
let activeConversationId = null;
let isGenerating = false;
let availableModels = [];
let currentSystemPrompt = "You are a helpful, advanced AI assistant. Formulate your answers with precision. Use markdown syntax and code blocks when appropriate.";
let isOllamaConnected = false;

// DOM ELEMENTS
const modelSelect = document.getElementById('model-select');
const chatHistory = document.getElementById('chat-history');
const newChatBtn = document.getElementById('new-chat-btn');
const chatMessages = document.getElementById('chat-messages');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const clearChatBtn = document.getElementById('clear-chat-btn');
const activeChatTitle = document.getElementById('active-chat-title');
const activeChatSubtitle = document.getElementById('active-chat-subtitle');

// System Settings Elements
const settingsToggleBtn = document.getElementById('settings-toggle-btn');
const settingsDrawer = document.getElementById('settings-drawer');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const systemPromptInput = document.getElementById('system-prompt');
const saveSettingsBtn = document.getElementById('save-settings-btn');

// Pull Model Elements
const pullModelTriggerBtn = document.getElementById('pull-model-trigger-btn');
const pullModal = document.getElementById('pull-modal');
const closePullModalBtn = document.getElementById('close-pull-modal-btn');
const cancelPullBtn = document.getElementById('cancel-pull-btn');
const pullModelNameInput = document.getElementById('pull-model-name-input');
const startPullBtn = document.getElementById('start-pull-btn');
const pullStatusContainer = document.getElementById('pull-status-container');
const pullProgressBarFill = document.getElementById('pull-progress-bar-fill');
const pullProgressPercentage = document.getElementById('pull-progress-percentage');
const pullStatusMessage = document.getElementById('pull-status-message');
const pullBytesText = document.getElementById('pull-bytes-text');

// INIT
document.addEventListener('DOMContentLoaded', () => {
  loadFromLocalStorage();
  setupEventListeners();
  checkOllamaConnection();
  
  // Poll Ollama status every 5 seconds
  setInterval(checkOllamaConnection, 5000);
});

// LOCAL STORAGE HANDLERS
function saveToLocalStorage() {
  localStorage.setItem('conversations', JSON.stringify(conversations));
  localStorage.setItem('activeConversationId', activeConversationId);
  localStorage.setItem('currentSystemPrompt', currentSystemPrompt);
}

function loadFromLocalStorage() {
  const savedConvs = localStorage.getItem('conversations');
  if (savedConvs) {
    conversations = JSON.parse(savedConvs);
  }
  
  const savedActiveId = localStorage.getItem('activeConversationId');
  if (savedActiveId) {
    activeConversationId = savedActiveId;
  }
  
  const savedPrompt = localStorage.getItem('currentSystemPrompt');
  if (savedPrompt) {
    currentSystemPrompt = savedPrompt;
    systemPromptInput.value = currentSystemPrompt;
  } else {
    systemPromptInput.value = currentSystemPrompt;
  }
}

// SETUP EVENT LISTENERS
function setupEventListeners() {
  // New conversation
  newChatBtn.addEventListener('click', () => {
    createNewConversation();
  });

  // Textarea auto-resize & enter to submit
  userInput.addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = (this.scrollHeight - 4) + 'px';
    sendBtn.disabled = this.value.trim() === '' || isGenerating || !isOllamaConnected || availableModels.length === 0;
  });

  userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  });

  sendBtn.addEventListener('click', () => {
    submitMessage();
  });

  // Clear chat
  clearChatBtn.addEventListener('click', () => {
    if (activeConversationId) {
      const activeConv = conversations.find(c => c.id === activeConversationId);
      if (activeConv) {
        activeConv.messages = [];
        saveToLocalStorage();
        renderChatArea();
      }
    }
  });

  // Settings drawer toggles
  settingsToggleBtn.addEventListener('click', () => {
    settingsDrawer.classList.toggle('hidden');
  });

  settingsCloseBtn.addEventListener('click', () => {
    settingsDrawer.classList.add('hidden');
  });

  saveSettingsBtn.addEventListener('click', () => {
    currentSystemPrompt = systemPromptInput.value.trim();
    saveToLocalStorage();
    settingsDrawer.classList.add('hidden');
    
    // Add custom notification effect on button
    const originalText = saveSettingsBtn.innerText;
    saveSettingsBtn.innerText = "Applied!";
    saveSettingsBtn.style.background = "#10b981";
    setTimeout(() => {
      saveSettingsBtn.innerText = originalText;
      saveSettingsBtn.style.background = "";
    }, 1500);
  });

  // Model Selection handler
  modelSelect.addEventListener('change', () => {
    if (activeConversationId) {
      const activeConv = conversations.find(c => c.id === activeConversationId);
      if (activeConv) {
        activeConv.model = modelSelect.value;
        saveToLocalStorage();
        updateHeaderSubtitle();
      }
    }
  });

  // Pull Model Modal actions
  pullModelTriggerBtn.addEventListener('click', () => {
    pullModal.classList.remove('hidden');
    pullModelNameInput.focus();
  });

  closePullModalBtn.addEventListener('click', closeModal);
  cancelPullBtn.addEventListener('click', closeModal);

  startPullBtn.addEventListener('click', () => {
    const modelName = pullModelNameInput.value.trim();
    if (!modelName) return;

    // Show status panel & reset fields
    pullStatusContainer.classList.remove('hidden');
    pullProgressBarFill.style.width = '0%';
    pullProgressPercentage.innerText = '0%';
    pullStatusMessage.innerText = 'Connecting to Ollama...';
    pullBytesText.innerText = 'Waiting for response...';
    startPullBtn.disabled = true;
    pullModelNameInput.disabled = true;

    // IPC pull invocation
    window.electronAPI.pullModel(modelName);
  });

  // Suggested Prompts click handling
  document.addEventListener('click', (e) => {
    const card = e.target.closest('.prompt-card');
    if (card) {
      const promptText = card.getAttribute('data-prompt');
      userInput.value = promptText;
      userInput.dispatchEvent(new Event('input')); // trigger resize
      userInput.focus();
      submitMessage();
    }
  });

  // IPC Response Stream Listeners
  window.electronAPI.onChatChunk((chunk) => {
    handleChatChunk(chunk);
  });

  window.electronAPI.onChatEnd(() => {
    handleChatEnd();
  });

  window.electronAPI.onChatError((error) => {
    handleChatError(error);
  });

  // IPC Pull Listeners
  window.electronAPI.onPullProgress((progress) => {
    if (progress.status) {
      pullStatusMessage.innerText = progress.status;
    }
    
    if (progress.total && progress.completed) {
      const percent = Math.round((progress.completed / progress.total) * 100);
      pullProgressBarFill.style.width = `${percent}%`;
      pullProgressPercentage.innerText = `${percent}%`;
      
      const completedMB = (progress.completed / (1024 * 1024)).toFixed(1);
      const totalMB = (progress.total / (1024 * 1024)).toFixed(1);
      pullBytesText.innerText = `${completedMB} MB of ${totalMB} MB`;
    }
  });

  window.electronAPI.onPullEnd((modelName) => {
    pullStatusMessage.innerText = `Successfully downloaded ${modelName}!`;
    pullProgressBarFill.style.width = '100%';
    pullProgressPercentage.innerText = '100%';
    
    // Refresh models list
    loadModelsList(true);
    
    setTimeout(() => {
      closeModal();
    }, 2000);
  });

  window.electronAPI.onPullError((err) => {
    pullStatusMessage.innerText = `Error: ${err}`;
    pullStatusMessage.style.color = '#ef4444';
    startPullBtn.disabled = false;
    pullModelNameInput.disabled = false;
  });
}

function closeModal() {
  pullModal.classList.add('hidden');
  pullStatusContainer.classList.add('hidden');
  pullModelNameInput.value = '';
  pullModelNameInput.disabled = false;
  startPullBtn.disabled = false;
  window.electronAPI.removePullListeners();
}

// OLLAMA CONNECTION MANAGERS
async function checkOllamaConnection() {
  const isConnected = await window.electronAPI.checkOllamaStatus();
  
  if (isConnected) {
    if (!isOllamaConnected) {
      // Transition from offline to online
      isOllamaConnected = true;
      statusDot.className = 'status-dot connected';
      statusText.innerText = 'Ollama: Online';
      loadModelsList();
    }
  } else {
    isOllamaConnected = false;
    statusDot.className = 'status-dot disconnected';
    statusText.innerText = 'Ollama: Offline';
    availableModels = [];
    modelSelect.innerHTML = '<option value="" disabled selected>Ollama is Offline</option>';
    sendBtn.disabled = true;
    updateHeaderSubtitle();
  }
}

async function loadModelsList(forceSelectNew = false) {
  const models = await window.electronAPI.getModels();
  availableModels = models.map(m => m.name);
  
  if (availableModels.length > 0) {
    const prevSelection = modelSelect.value;
    modelSelect.innerHTML = '';
    
    availableModels.forEach(modelName => {
      const option = document.createElement('option');
      option.value = modelName;
      option.innerText = modelName;
      modelSelect.appendChild(option);
    });

    // Select the model
    let modelToSelect = availableModels[0];
    if (activeConversationId) {
      const activeConv = conversations.find(c => c.id === activeConversationId);
      if (activeConv && availableModels.includes(activeConv.model)) {
        modelToSelect = activeConv.model;
      }
    } else if (availableModels.includes(prevSelection)) {
      modelToSelect = prevSelection;
    }

    if (forceSelectNew) {
      modelToSelect = availableModels[availableModels.length - 1]; // select newly pulled
    }

    modelSelect.value = modelToSelect;
    
    // Update active conversation model selection
    if (activeConversationId) {
      const activeConv = conversations.find(c => c.id === activeConversationId);
      if (activeConv) {
        activeConv.model = modelToSelect;
        saveToLocalStorage();
      }
    }
  } else {
    modelSelect.innerHTML = '<option value="" disabled selected>No models downloaded</option>';
  }
  
  updateHeaderSubtitle();
  renderSidebarHistory();
  
  // Enable input/send if models exist and not loading
  userInput.disabled = false;
  sendBtn.disabled = userInput.value.trim() === '' || isGenerating || !isOllamaConnected || availableModels.length === 0;
}

// CHAT STATE INTERACTIONS
function createNewConversation() {
  const id = Date.now().toString();
  const selectedModel = modelSelect.value || (availableModels.length > 0 ? availableModels[0] : 'llama3.1');
  
  const newConv = {
    id: id,
    title: "New Conversation",
    messages: [],
    systemPrompt: currentSystemPrompt,
    model: selectedModel
  };

  conversations.unshift(newConv);
  activeConversationId = id;
  saveToLocalStorage();
  
  renderSidebarHistory();
  renderChatArea();
  userInput.focus();
}

function selectConversation(id) {
  if (isGenerating) return; // Prevent switching while answering
  activeConversationId = id;
  saveToLocalStorage();
  
  renderSidebarHistory();
  renderChatArea();
  
  // Set the correct model in select dropdown
  const activeConv = conversations.find(c => c.id === activeConversationId);
  if (activeConv && availableModels.includes(activeConv.model)) {
    modelSelect.value = activeConv.model;
  }
  
  updateHeaderSubtitle();
  userInput.focus();
}

function deleteConversation(e, id) {
  e.stopPropagation(); // Avoid selecting deleted item
  
  if (isGenerating && activeConversationId === id) return; // Prevent deleting active generating chat

  conversations = conversations.filter(c => c.id !== id);
  
  if (activeConversationId === id) {
    activeConversationId = conversations.length > 0 ? conversations[0].id : null;
  }
  
  saveToLocalStorage();
  renderSidebarHistory();
  renderChatArea();
}

// UI RENDERING
function renderSidebarHistory() {
  chatHistory.innerHTML = '';
  
  if (conversations.length === 0) {
    chatHistory.innerHTML = '<div class="empty-history">No history</div>';
    return;
  }

  conversations.forEach(conv => {
    const item = document.createElement('div');
    item.className = `history-item ${conv.id === activeConversationId ? 'active' : ''}`;
    item.addEventListener('click', () => selectConversation(conv.id));
    
    // Conversation Icon SVG
    const leftDiv = document.createElement('div');
    leftDiv.className = 'item-left';
    leftDiv.innerHTML = `
      <svg class="chat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
      </svg>
      <span class="chat-title-text">${conv.title}</span>
    `;
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-chat-btn';
    deleteBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 14px; height: 14px;">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
      </svg>
    `;
    deleteBtn.addEventListener('click', (e) => deleteConversation(e, conv.id));

    item.appendChild(leftDiv);
    item.appendChild(deleteBtn);
    chatHistory.appendChild(item);
  });
}

function renderChatArea() {
  // Clear message screen
  chatMessages.innerHTML = '';

  if (!activeConversationId) {
    // Show empty screen
    showWelcomeScreen();
    return;
  }

  const activeConv = conversations.find(c => c.id === activeConversationId);
  if (!activeConv || activeConv.messages.length === 0) {
    showWelcomeScreen();
    return;
  }

  // Populate messages
  activeConv.messages.forEach(msg => {
    appendMessageToDOM(msg.role, msg.content);
  });

  activeChatTitle.innerText = activeConv.title;
  updateHeaderSubtitle();
}

function showWelcomeScreen() {
  chatMessages.innerHTML = `
    <div id="welcome-container" class="welcome-container">
      <div class="welcome-glow"></div>
      <div class="welcome-logo">
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2L14.8 8.4L21.2 9.6L16.3 14L17.8 20.6L12 17.2L6.2 20.6L7.7 14L2.8 9.6L9.2 8.4L12 2Z" fill="url(#welcome-grad)" stroke="currentColor" stroke-width="0.5"/>
          <defs>
            <linearGradient id="welcome-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#c084fc" />
              <stop offset="50%" stop-color="#818cf8" />
              <stop offset="100%" stop-color="#6366f1" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <h1>How can I help you today?</h1>
      <p class="subtitle">Chat with Ollama models locally, powered securely by LangChain.js</p>
      
      <div class="suggested-prompts">
        <div class="prompt-card" data-prompt="Explain asynchronous programming in JavaScript with a simple analogy.">
          <h4>Explain a Concept</h4>
          <p>"Explain asynchronous programming in JS with an analogy..."</p>
        </div>
        <div class="prompt-card" data-prompt="Write a modern CSS class for a glassmorphic card with cool hover effects.">
          <h4>Design and Code</h4>
          <p>"Write CSS for a glassmorphic card with hover effects..."</p>
        </div>
        <div class="prompt-card" data-prompt="Help me debug this logic error: I am trying to map over an array of items but get undefined values.">
          <h4>Debug Code</h4>
          <p>"Help me debug this: mapping over an array yields undefined..."</p>
        </div>
      </div>
    </div>
  `;
  
  if (activeConversationId) {
    const activeConv = conversations.find(c => c.id === activeConversationId);
    activeChatTitle.innerText = activeConv ? activeConv.title : "New Conversation";
  } else {
    activeChatTitle.innerText = "OllamaChain Studio";
  }
  updateHeaderSubtitle();
}

function updateHeaderSubtitle() {
  if (!activeConversationId) {
    activeChatSubtitle.innerText = "Select or create a conversation to begin";
    return;
  }
  const activeConv = conversations.find(c => c.id === activeConversationId);
  if (!activeConv) return;

  if (!isOllamaConnected) {
    activeChatSubtitle.innerText = "Ollama is Offline. Start Ollama and wait...";
  } else if (availableModels.length === 0) {
    activeChatSubtitle.innerText = "No models installed. Click 'Pull Model' below to download.";
  } else {
    activeChatSubtitle.innerText = `Running model: ${activeConv.model || modelSelect.value}`;
  }
}

function appendMessageToDOM(role, content) {
  const row = document.createElement('div');
  row.className = `message-row ${role}`;
  
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  
  if (role === 'assistant') {
    bubble.innerHTML = formatMarkdown(content);
  } else {
    // User messages display plain text with standard breaklines
    bubble.innerText = content;
  }

  row.appendChild(bubble);
  chatMessages.appendChild(row);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

// MESSAGE STREAM ACTIONS
function submitMessage() {
  if (isGenerating || !isOllamaConnected || availableModels.length === 0) return;
  
  const text = userInput.value.trim();
  if (!text) return;

  // Clear welcome container if first message
  const welcome = document.getElementById('welcome-container');
  if (welcome) welcome.remove();

  // If no conversation active, create one
  if (!activeConversationId) {
    createNewConversation();
  }

  const activeConv = conversations.find(c => c.id === activeConversationId);
  if (!activeConv) return;

  // Set the actual model in conversation if not set
  if (!activeConv.model) {
    activeConv.model = modelSelect.value;
  }

  // 1. Add User Message to state & DOM
  activeConv.messages.push({ role: 'user', content: text });
  appendMessageToDOM('user', text);
  
  // Reset input field
  userInput.value = '';
  userInput.style.height = 'auto';
  sendBtn.disabled = true;

  // 2. Prepare streaming state
  isGenerating = true;
  userInput.disabled = true;

  // Add Assistant loading skeleton message bubble to DOM
  const assistantBubble = appendMessageToDOM('assistant', '');
  assistantBubble.innerHTML = `
    <div class="typing-indicator" id="typing-indicator">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;
  chatMessages.scrollTop = chatMessages.scrollHeight;

  // Create stream message content buffer
  let responseBuffer = '';

  // Expose local scope callback to receive chunks
  window.electronAPI.removeChatListeners();
  
  window.electronAPI.onChatChunk((chunk) => {
    // Remove typing indicator if present on first chunk
    const indicator = document.getElementById('typing-indicator');
    if (indicator) indicator.remove();

    responseBuffer += chunk;
    assistantBubble.innerHTML = formatMarkdown(responseBuffer) + '<span class="streaming-cursor"></span>';
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });

  window.electronAPI.onChatEnd(() => {
    // Clean up cursor
    const cursor = assistantBubble.querySelector('.streaming-cursor');
    if (cursor) cursor.remove();

    // Save finalized message in active conversation
    activeConv.messages.push({ role: 'assistant', content: responseBuffer });

    // Handle Auto-Title Generation
    if (activeConv.title === 'New Conversation' && activeConv.messages.length >= 2) {
      const firstUserMsg = activeConv.messages[0].content;
      activeConv.title = firstUserMsg.length > 28 ? firstUserMsg.substring(0, 25) + '...' : firstUserMsg;
      activeChatTitle.innerText = activeConv.title;
      renderSidebarHistory();
    }

    saveToLocalStorage();
    finishStreamingState();
  });

  window.electronAPI.onChatError((error) => {
    const indicator = document.getElementById('typing-indicator');
    if (indicator) indicator.remove();
    
    const cursor = assistantBubble.querySelector('.streaming-cursor');
    if (cursor) cursor.remove();

    responseBuffer += `\n\n<span style="color:#ef4444; font-weight:600;">[Error]: ${error}</span>`;
    assistantBubble.innerHTML = formatMarkdown(responseBuffer);
    
    // Save error response in history
    activeConv.messages.push({ role: 'assistant', content: responseBuffer });
    saveToLocalStorage();
    
    finishStreamingState();
  });

  // Build the message sequence including system prompt
  const messagesToSend = [];
  if (activeConv.systemPrompt) {
    messagesToSend.push({ role: 'system', content: activeConv.systemPrompt });
  } else {
    messagesToSend.push({ role: 'system', content: currentSystemPrompt });
  }
  
  // Add all dialog history
  messagesToSend.push(...activeConv.messages);

  // Trigger main process IPC send
  window.electronAPI.sendMessage(messagesToSend, activeConv.model);
}

function finishStreamingState() {
  isGenerating = false;
  userInput.disabled = false;
  sendBtn.disabled = userInput.value.trim() === '';
  userInput.focus();
}

// MARKDOWN PARSER WITH CODE BLOCK AND LIST SUPPORT
function formatMarkdown(text) {
  let tempText = text;
  
  // Escape HTML to prevent XSS
  tempText = tempText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  
  // If there is an unclosed code block, append closing backticks so it parses properly
  const backtickCount = (tempText.match(/```/g) || []).length;
  if (backtickCount % 2 !== 0) {
    tempText += '\n```';
  }

  // Parse Code Blocks: ```lang \n code \n ```
  const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
  tempText = tempText.replace(codeBlockRegex, (match, lang, code) => {
    const language = lang || 'plaintext';
    return `
      <div class="code-block-wrapper">
        <div class="code-header">
          <span class="code-lang">${language}</span>
          <button class="copy-code-btn" onclick="copyToClipboard(this)">Copy</button>
        </div>
        <pre><code class="language-${language}">${code.trim()}</code></pre>
      </div>
    `;
  });

  // Parse Inline code: `code`
  tempText = tempText.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Mask code blocks to prevent parsing markdown within them
  const placeholders = [];
  tempText = tempText.replace(/<div class="code-block-wrapper">[\s\S]*?<\/div>/g, (match) => {
    const placeholder = `%%CODEBLOCK${placeholders.length}%%`;
    placeholders.push({ placeholder, content: match });
    return placeholder;
  });

  // Parse Headers
  tempText = tempText.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  tempText = tempText.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  tempText = tempText.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Parse Bold: **text** or __text__
  tempText = tempText.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  tempText = tempText.replace(/__([^_]+)__/g, '<strong>$1</strong>');

  // Parse Italic: *text* or _text_
  tempText = tempText.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  tempText = tempText.replace(/_([^_]+)_/g, '<em>$1</em>');

  // Parse lists
  tempText = tempText.replace(/^\s*-\s+(.*)/gm, '<li>$1</li>');
  tempText = tempText.replace(/^\s*\*\s+(.*)/gm, '<li>$1</li>');
  // Wrap consecutive list items in <ul>
  tempText = tempText.replace(/(<li>.*<\/li>)+/g, '<ul>$&</ul>');

  // Parse Paragraphs (split by double newlines)
  const lines = tempText.split('\n');
  let paragraphBuffer = [];
  let processedHtml = [];

  lines.forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) {
      if (paragraphBuffer.length > 0) {
        processedHtml.push(`<p>${paragraphBuffer.join('<br>')}</p>`);
        paragraphBuffer = [];
      }
    } else if (
      trimmed.startsWith('<h') || 
      trimmed.startsWith('</h') || 
      trimmed.startsWith('<ul') || 
      trimmed.startsWith('</ul') || 
      trimmed.startsWith('<li') || 
      trimmed.startsWith('</li') || 
      trimmed.startsWith('%%CODEBLOCK')
    ) {
      if (paragraphBuffer.length > 0) {
        processedHtml.push(`<p>${paragraphBuffer.join('<br>')}</p>`);
        paragraphBuffer = [];
      }
      processedHtml.push(line);
    } else {
      paragraphBuffer.push(line);
    }
  });
  if (paragraphBuffer.length > 0) {
    processedHtml.push(`<p>${paragraphBuffer.join('<br>')}</p>`);
  }

  tempText = processedHtml.join('\n');

  // Restore code blocks
  placeholders.forEach(({ placeholder, content }) => {
    tempText = tempText.replace(placeholder, content);
  });

  return tempText;
}

// CLIPBOARD COPIER FOR RENDERER BUBBLE
window.copyToClipboard = (button) => {
  const wrapper = button.closest('.code-block-wrapper');
  const code = wrapper.querySelector('code').innerText;
  
  navigator.clipboard.writeText(code).then(() => {
    const originalText = button.innerText;
    button.innerText = 'Copied!';
    button.style.color = '#10b981';
    button.style.borderColor = '#10b981';
    
    setTimeout(() => {
      button.innerText = originalText;
      button.style.color = '';
      button.style.borderColor = '';
    }, 2000);
  }).catch(err => {
    console.error('Could not copy code blocks:', err);
  });
};
