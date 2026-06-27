# OllamaChain 🚀

OllamaChain is a premium, locally run desktop chat application that lets you interface with **Ollama** LLMs on your machine. It is powered by **LangChain.js** for managing conversational state and streaming responses. 

The application is built on **Electron** and features a modern, fluid dark-mode glassmorphic interface with markdown rendering, syntax highlighting, and built-in model management.

---

## ✨ Features

- **100% Local & Private:** Your chats and data never leave your computer.
- **LangChain.js Engine:** Clean message pipelines and robust streaming completions.
- **Model Downloader:** Pull new models (like `llama3.1`, `mistral`, `gemma2`, etc.) directly from the application UI.
- **System Prompt Customization:** Fine-tune assistant personas for your specific workflows.
- **Local Conversation History:** Saved locally in your application storage so you can resume chats anytime.
- **Markdown & Code Formatting:** Real-time formatting for code blocks, bullet points, headers, and quick copy-to-clipboard buttons.
- **Smart Code Block Masking:** Intelligently renders unclosed code blocks as they stream.
- **Status Monitoring:** Automatically polls and updates the local Ollama connection state.

---

## 🛠️ Prerequisites

1. **Node.js** (v18 or higher recommended)
2. **Ollama** installed and running on your machine:
   - Download it from [ollama.com](https://ollama.com).
   - Verify it is running by opening terminal and running `ollama list`. The default endpoint should be active at `http://localhost:11434`.

---

## 🚀 Getting Started

### 1. Installation
Clone or navigate to the project directory and install the necessary dependencies:
```bash
npm install
```

### 2. Run the Application
Start the Electron app in development mode:
```bash
npm start
```

---

## 📦 Packaging for macOS (Create `.dmg` Installer)

To package the application into a distribution-ready `.dmg` file:

```bash
npm run dist
```

This compiles your code and outputs the installer to the `dist/` directory.

> [!NOTE]
> **macOS Gatekeeper Warning:** Because local builds are not signed with an Apple Developer Certificate, macOS might show a warning when opening the installed app. 
> To bypass this, go to **System Settings** > **Privacy & Security** and click **"Open Anyway"** under the security section.

---

## 📖 How to Use the App

### Selecting a Model
- Make sure Ollama is running. The indicator at the top-left will pulse green and display **Ollama: Online**.
- Choose any downloaded model from the **Active Model** dropdown in the sidebar.

### Downloading New Models
1. Click **Pull Model** at the bottom of the sidebar.
2. Enter the name of the model you want to pull (e.g. `tinydolph`, `llama3.1`, `mistral`).
3. Click **Start Download**. The app will show a live progress bar and download stats. 
4. Once completed, it will automatically refresh the dropdown list and select the new model.

### Setting a Custom System Prompt
1. Click **System Prompt** at the bottom of the sidebar to open the drawer.
2. Edit the instructions (e.g., *"You are a Python expert that only answers in code blocks"*).
3. Click **Apply System Prompt**. All new conversations will now adhere to this instruction.

### Managing Conversations
- **New Conversation:** Click the **+ New Conversation** button in the sidebar.
- **Switch Chats:** Click on any conversation in the list. The app automatically updates titles based on your first message.
- **Delete Chat:** Hover over a conversation in the sidebar and click the trash bin icon.
- **Clear Screen:** Click **Clear Screen** in the top-right header to empty the active chat logs.

---

## 🔒 Security & Sandboxing
The application follows secure Electron building guidelines:
- **`contextIsolation`** is enabled.
- **`nodeIntegration`** is disabled in the renderer.
- Communication with Ollama and LangChain runs in the Node.js main process, bridged securely through a preload script (`preload.js`).
